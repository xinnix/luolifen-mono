import { Provide, Inject, Logger, ILogger } from '@midwayjs/core';
import { CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Like, Equal } from 'typeorm';
import * as jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { Context } from '@midwayjs/koa';
import { StaffScopeService, StaffScope } from './scope';
import { StaffIdentityService } from './identity';
import { StaffLoginService } from './login';
import { OpenAppCredentialEntity } from '../../mall/entity/credential';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { BrandConfEntity } from '../../brand/entity/conf';
import { StaffStaffEntity } from '../entity/staff';
import {
  STAFF_TICKET_KEY_SUFFIX,
  STAFF_TICKET_SCOPE,
  STAFF_TICKET_TTL_SECONDS,
} from '../../mall/open_mall_contract';

/**
 * 员工票签发结果
 */
export interface StaffTicketResult {
  /** 票本体(HMAC-SHA256,120 秒有效) */
  ticket: string;
  /** 美丽俱乐部地址(换会话用) */
  mallBaseUrl: string;
  /** 品牌信息 */
  brand: { id: number; name: string };
  /** 有效秒数 */
  expiresIn: number;
  /**
   * 切换身份时附带的员工会话凭据(仅当传入的 staffId 与当前登录员工不同时返回)；
   * 结构同登录接口的 token 结果，员工端用它写入新身份的登录态。
   */
  staffSession?: {
    token: string;
    expire: number;
    refreshToken: string;
    refreshExpire: number;
  };
}

/**
 * 员工票签发服务(拆分方案 §3/§5.4)
 *
 * 员工端拿员工 token 调 /app/staff/ticket 换一张短时票,
 * 再拿票去美丽俱乐部 POST /api/staff/auth/exchange 换商城会话。
 * 票密钥复用 open_app_credential.appSecret,但签名串加
 * "staff-ticket:v1" 前缀做域分离——同一密钥的字典/码验签不受影响
 * (那边不含该前缀,反方向同理)。
 */
@Provide()
export class StaffTicketService {
  @InjectEntityModel(OpenAppCredentialEntity)
  credentialEntity: Repository<OpenAppCredentialEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @Inject()
  ctx: Context;

  @Logger()
  logger: ILogger;

  @Inject()
  staffScopeService: StaffScopeService;

  @Inject()
  staffIdentityService: StaffIdentityService;

  @Inject()
  staffLoginService: StaffLoginService;

  /** 签发凭据候选,进程内 60 秒缓存;按员工品牌在候选里挑覆盖者(支持多凭据分品牌) */
  private issuerCache: {
    candidates: {
      appId: string;
      appSecret: string;
      brandIds: string[];
    }[];
    expireAt: number;
  } | null = null;
  private static ISSUER_CACHE_TTL_MS = 60 * 1000;

  /** 限流:key=staffUserId,窗口 60 秒,最多 10 次 */
  private rateLimit = new Map<number, number[]>();
  private static RATE_LIMIT_WINDOW_MS = 60 * 1000;
  private static RATE_LIMIT_MAX = 10;
  /** 限流表规模上限:超过即全表清理过期项,防止僵尸 key 长期驻留 */
  private static RATE_LIMIT_PRUNE_SIZE = 2000;

  /**
   * 签发员工票
   * @param target 可选：
   *   - 数字 / { staffId }：切换到同人名下另一员工身份(legacy staff_staff 行)；
   *   - { identityId }：按业务身份(base_user_identity.id)签票；
   *   - 不传：按当前登录态(若 token 带 identityId 则按该身份)签发。
   */
  async issue(
    target?: number | { staffId?: number; identityId?: number }
  ): Promise<StaffTicketResult> {
    const staffUserId = this.ctx.staff?.id;
    if (!staffUserId) {
      throw new Error('登录态缺失');
    }
    const opts =
      typeof target === 'object' && target !== null
        ? target
        : { staffId: target as number | undefined };
    const staffIdParam = opts.staffId;
    const identityIdParam = (opts as any).identityId;

    // 1. 限流(10 次/分钟,防刷)
    this.checkRateLimit(staffUserId);

    const currentIdentityId =
      this.ctx.staff?.identityId != null
        ? Number(this.ctx.staff.identityId)
        : null;
    let targetStaffId = Number(staffUserId);
    let targetIdentityId: number | null = currentIdentityId;
    let identitySelection = false;
    let scope: StaffScope | null = null;

    if (identityIdParam !== undefined && identityIdParam !== null) {
      // 1.5 按业务身份选身份/切身份：校验属于本人且启用
      const parsed = Number(identityIdParam);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new CoolCommException('身份参数不合法', 400);
      }
      const allowed = await this.staffIdentityService.canSelectIdentity(
        Number(staffUserId),
        parsed
      );
      if (!allowed) {
        this.logger.warn(
          `员工票签发失败 staffUserId=${staffUserId} targetIdentityId=${parsed} reason=IDENTITY_FORBIDDEN 目标身份不属于本人`
        );
        throw new CoolCommException('不能切换到非本人身份', 403);
      }
      scope = await this.staffScopeService.resolveByIdentity(
        Number(staffUserId),
        parsed
      );
      if (!scope) {
        this.logger.warn(
          `员工票签发失败 staffUserId=${staffUserId} identityId=${parsed} reason=ACCOUNT_UNAVAILABLE 范围解析失败,账号不可用`
        );
        throw new Error('账号不可用,请联系管理员');
      }
      targetIdentityId = parsed;
      identitySelection = true;
    } else {
      // 1.5 切换目标校验(legacy)：必须属于当前登录员工的同人身份集合,禁止跨人切票
      if (staffIdParam !== undefined && staffIdParam !== null) {
        const parsed = Number(staffIdParam);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          throw new CoolCommException('身份参数不合法', 400);
        }
        if (parsed !== Number(staffUserId)) {
          const allowed = await this.staffIdentityService.canSwitchTo(
            Number(staffUserId),
            parsed
          );
          if (!allowed) {
            this.logger.warn(
              `员工票签发失败 staffUserId=${staffUserId} targetStaffId=${parsed} reason=IDENTITY_FORBIDDEN 目标身份不属于本人`
            );
            throw new CoolCommException('不能切换到非本人身份', 403);
          }
          targetStaffId = parsed;
          targetIdentityId = null;
        }
      }
      // 2. 范围解析(状态校验在解析内部;解析不到即账号不可用)
      if (targetStaffId !== Number(staffUserId)) {
        scope = await this.staffScopeService.resolveByStaffUserId(
          targetStaffId
        );
      } else if (
        currentIdentityId != null &&
        typeof this.staffScopeService.resolveByIdentity === 'function'
      ) {
        // 当前 token 已选业务身份 → 按该身份解析 scope（去掉 guide 优先硬编码歧义）
        scope = await this.staffScopeService.resolveByIdentity(
          Number(staffUserId),
          currentIdentityId
        );
      } else {
        scope = await this.staffScopeService.resolveByStaffUserId(
          targetStaffId
        );
      }
      if (!scope) {
        // 生产加固(2026-12-11):失败分支留诊断日志,文案与 throw 行为不变
        this.logger.warn(
          `员工票签发失败 staffUserId=${targetStaffId} reason=ACCOUNT_UNAVAILABLE 范围解析失败,账号不可用`
        );
        throw new Error('账号不可用,请联系管理员');
      }
    }

    // 3. 找签发凭据候选:美丽俱乐部的启用凭据,须含 staff:ticket 作用域
    const candidates = await this.loadIssuers();
    if (candidates.length === 0) {
      this.logger.warn(
        `员工票签发失败 staffUserId=${staffUserId} reason=CREDENTIAL_NOT_CONFIGURED 未配置美丽俱乐部凭据(或凭据未含 staff:ticket 作用域)`
      );
      throw new Error('未配置美丽俱乐部凭据,无法签发');
    }

    // 4. 按员工代理品牌顺序挑一个被凭据授权的品牌,并取覆盖它的凭据作票 aud
    let brand: { id: number; name: string } | null = null;
    let issuer: {
      appId: string;
      appSecret: string;
      brandIds: string[];
    } | null = null;
    for (const candidateId of scope.brandIds) {
      const hit = candidates.find(c =>
        this.brandAllowed(c.brandIds, candidateId)
      );
      if (hit) {
        brand = { id: candidateId, name: '' };
        issuer = hit;
        break;
      }
    }
    if (!brand || !issuer) {
      this.logger.warn(
        `员工票签发失败 staffUserId=${staffUserId} reason=BRAND_NOT_AUTHORIZED 员工品牌[${scope.brandIds}]无凭据授权品牌`
      );
      throw new Error('品牌未授权,无法签发');
    }

    // 5. 美丽俱乐部地址(brand_conf.mallBaseUrl,签票接口返回给员工端换会话用)
    const conf = await this.brandConfEntity.findOneBy({
      brandId: Equal(brand.id),
    });
    if (!conf?.mallBaseUrl) {
      this.logger.warn(
        `员工票签发失败 staffUserId=${staffUserId} reason=MALL_BASE_URL_MISSING 品牌${brand.id}未配置 brand_conf.mallBaseUrl`
      );
      throw new Error(`品牌 ${brand.id} 未配置美丽俱乐部地址`);
    }

    // 6. 组票并签发(HMAC-SHA256,域分离前缀,120 秒,jti 防重放)
    // 注意:payload 已含 iat/exp,不能同时传 expiresIn(jsonwebtoken 冲突报错)
    const now = Math.floor(Date.now() / 1000);
    const payload = await this.buildPayload(scope, brand, issuer.appId, now);
    const ticket = jwt.sign(
      payload,
      issuer.appSecret + '|' + STAFF_TICKET_KEY_SUFFIX,
      {
        algorithm: 'HS256',
      }
    );

    const result: StaffTicketResult = {
      ticket,
      mallBaseUrl: conf.mallBaseUrl,
      brand: { id: brand.id, name: brand.name },
      expiresIn: STAFF_TICKET_TTL_SECONDS,
    };

    // 7. 切换身份:附带目标身份的员工会话凭据,便于员工端同步切换登录态
    const needsSession =
      targetStaffId !== Number(staffUserId) || identitySelection;
    if (needsSession) {
      const sessionInfo: any = { id: targetStaffId };
      if (targetIdentityId != null) {
        sessionInfo.identityId = targetIdentityId;
      }
      const session = await this.staffLoginService.token(sessionInfo);
      result.staffSession = {
        token: session.token,
        expire: session.expire,
        refreshToken: session.refreshToken,
        refreshExpire: session.refreshExpire,
      };
    }

    return result;
  }

  /**
   * 限流检查:滑动窗口内超过上限直接拒绝;表过大时顺带清理过期项
   */
  private checkRateLimit(staffUserId: number) {
    const now = Date.now();
    if (this.rateLimit.size > StaffTicketService.RATE_LIMIT_PRUNE_SIZE) {
      for (const [key, times] of this.rateLimit) {
        const alive = times.filter(
          t => t > now - StaffTicketService.RATE_LIMIT_WINDOW_MS
        );
        if (alive.length === 0) {
          this.rateLimit.delete(key);
        } else {
          this.rateLimit.set(key, alive);
        }
      }
    }
    const hits = (this.rateLimit.get(staffUserId) || []).filter(
      t => t > now - StaffTicketService.RATE_LIMIT_WINDOW_MS
    );
    if (hits.length >= StaffTicketService.RATE_LIMIT_MAX) {
      this.logger.warn(
        `员工票签发失败 staffUserId=${staffUserId} reason=RATE_LIMITED 60秒窗口内签发超过${StaffTicketService.RATE_LIMIT_MAX}次`
      );
      throw new Error('签发过于频繁,请稍后再试');
    }
    hits.push(now);
    this.rateLimit.set(staffUserId, hits);
  }

  /**
   * 找签发凭据候选:备注含"美丽俱乐部"、启用、含 staff:ticket 作用域
   * (多凭据分品牌部署时,按员工品牌在候选里挑)
   */
  private async loadIssuers() {
    const now = Date.now();
    if (this.issuerCache && this.issuerCache.expireAt > now) {
      return this.issuerCache.candidates;
    }
    const rows = await this.credentialEntity.find({
      where: {
        status: 1,
        remark: Like('%美丽俱乐部%'),
      },
    });
    const candidates = rows
      .filter(e => (e.scopes || []).includes(STAFF_TICKET_SCOPE))
      .map(e => ({
        appId: e.appId,
        appSecret: e.appSecret,
        brandIds: (e.brandIds || []).filter(Boolean),
      }));
    this.issuerCache = {
      candidates,
      expireAt: now + StaffTicketService.ISSUER_CACHE_TTL_MS,
    };
    return candidates;
  }

  /**
   * 凭据品牌白名单是否授权某品牌('*' 通配全部品牌)
   */
  private brandAllowed(brandIds: string[], brandId: number): boolean {
    return brandIds.includes('*') || brandIds.includes(String(brandId));
  }

  /**
   * 组票载荷(拆分方案 §3.2;品牌名称补齐)
   */
  private async buildPayload(
    scope: StaffScope,
    brand: { id: number; name: string },
    aud: string,
    now: number
  ) {
    const brandRow = await this.brandEntity.findOneBy({ id: brand.id });
    brand.name = brandRow?.name || `品牌${brand.id}`;
    const identities: { type: 'guide' | 'expert'; extId: number }[] = [];
    if (scope.guideId) {
      identities.push({ type: 'guide', extId: scope.guideId });
    }
    if (scope.expertId) {
      identities.push({ type: 'expert', extId: scope.expertId });
    }
    const scopeTypeMap = {
      HQ: 'HQ',
      DEALER: 'DEALER',
      STORE: 'STORE',
      SELF_GUID: 'SELF',
      SELF_EXPERT: 'SELF',
    } as const;
    // 企业微信成员 userid（员工端企微登录绑定后带出，商城侧落 StaffAccount.wecomUserid）
    const staffRow = await this.staffStaffEntity.findOneBy({
      id: scope.staffUserId,
    });
    return {
      v: 1,
      iss: 'luolifen-itemcode',
      aud,
      jti: randomUUID(),
      iat: now,
      exp: now + STAFF_TICKET_TTL_SECONDS,
      brand: { id: brand.id, name: brand.name },
      staff: {
        extId: scope.staffUserId,
        adminExtId: scope.adminId,
        name: scope.name,
        phone: scope.phone || null,
        ...(staffRow?.qywxUserId ? { qywxUserId: staffRow.qywxUserId } : {}),
        ...(staffRow?.personId
          ? { personExtId: Number(staffRow.personId) }
          : {}),
      },
      org: {
        dealerId: scope.dealerId,
        name: scope.dealerName,
        isStore: scope.isStore,
        path: scope.dealerPath,
      },
      roles: scope.roles,
      identities,
      scope: scopeTypeMap[scope.scopeType],
    };
  }
}

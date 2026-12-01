import { Provide, Inject } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Like, Equal } from 'typeorm';
import * as jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { Context } from '@midwayjs/koa';
import { StaffScopeService, StaffScope } from './scope';
import { OpenAppCredentialEntity } from '../../mall/entity/credential';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { BrandConfEntity } from '../../brand/entity/conf';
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

  @Inject()
  ctx: Context;

  @Inject()
  staffScopeService: StaffScopeService;

  /** 签发密钥,进程内 60 秒缓存(凭据换签不用等缓存过期场景很少) */
  private issuerCache: {
    credentialId: number;
    appId: string;
    appSecret: string;
    brandIds: string[];
    expireAt: number;
  } | null = null;
  private static ISSUER_CACHE_TTL_MS = 60 * 1000;

  /** 限流:key=staffUserId,窗口 60 秒,最多 10 次 */
  private rateLimit = new Map<number, number[]>();
  private static RATE_LIMIT_WINDOW_MS = 60 * 1000;
  private static RATE_LIMIT_MAX = 10;

  /**
   * 签发员工票
   */
  async issue(): Promise<StaffTicketResult> {
    const staffUserId = this.ctx.staff?.id;
    if (!staffUserId) {
      throw new Error('登录态缺失');
    }

    // 1. 限流(10 次/分钟,防刷)
    this.checkRateLimit(staffUserId);

    // 2. 范围解析(状态校验在解析内部;解析不到即账号不可用)
    const scope = await this.staffScopeService.resolveByStaffUserId(
      staffUserId
    );
    if (!scope) {
      throw new Error('账号不可用,请联系管理员');
    }

    // 3. 找签发凭据:美丽俱乐部的启用凭据,须含 staff:ticket 作用域
    const issuer = await this.loadIssuer();
    if (!issuer) {
      throw new Error('未配置美丽俱乐部凭据,无法签发');
    }

    // 4. 品牌交集:员工代理品牌 ∩ 凭据授权品牌('*' = 全部);取第一个作为票品牌
    const brand = this.pickBrand(scope, issuer.brandIds);
    if (!brand) {
      throw new Error('品牌未授权,无法签发');
    }

    // 5. 美丽俱乐部地址(brand_conf.mallBaseUrl,签票接口返回给员工端换会话用)
    const conf = await this.brandConfEntity.findOneBy({
      brandId: Equal(brand.id),
    });
    if (!conf?.mallBaseUrl) {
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

    return {
      ticket,
      mallBaseUrl: conf.mallBaseUrl,
      brand: { id: brand.id, name: brand.name },
      expiresIn: STAFF_TICKET_TTL_SECONDS,
    };
  }

  /**
   * 限流检查:滑动窗口内超过上限直接拒绝
   */
  private checkRateLimit(staffUserId: number) {
    const now = Date.now();
    const hits = (this.rateLimit.get(staffUserId) || []).filter(
      t => t > now - StaffTicketService.RATE_LIMIT_WINDOW_MS
    );
    if (hits.length >= StaffTicketService.RATE_LIMIT_MAX) {
      throw new Error('签发过于频繁,请稍后再试');
    }
    hits.push(now);
    this.rateLimit.set(staffUserId, hits);
  }

  /**
   * 找签发凭据:备注含"美丽俱乐部"、启用、含 staff:ticket 作用域
   */
  private async loadIssuer() {
    const now = Date.now();
    if (this.issuerCache && this.issuerCache.expireAt > now) {
      return this.issuerCache;
    }
    const rows = await this.credentialEntity.find({
      where: {
        status: 1,
        remark: Like('%美丽俱乐部%'),
      },
    });
    const hit = rows.find(e => (e.scopes || []).includes(STAFF_TICKET_SCOPE));
    if (!hit) {
      return null;
    }
    this.issuerCache = {
      credentialId: hit.id,
      appId: hit.appId,
      appSecret: hit.appSecret,
      brandIds: hit.brandIds || [],
      expireAt: now + StaffTicketService.ISSUER_CACHE_TTL_MS,
    };
    return this.issuerCache;
  }

  /**
   * 品牌选择:员工代理品牌 ∩ 凭据授权品牌,取第一个;无交集返回 null
   */
  private pickBrand(
    scope: StaffScope,
    credentialBrandIds: string[]
  ): { id: number; name: string } | null {
    const candidateIds = scope.brandIds;
    if (candidateIds.length === 0) {
      return null;
    }
    const allowAll = credentialBrandIds.includes('*');
    const allowed = credentialBrandIds
      .map(e => parseInt(e, 10))
      .filter(e => !isNaN(e));
    const hitId = allowAll
      ? candidateIds[0]
      : candidateIds.find(id => allowed.includes(id));
    if (hitId == null) {
      return null;
    }
    return { id: hitId, name: '' };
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

import { BaseService, CoolCommException } from '@cool-midway/core';
import { Config, Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import axios from 'axios';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { BrandConfEntity } from '../../brand/entity/conf';
import { OpenAppCredentialEntity } from '../../mall/entity/credential';
import { computeOpenSign } from '../../mall/service/sign';
import {
  MALL_NOTIFY_ENDPOINTS,
  StaffWecomOAuthUrlRequestSchema,
  StaffWecomOAuthUrlResponseSchema,
  StaffWecomOAuthUserRequestSchema,
  StaffWecomOAuthUserResponseSchema,
  StaffWecomSessionQuerySchema,
  StaffWecomSessionResponseSchema,
} from '../../mall/open_mall_contract';
import { StaffStaffEntity } from '../entity/staff';
import { BasePersonService } from '../../base/service/person';
import { normalizePhone } from '../../base/person_backfill';

/**
 * 企业微信登录未绑定员工账号业务码（不签发 token，前端据此回落原登录方式）
 */
export const QYWX_NOT_BOUND = 'QYWX_NOT_BOUND';

/** 短时绑定令牌用途标记（防止被员工登录 token 等其他分支复用） */
export const QYWX_BIND_TOKEN_PURPOSE = 'staff-qywx-bind';
/** 短时绑定令牌有效期（10 分钟） */
export const QYWX_BIND_TOKEN_TTL_SECONDS = 10 * 60;

export interface QywxSessionResult {
  userId: string;
  /** 企微通讯录手机号（规范化 11 位；上游未返回/不合法为 null） */
  mobile: string | null;
}

export interface QywxBindTokenPayload {
  userid: string;
  mobile: string | null;
}

/** 企微 OAuth2 授权 code 换回的身份 */
export interface WecomOAuthUserResult {
  userId: string;
  /** 通讯录手机号（规范化 11 位；未返回/不合法为 null） */
  mobile: string | null;
  /** 通讯录姓名（未返回为 null） */
  name: string | null;
}

/** 环境变量布尔解析：1/true/yes/on 视为真 */
function parseEnvFlag(raw: any): boolean {
  return ['1', 'true', 'yes', 'on'].includes(
    String(raw ?? '')
      .trim()
      .toLowerCase()
  );
}

/**
 * 企业微信登录不可用（meiliclub 未配置/不可达/返回异常）：
 * 独立异常类型供上层识别并回落微信或账号密码登录，不让登录整体 500
 */
export class StaffQywxUnavailableError extends CoolCommException {
  constructor(message = '企业微信登录不可用，请使用微信或账号密码登录') {
    super(message);
  }
}

/** 单次外呼超时（5–10 秒，登录链路不能被慢上游拖住） */
const WECOM_SESSION_TIMEOUT_MS = 8000;

/** 凭据 + 商城地址缓存时长（60 秒，同 outbox/ticket 口径） */
const TARGET_CACHE_TTL_MS = 60 * 1000;

interface WecomTarget {
  appId: string;
  appSecret: string;
  mallBaseUrl: string;
}

/**
 * 员工端企业微信登录（wx.qy.login -> meiliclub 开放查询 staff_wecom_session -> userid）
 *
 * 流程：小程序在企微内调 wx.qy.login 得 code -> 本服务用开放通道签名协议
 * 调 meiliclub POST /api/open/staff/wecom-session 换企微成员 userid
 * （企微凭据与 qyapi 调用统一收在美丽俱乐部，mono 不再持有企微配置）。
 *
 * 出站签名与凭据沿用开放通道现有口径：open_app_credential（备注含美丽俱乐部、启用）
 * 取 appId/appSecret，brand_conf.mallBaseUrl 作基底地址，签名算法同
 * mall/service/sign.ts 的 computeOpenSign；rawBody 即发送的 JSON 原文。
 */
@Provide()
export class StaffQywxService extends BaseService {
  @InjectEntityModel(OpenAppCredentialEntity)
  credentialEntity: Repository<OpenAppCredentialEntity>;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @Inject()
  basePersonService: BasePersonService;

  @Config('module.staff.jwt')
  jwtConfig;

  @Config('module.staff.qywx')
  qywxConfig;

  @Logger()
  logger: ILogger;

  /**
   * code -> { userid, mobile } 短期缓存：qywx 登录接口换过一次的 code 是一次性的，
   * 登录与绑定链路可复用本次解析结果；不重新消费 qyapi。
   */
  private codeCache = new Map<
    string,
    { userId: string; mobile: string | null; expireAt: number }
  >();
  private static CODE_CACHE_TTL_MS = 5 * 60 * 1000;

  /** 凭据 + 美丽俱乐部地址缓存（60 秒，避免每次登录查库） */
  private targetCache: { target: WecomTarget | null; expireAt: number } | null =
    null;

  /**
   * 解析出呼目标：美丽俱乐部启用的开放通道凭据 + 品牌配置里的 mallBaseUrl。
   * 登录发生在用户身份确认之前，没有品牌上下文：优先按凭据 brandIds 里第一个
   * 具体品牌匹配 brand_conf，匹配不到（如 '*' 通配）取 mallBaseUrl 最小的有效品牌配置。
   * 任一缺失返回 null（fail-closed，不发起外呼）。
   */
  async resolveTarget(): Promise<WecomTarget | null> {
    const now = Date.now();
    if (this.targetCache && this.targetCache.expireAt > now) {
      return this.targetCache.target;
    }
    const credentialRows = await this.credentialEntity.find({
      where: { status: 1 },
    });
    // simple-array 无法用 LIKE，启用凭据一次取回后内存过滤备注（同 outbox）
    const credentials = (credentialRows || []).filter(e =>
      (e.remark || '').includes('美丽俱乐部')
    );
    const confRows = (await this.brandConfEntity.find()) || [];
    const withUrl = confRows
      .map(conf => ({
        brandId: Number(conf.brandId),
        url: String(conf.mallBaseUrl || '')
          .trim()
          .replace(/\/+$/, ''),
      }))
      .filter(item => item.url)
      .sort((a, b) => a.brandId - b.brandId);

    let target: WecomTarget | null = null;
    for (const cred of credentials) {
      const brandIds = (cred.brandIds || []).filter(Boolean);
      const concreteBrandIds = brandIds
        .filter(id => id !== '*')
        .map(id => Number(id))
        .filter(id => Number.isFinite(id) && id > 0);
      const conf =
        withUrl.find(item => concreteBrandIds.includes(item.brandId)) ||
        withUrl[0];
      if (conf) {
        target = {
          appId: cred.appId,
          appSecret: cred.appSecret,
          mallBaseUrl: conf.url,
        };
        break;
      }
    }
    this.targetCache = {
      target,
      expireAt: now + TARGET_CACHE_TTL_MS,
    };
    return target;
  }

  /**
   * 用小程序 code 换企微成员 userid（优先命中短期缓存）
   */
  async code2UserId(code: string): Promise<string> {
    const session = await this.code2Session(code);
    return session.userId;
  }

  /**
   * 用小程序 code 换企微成员 userid + 可选通讯录手机号（优先命中短期缓存）
   */
  async code2Session(code: string): Promise<QywxSessionResult> {
    if (!code) {
      throw new CoolCommException('缺少企业微信登录凭证');
    }
    const hit = this.codeCache.get(code);
    if (hit && hit.expireAt > Date.now()) {
      return { userId: hit.userId, mobile: hit.mobile || null };
    }
    const parsedQuery = StaffWecomSessionQuerySchema.safeParse({ code });
    if (!parsedQuery.success) {
      throw new CoolCommException('企业微信登录凭证不合法');
    }
    const target = await this.resolveTarget();
    if (!target) {
      this.logger.warn(
        '企业微信登录不可用：未配置美丽俱乐部开放通道凭据或 mallBaseUrl'
      );
      throw new StaffQywxUnavailableError();
    }
    try {
      const rawBody = JSON.stringify(parsedQuery.data);
      const data = await this.postSigned(
        target,
        MALL_NOTIFY_ENDPOINTS.staffWecomSession,
        rawBody
      );
      const { userId, mobile } = this.parseWecomSessionDetail(data);
      this.cacheCode(code, userId, mobile);
      return { userId, mobile };
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;
      this.logger.warn(
        `企业微信登录换取 userid 失败: 上游 ${status ?? '无响应'} ${
          JSON.stringify(err?.response?.data)?.slice(0, 200) ?? ''
        } ${err?.message || err}`
      );
      // 统一转成可识别业务异常（非 500），上层回落原登录方式
      if (err instanceof StaffQywxUnavailableError) {
        throw err;
      }
      throw new StaffQywxUnavailableError(
        typeof message === 'string' && message
          ? `企业微信登录不可用：${message}`
          : undefined
      );
    }
  }

  /**
   * 解析 staff_wecom_session 响应（{ userid, mobile? }）。
   * 美丽俱乐部有全局响应包装 { success, statusCode, data: { userid, mobile } }，
   * 兼容裸 { userid, mobile } 形状（同 staff/service/voice.ts）。
   */
  parseWecomSession(data: any): string {
    return this.parseWecomSessionDetail(data).userId;
  }

  /**
   * 解析 userid 与可选 mobile；mobile 规范化校验失败视为无（不阻断登录）
   */
  parseWecomSessionDetail(data: any): QywxSessionResult {
    const rawUserId = data?.data?.userid ?? data?.userid;
    const rawMobile = data?.data?.mobile ?? data?.mobile;
    const parsed = StaffWecomSessionResponseSchema.safeParse({
      userid: rawUserId,
    });
    if (!parsed.success) {
      throw new CoolCommException(
        `企业微信登录失败：${data?.message || '获取企业微信身份失败'}`
      );
    }
    return {
      userId: parsed.data.userid,
      mobile: normalizePhone(rawMobile),
    };
  }

  /**
   * 开放通道签名 POST（沿用 wecom-session 的签名口径）
   * rawBody 必须与签名原文逐字节一致
   */
  private async postSigned(
    target: WecomTarget,
    endpointPath: string,
    rawBody: string
  ): Promise<any> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomUUID().replace(/-/g, '');
    const sign = computeOpenSign(
      target.appSecret,
      target.appId,
      timestamp,
      nonce,
      rawBody
    );
    const url = `${target.mallBaseUrl}${endpointPath}`;
    const res = await axios.post(url, rawBody, {
      headers: {
        'Content-Type': 'application/json',
        'X-App-Id': target.appId,
        'X-Timestamp': timestamp,
        'X-Nonce': nonce,
        'X-Sign': sign,
        'X-Request-Id': crypto.randomUUID(),
      },
      timeout: WECOM_SESSION_TIMEOUT_MS,
      // 保持 body 原样字符串，保证签名与请求体逐字节一致
      transformRequest: [(data: any) => data],
    });
    return res?.data;
  }

  /**
   * 取企微 OAuth2 授权跳转地址（mono 授权页 → meiliclub staff_wecom_oauth_url）
   */
  async wecomOAuthUrl(params: {
    redirectUri: string;
    state: string;
  }): Promise<{ url: string }> {
    const parsed = StaffWecomOAuthUrlRequestSchema.safeParse(params || {});
    if (!parsed.success) {
      throw new CoolCommException('企业微信授权参数不合法');
    }
    const target = await this.resolveTarget();
    if (!target) {
      this.logger.warn(
        '企业微信授权不可用：未配置美丽俱乐部开放通道凭据或 mallBaseUrl'
      );
      throw new StaffQywxUnavailableError('企业微信授权不可用，请稍后重试');
    }
    try {
      const rawBody = JSON.stringify(parsed.data);
      const data = await this.postSigned(
        target,
        MALL_NOTIFY_ENDPOINTS.staffWecomOauthUrl,
        rawBody
      );
      const rawUrl = data?.data?.url ?? data?.url;
      const resp = StaffWecomOAuthUrlResponseSchema.safeParse({ url: rawUrl });
      if (!resp.success) {
        throw new CoolCommException('企业微信授权地址响应缺少 url');
      }
      return { url: resp.data.url };
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;
      this.logger.warn(
        `企业微信授权取跳转地址失败: 上游 ${status ?? '无响应'} ${
          JSON.stringify(err?.response?.data)?.slice(0, 200) ?? ''
        } ${err?.message || err}`
      );
      if (err instanceof StaffQywxUnavailableError) {
        throw err;
      }
      throw new StaffQywxUnavailableError(
        typeof message === 'string' && message
          ? `企业微信授权不可用：${message}`
          : undefined
      );
    }
  }

  /**
   * 用 OAuth2 授权回调 code 换企微成员身份（mono 授权页 → meiliclub staff_wecom_oauth_user）
   * 兼容 meiliclub 全局响应包装 { success, statusCode, data } 与裸响应
   */
  async wecomOAuthUser(params: {
    code: string;
  }): Promise<WecomOAuthUserResult> {
    const parsed = StaffWecomOAuthUserRequestSchema.safeParse(params || {});
    if (!parsed.success) {
      throw new CoolCommException('缺少企业微信授权码');
    }
    const target = await this.resolveTarget();
    if (!target) {
      this.logger.warn(
        '企业微信授权不可用：未配置美丽俱乐部开放通道凭据或 mallBaseUrl'
      );
      throw new StaffQywxUnavailableError('企业微信授权不可用，请稍后重试');
    }
    try {
      const rawBody = JSON.stringify(parsed.data);
      const data = await this.postSigned(
        target,
        MALL_NOTIFY_ENDPOINTS.staffWecomOauthUser,
        rawBody
      );
      return this.parseWecomOAuthUser(data);
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;
      this.logger.warn(
        `企业微信授权换取身份失败: 上游 ${status ?? '无响应'} ${
          JSON.stringify(err?.response?.data)?.slice(0, 200) ?? ''
        } ${err?.message || err}`
      );
      if (err instanceof StaffQywxUnavailableError) {
        throw err;
      }
      throw new StaffQywxUnavailableError(
        typeof message === 'string' && message
          ? `企业微信授权不可用：${message}`
          : undefined
      );
    }
  }

  /** 解析 staff_wecom_oauth_user 响应：{ userid, mobile?, name? } */
  parseWecomOAuthUser(data: any): WecomOAuthUserResult {
    const rawUserId = data?.data?.userid ?? data?.userid;
    const rawMobile = data?.data?.mobile ?? data?.mobile;
    const rawName = data?.data?.name ?? data?.name;
    const payload: any = { userid: rawUserId };
    if (rawMobile !== undefined && rawMobile !== null) {
      payload.mobile = rawMobile;
    }
    if (rawName !== undefined && rawName !== null) {
      payload.name = rawName;
    }
    const parsed = StaffWecomOAuthUserResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new CoolCommException(
        `企业微信授权失败：${data?.message || '获取企业微信身份失败'}`
      );
    }
    return {
      userId: parsed.data.userid,
      mobile: normalizePhone(parsed.data.mobile),
      name:
        typeof parsed.data.name === 'string' && parsed.data.name.trim()
          ? parsed.data.name.trim()
          : null,
    };
  }

  /** 企微 OAuth 授权页开关（STAFF_QYWX_OAUTH_ENABLED，默认关闭） */
  isWecomOAuthEnabled(): boolean {
    const cfg = (this as any).qywxConfig;
    if (cfg && typeof cfg === 'object' && 'oauthEnabled' in cfg) {
      return !!cfg.oauthEnabled;
    }
    return parseEnvFlag(process.env.STAFF_QYWX_OAUTH_ENABLED);
  }

  /**
   * mono 对外基址（用于拼 OAuth 回调地址），无尾斜杠；未配置返回空串
   * 配置项 module.staff.qywx.oauthBaseUrl，环境变量 APP_BASE_URL（兼容 SERVER_URL）
   */
  getWecomOAuthBaseUrl(): string {
    const cfg = (this as any).qywxConfig;
    if (
      cfg &&
      typeof cfg === 'object' &&
      typeof cfg.oauthBaseUrl === 'string' &&
      cfg.oauthBaseUrl
    ) {
      return cfg.oauthBaseUrl.trim().replace(/\/+$/, '');
    }
    const raw = process.env.APP_BASE_URL || process.env.SERVER_URL || '';
    return String(raw).trim().replace(/\/+$/, '');
  }

  /**
   * 记录 code -> { userid, mobile } 缓存，顺带清理过期项防止长期驻留
   */
  cacheCode(code: string, userId: string, mobile: string | null = null) {
    const now = Date.now();
    if (this.codeCache.size > 2000) {
      for (const [key, item] of this.codeCache) {
        if (item.expireAt <= now) {
          this.codeCache.delete(key);
        }
      }
    }
    this.codeCache.set(code, {
      userId,
      mobile: mobile || null,
      expireAt: now + StaffQywxService.CODE_CACHE_TTL_MS,
    });
  }

  private getJwtSecret(): string {
    return this.jwtConfig?.secret || 'luolifen-staff-jwt-secret';
  }

  /**
   * 签发短时 bindToken（初始登录未绑定后，微信/账号登录携带它完成企微绑定，
   * 替代跨请求复用一次性 qywxCode）
   */
  createBindToken(userid: string, mobile?: string | null): string {
    const payload: any = {
      purpose: QYWX_BIND_TOKEN_PURPOSE,
      userid: String(userid || '').trim(),
    };
    const normalizedMobile = normalizePhone(mobile);
    if (normalizedMobile) {
      payload.mobile = normalizedMobile;
    }
    return jwt.sign(payload, this.getJwtSecret(), {
      expiresIn: QYWX_BIND_TOKEN_TTL_SECONDS,
    });
  }

  /**
   * 校验 bindToken：验签 + 过期 + 用途标记 + userid 非空；失败返回 null
   */
  verifyBindToken(token?: string): QywxBindTokenPayload | null {
    if (!token || typeof token !== 'string') {
      return null;
    }
    try {
      const info: any = jwt.verify(token, this.getJwtSecret());
      if (!info || info.purpose !== QYWX_BIND_TOKEN_PURPOSE) {
        return null;
      }
      if (typeof info.userid !== 'string' || !info.userid.trim()) {
        return null;
      }
      return {
        userid: info.userid.trim(),
        mobile: normalizePhone(info.mobile),
      };
    } catch {
      return null;
    }
  }

  /**
   * 原登录（微信 code / 账号密码）携带 qywxBindToken 或旧 qywxCode 时顺手绑定：
   * 优先校验 bindToken（不再消费 qywxCode）；无 bindToken 时兼容旧 code 路径。
   * 失败只记日志，不影响正常登录
   */
  async bindStaff(
    staffUserId: number,
    qywxCode?: string,
    qywxBindToken?: string
  ): Promise<void> {
    if (!staffUserId) {
      return;
    }
    if (!qywxBindToken && !qywxCode) {
      return;
    }
    try {
      if (qywxBindToken) {
        const payload = this.verifyBindToken(qywxBindToken);
        if (!payload) {
          this.logger.warn(
            `员工 ${staffUserId} 绑定企业微信失败: qywxBindToken 无效或已过期`
          );
          return;
        }
        await this.saveStaffQywxUserId(staffUserId, payload.userid);
        return;
      }
      const userId = await this.code2UserId(qywxCode);
      await this.saveStaffQywxUserId(staffUserId, userId);
    } catch (err) {
      this.logger.warn(
        `员工 ${staffUserId} 绑定企业微信失败: ${err?.message || err}`
      );
    }
  }

  /**
   * 写入员工行 qywxUserId，并统一绑定 WECOM_USERID 身份键（唯一性校验：
   * 已被其他 person 绑定则冲突不覆盖，记录 warn）
   */
  async saveStaffQywxUserId(staffUserId: number, userId: string) {
    if (!staffUserId || !userId) {
      return;
    }
    const staff = await this.staffStaffEntity.findOneBy({ id: staffUserId });
    if (staff && this.basePersonService) {
      let personId =
        staff.personId && Number(staff.personId) > 0
          ? Number(staff.personId)
          : null;
      if (!personId) {
        try {
          personId = await this.basePersonService.ensureStaffPerson(staff);
        } catch (err: any) {
          this.logger.warn(
            `员工 ${staffUserId} 挂接人员主档失败: ${err?.message || err}`
          );
        }
      }
      if (personId) {
        const res = await this.basePersonService.bindIdentity({
          personId,
          identityType: 'wecom_userid',
          identityValue: userId,
          sourceTable: 'staff_staff',
          sourceId: staffUserId,
          verified: 1,
        });
        if (!res.ok && res.reason === 'CONFLICT') {
          this.logger.warn(
            `员工 ${staffUserId} 绑定企业微信失败: wecom_userid ${userId} 已绑定其他人员主档 ${(
              res.conflictPersonIds || []
            ).join(',')}`
          );
          return;
        }
      }
    }
    await this.staffStaffEntity.update(
      { id: staffUserId },
      { qywxUserId: userId }
    );
  }
}

import { Config, InjectClient, ILogger, Logger, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import axios from 'axios';
import * as crypto from 'crypto';
import { Repository } from 'typeorm';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { normalizePhone } from '../../base/person_backfill';

const WECOM_API_BASE = 'https://qyapi.weixin.qq.com/cgi-bin';
const WECOM_HTTP_TIMEOUT_MS = 5000;
const CONFIG_CACHE_TTL_MS = 60 * 1000;

/** 员工端小程序默认 appid（仅作最终兜底，优先入参 → staff/config.ts → WX_STAFF_MINI_APPID） */
export const DEFAULT_STAFF_MINI_APPID = 'wx379969ae538733fc';

/** 企微纯文本应用消息 content 字节上限（UTF-8） */
export const WECOM_TEXT_MAX_BYTES = 2048;

/** 企微「模板卡片/小程序不可用」类错误码：降级纯文本重发 */
export const CARD_FALLBACK_ERRCODES = new Set([90207, 90206, 40058]);

/** 降级纯文本成功时写入 error 的标记前缀（与 meiliclub 对齐） */
export const CARD_FALLBACK_ERROR_PREFIX = 'FALLBACK_TEXT';

/** 企微「成员不可达」类错误码：按 SKIPPED 记，不重试 */
const SKIPPED_ERRCODES = new Set([81013]);

/** 未配置集团企业微信应用凭据 */
export class WecomNotConfiguredError extends Error {
  readonly code = 'WECOM_NOT_CONFIGURED';

  constructor(
    message = '集团企业微信未配置：请配置环境变量 WX_WORK_CORP_ID/WX_WORK_SECRET/WX_WORK_AGENT_ID 或在全局配置中填写企业微信凭据'
  ) {
    super(message);
    this.name = 'WecomNotConfiguredError';
  }
}

/** 企微 API 返回 errcode !== 0 的业务错误 */
export class WecomApiError extends Error {
  readonly errcode: number;
  readonly errmsg: string;

  constructor(
    errcode: number,
    errmsg: string,
    message = `企业微信 API 错误: ${errmsg} (errcode: ${errcode})`
  ) {
    super(message);
    this.name = 'WecomApiError';
    this.errcode = errcode;
    this.errmsg = errmsg;
  }
}

/** OAuth2 授权未拿到 user_ticket：用户未同意 snsapi_privateinfo 敏感信息授权或应用权限不足 */
export class WecomOAuthConsentRequiredError extends Error {
  readonly code = 'WECOM_OAUTH_CONSENT_REQUIRED';

  constructor(
    message = '企业微信授权未获得敏感信息授权：请在授权页同意手机号授权后重试'
  ) {
    super(message);
    this.name = 'WecomOAuthConsentRequiredError';
  }
}

export interface GroupWecomConfig {
  corpId: string;
  secret: string;
  agentId: number | null;
}

export interface GroupWecomOAuthUser {
  userid: string;
  mobile?: string;
  name?: string;
}

export type StaffWecomSendStatus = 'SENT' | 'SKIPPED' | 'FAILED';

export interface StaffWecomSendResult {
  status: StaffWecomSendStatus;
  error?: string;
}

export interface SendStaffWecomMessageInput {
  wecomUserId: string;
  msgType?: 'template_card' | 'text';
  title: string;
  body: string;
  appid?: string;
  page?: string;
  brandName?: string;
  avatarUrl?: string;
}

/** 解析正整数 agentId；非法或非正整数返回 null */
export function parsePositiveAgentId(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

/** 校验公网 https 图片地址（排除 localhost 与 127.*） */
export function isValidPublicHttpsUrl(raw?: string | null): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.startsWith('127.')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** 按 UTF-8 字节截断文本，超长末尾补省略号 */
export function truncateWecomText(
  text: string,
  maxBytes = WECOM_TEXT_MAX_BYTES
): string {
  const str = String(text ?? '');
  if (Buffer.byteLength(str, 'utf8') <= maxBytes) return str;
  const ellipsis = '…';
  const budget = Math.max(0, maxBytes - Buffer.byteLength(ellipsis, 'utf8'));
  let out = '';
  let bytes = 0;
  for (const ch of str) {
    const size = Buffer.byteLength(ch, 'utf8');
    if (bytes + size > budget) break;
    out += ch;
    bytes += size;
  }
  return `${out}${ellipsis}`;
}

/** 拼装纯文本应用消息内容（[brandName] title\nbody\n查看详情：page，UTF-8 2048 字节截断） */
export function buildStaffTextContent(params: {
  title: string;
  body: string;
  page?: string;
  brandName?: string;
}): string {
  const brand =
    typeof params.brandName === 'string' ? params.brandName.trim() : '';
  const title = typeof params.title === 'string' ? params.title.trim() : '';
  const body = typeof params.body === 'string' ? params.body.trim() : '';
  const page = typeof params.page === 'string' ? params.page.trim() : '';
  const header = brand ? `[${brand}] ${title}` : title;
  const lines = [header, body, page ? `查看详情：${page}` : ''].filter(Boolean);
  return truncateWecomText(lines.join('\n'), WECOM_TEXT_MAX_BYTES);
}

/** 组装 template_card（text_notice）请求体 */
export function buildStaffCardPayload(params: {
  wecomUserId: string;
  agentId: number;
  title: string;
  body: string;
  appid: string;
  page?: string;
  brandName?: string;
  avatarUrl?: string;
}): Record<string, unknown> {
  const source: Record<string, string> = {};
  if (isValidPublicHttpsUrl(params.avatarUrl)) {
    source.icon_url = String(params.avatarUrl).trim();
  }
  const brandDesc =
    typeof params.brandName === 'string'
      ? params.brandName.trim().slice(0, 12)
      : '';
  if (brandDesc) {
    source.desc = brandDesc;
  }
  const page = typeof params.page === 'string' ? params.page.trim() : '';
  const cardAction: Record<string, unknown> = {
    type: 2,
    appid: params.appid,
  };
  if (page) {
    cardAction.pagepath = page;
  }
  const templateCard: Record<string, unknown> = {
    card_type: 'text_notice',
    ...(Object.keys(source).length > 0 ? { source } : {}),
    main_title: { title: params.title },
    sub_title_text: params.body,
    card_action: cardAction,
  };
  return {
    touser: params.wecomUserId,
    msgtype: 'template_card',
    agentid: params.agentId,
    template_card: templateCard,
    enable_duplicate_check: 1,
  };
}

/** 组装纯文本应用消息请求体 */
export function buildStaffTextPayload(params: {
  wecomUserId: string;
  agentId: number;
  title: string;
  body: string;
  page?: string;
  brandName?: string;
}): Record<string, unknown> {
  return {
    touser: params.wecomUserId,
    msgtype: 'text',
    agentid: params.agentId,
    text: {
      content: buildStaffTextContent({
        title: params.title,
        body: params.body,
        page: params.page,
        brandName: params.brandName,
      }),
    },
  };
}

/** 从错误中提取企微 errcode（无则 null） */
export function extractWecomErrcode(error: unknown): number | null {
  if (error instanceof WecomApiError && Number.isFinite(error.errcode)) {
    return error.errcode;
  }
  const message = error instanceof Error ? error.message : String(error ?? '');
  const match = message.match(/errcode[:=]\s*(-?\d+)/i);
  return match ? Number(match[1]) : null;
}

/** 判断卡片发送错误是否应降级纯文本重发 */
export function shouldFallbackToText(error: unknown): boolean {
  const errcode = extractWecomErrcode(error);
  return errcode !== null && CARD_FALLBACK_ERRCODES.has(errcode);
}

/** 构造降级纯文本成功时的 error 提示（截断 500 字符） */
export function buildCardFallbackError(opts: {
  errcode: number | null;
  errmsg: string;
  appid: string;
  page?: string;
}): string {
  const message =
    `${CARD_FALLBACK_ERROR_PREFIX}: 卡片被拒(errcode=${
      opts.errcode ?? 'unknown'
    }) ${opts.errmsg}，` +
    `已降级纯文本发送；请确认企微后台已把小程序 ${
      opts.appid || '未配置'
    } 关联到集团员工自建应用，` +
    `修复后点重试可重发卡片；pagepath=${opts.page || '无'}`;
  return message.slice(0, 500);
}

/** 企微发送错误分类：81013 / invaliduser / unlicenseduser → SKIPPED；其余 → FAILED */
export function classifyWecomSendFailure(error: unknown): StaffWecomSendResult {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const errcode = extractWecomErrcode(error);
  const lower = message.toLowerCase();
  if (
    lower.includes('invaliduser') ||
    lower.includes('unlicenseduser') ||
    (errcode !== null && SKIPPED_ERRCODES.has(errcode))
  ) {
    return { status: 'SKIPPED', error: message.slice(0, 500) };
  }
  return { status: 'FAILED', error: message.slice(0, 500) };
}

/**
 * 集团企业微信客户端（1+N 分层架构中的「1 个集团自建应用」）
 *
 * 职责：
 * - 统一读取集团企微配置（env WX_WORK_CORP_ID/SECRET/AGENT_ID 逐字段优先，缺省回落 conf_conf，60s 短缓存）；
 * - 缓存并刷新 access_token（key 含 corpId + secret md5 指纹，TTL = expires_in * 0.9）；
 * - 员工端 wx.qy.login 的 jscode2session 与 best-effort 成员手机号查询；
 * - 首次登录 OAuth2 授权页地址拼装与 code → userid + mobile 换取；
 * - 跨品牌统一员工通知推送（template_card + 90207/90206/40058 自动降级纯文本）与既有库存预警共用。
 */
@Provide()
export class GroupWecomService {
  @InjectEntityModel(ConfConfEntity)
  confConfEntity: Repository<ConfConfEntity>;

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Config('module.staff.wx')
  staffWxConfig;

  @Logger()
  logger: ILogger;

  private configCache: { config: GroupWecomConfig; expireAt: number } | null =
    null;

  private tokenCache = new Map<string, { token: string; expireAt: number }>();

  /** 清除内存配置缓存与 token 缓存（供单测/热切配置使用） */
  clearCache(): void {
    this.configCache = null;
    this.tokenCache.clear();
  }

  /**
   * 读取集团企微配置：env 逐字段优先，缺省回落数据库 conf_conf；60s 内存短缓存。
   * corpId 或 secret 为空时抛 WecomNotConfiguredError。
   */
  async getConfig(): Promise<GroupWecomConfig> {
    const now = Date.now();
    if (this.configCache && this.configCache.expireAt > now) {
      return this.configCache.config;
    }

    const envCorpId = (process.env.WX_WORK_CORP_ID || '').trim();
    const envSecret = (process.env.WX_WORK_SECRET || '').trim();
    const envAgentIdRaw = (process.env.WX_WORK_AGENT_ID || '').trim();

    let dbConf: ConfConfEntity | null = null;
    if (
      (!envCorpId || !envSecret || !envAgentIdRaw) &&
      this.confConfEntity?.findOne
    ) {
      dbConf = await this.confConfEntity.findOne({ where: {} });
    }

    const corpId = envCorpId || String(dbConf?.corpId || '').trim();
    const secret = envSecret || String(dbConf?.corpSecret || '').trim();
    const agentIdRaw = envAgentIdRaw || String(dbConf?.agentId || '').trim();
    const agentId = parsePositiveAgentId(agentIdRaw);

    if (!corpId || !secret) {
      throw new WecomNotConfiguredError();
    }

    const config: GroupWecomConfig = { corpId, secret, agentId };
    this.configCache = {
      config,
      expireAt: now + CONFIG_CACHE_TTL_MS,
    };
    return config;
  }

  /**
   * 获取集团企微 access_token：
   * - 缓存 key 含 corpId + md5(secret).slice(0, 8)，换 secret 立即生效不串用；
   * - TTL = Math.floor((expires_in || 7200) * 0.9) 秒；
   * - 优先读写内存 Map + midwayCache（单测无缓存后端时自动走内存）；
   * - 5s 超时；errcode !== 0 抛 WecomApiError。
   */
  async getAccessToken(corpId: string, secret: string): Promise<string> {
    const secretFp = crypto
      .createHash('md5')
      .update(secret)
      .digest('hex')
      .slice(0, 8);
    const cacheKey = `wecom:group:token:${corpId}:${secretFp}`;
    const now = Date.now();

    const memHit = this.tokenCache.get(cacheKey);
    if (memHit && memHit.expireAt > now) {
      return memHit.token;
    }

    if (this.midwayCache?.get) {
      try {
        const cached = await this.midwayCache.get<string>(cacheKey);
        if (typeof cached === 'string' && cached) {
          this.tokenCache.set(cacheKey, {
            token: cached,
            expireAt: now + 60 * 1000,
          });
          return cached;
        }
      } catch (err: any) {
        this.logger?.warn?.(
          `读取集团企微 token 缓存失败，将直连企微 API: ${err?.message || err}`
        );
      }
    }

    const res = await axios.get(`${WECOM_API_BASE}/gettoken`, {
      params: {
        corpid: corpId,
        corpsecret: secret,
      },
      timeout: WECOM_HTTP_TIMEOUT_MS,
    });
    const data = res?.data || {};
    if (data.errcode !== undefined && Number(data.errcode) !== 0) {
      throw new WecomApiError(Number(data.errcode), String(data.errmsg || ''));
    }
    const token =
      typeof data.access_token === 'string' ? data.access_token : '';
    if (!token) {
      throw new WecomApiError(
        Number(data.errcode ?? -1),
        String(data.errmsg || '未返回 access_token')
      );
    }

    const expiresIn =
      Number(data.expires_in) > 0 ? Number(data.expires_in) : 7200;
    const ttlSeconds = Math.max(1, Math.floor(expiresIn * 0.9));
    const ttlMs = ttlSeconds * 1000;

    this.tokenCache.set(cacheKey, {
      token,
      expireAt: Date.now() + ttlMs,
    });

    if (this.midwayCache?.set) {
      try {
        await this.midwayCache.set(cacheKey, token, ttlMs);
      } catch (err: any) {
        this.logger?.warn?.(
          `写入集团企微 token 缓存失败: ${err?.message || err}`
        );
      }
    }

    return token;
  }

  /**
   * 员工端企微小程序登录：wx.qy.login code → userid
   * 严禁将 code 或 session_key 写日志或落库。
   */
  async jscode2session(code: string): Promise<{ userid: string }> {
    const cfg = await this.getConfig();
    const accessToken = await this.getAccessToken(cfg.corpId, cfg.secret);

    const res = await axios.get(
      `${WECOM_API_BASE}/miniprogram/jscode2session`,
      {
        params: {
          access_token: accessToken,
          js_code: code,
          grant_type: 'authorization_code',
        },
        timeout: WECOM_HTTP_TIMEOUT_MS,
      }
    );
    const data = res?.data || {};
    if (data.errcode !== undefined && Number(data.errcode) !== 0) {
      this.logger?.warn?.(
        `集团企微 jscode2session 失败: errcode=${data.errcode}`
      );
      throw new WecomApiError(Number(data.errcode), String(data.errmsg || ''));
    }
    const userid = typeof data.userid === 'string' ? data.userid.trim() : '';
    if (!userid) {
      this.logger?.warn?.('集团企微 jscode2session 未返回 userid');
      throw new WecomApiError(
        Number(data.errcode ?? -1),
        String(data.errmsg || '未返回 userid')
      );
    }
    return { userid };
  }

  /**
   * best-effort 读取成员通讯录手机号（规范化 11 位大陆手机号）；
   * 任何失败/无权限/空值仅记 warn 并返回 null。
   */
  async getMemberMobile(userid: string): Promise<string | null> {
    const uid = typeof userid === 'string' ? userid.trim() : '';
    if (!uid) return null;
    try {
      const cfg = await this.getConfig();
      const accessToken = await this.getAccessToken(cfg.corpId, cfg.secret);
      const res = await axios.get(`${WECOM_API_BASE}/user/get`, {
        params: {
          access_token: accessToken,
          userid: uid,
        },
        timeout: WECOM_HTTP_TIMEOUT_MS,
      });
      const data = res?.data || {};
      if (data.errcode !== undefined && Number(data.errcode) !== 0) {
        this.logger?.warn?.(
          `读取企微成员手机号失败 userid=${uid} errcode=${data.errcode}`
        );
        return null;
      }
      return normalizePhone(data.mobile) || null;
    } catch (err: any) {
      this.logger?.warn?.(
        `读取企微成员手机号异常 userid=${uid}: ${err?.message || err}`
      );
      return null;
    }
  }

  /**
   * 拼装企微 OAuth2 授权页 URL（snsapi_privateinfo）
   * 需校验 corpId / secret / 正整数 agentId，缺任一抛 WecomNotConfiguredError。
   */
  async buildOAuthUrl(redirectUri: string, state: string): Promise<string> {
    const cfg = await this.getConfig();
    if (!cfg.agentId || !Number.isInteger(cfg.agentId) || cfg.agentId <= 0) {
      throw new WecomNotConfiguredError('集团企业微信未配置有效的 agentId');
    }
    return (
      'https://open.weixin.qq.com/connect/oauth2/authorize' +
      `?appid=${encodeURIComponent(cfg.corpId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      '&response_type=code' +
      '&scope=snsapi_privateinfo' +
      `&state=${encodeURIComponent(state)}` +
      `&agentid=${cfg.agentId}` +
      '#wechat_redirect'
    );
  }

  /**
   * OAuth2 code → getuserinfo(userid + user_ticket) → getuserdetail(mobile + name)
   * 严禁将 code / user_ticket 写日志或落库。
   */
  async getOAuthUser(code: string): Promise<GroupWecomOAuthUser> {
    const cfg = await this.getConfig();
    const accessToken = await this.getAccessToken(cfg.corpId, cfg.secret);

    const infoRes = await axios.get(`${WECOM_API_BASE}/auth/getuserinfo`, {
      params: {
        access_token: accessToken,
        code,
      },
      timeout: WECOM_HTTP_TIMEOUT_MS,
    });
    const info = infoRes?.data || {};
    if (info.errcode !== undefined && Number(info.errcode) !== 0) {
      this.logger?.warn?.(
        `集团企微 OAuth getuserinfo 失败: errcode=${info.errcode}`
      );
      throw new WecomApiError(Number(info.errcode), String(info.errmsg || ''));
    }

    const userid =
      typeof info.userid === 'string' && info.userid.trim()
        ? info.userid.trim()
        : typeof info.UserId === 'string'
        ? info.UserId.trim()
        : '';
    if (!userid) {
      this.logger?.warn?.('集团企微 OAuth getuserinfo 未返回 userid');
      throw new WecomApiError(
        -1,
        String(info.errmsg || '未返回 userid'),
        '企业微信授权失败：未返回成员 userid'
      );
    }

    const userTicket =
      typeof info.user_ticket === 'string' ? info.user_ticket.trim() : '';
    if (!userTicket) {
      this.logger?.warn?.(
        `集团企微 OAuth getuserinfo 未返回 user_ticket userid=${userid}`
      );
      throw new WecomOAuthConsentRequiredError();
    }

    const detailRes = await axios.post(
      `${WECOM_API_BASE}/auth/getuserdetail`,
      { user_ticket: userTicket },
      {
        params: { access_token: accessToken },
        timeout: WECOM_HTTP_TIMEOUT_MS,
      }
    );
    const detail = detailRes?.data || {};
    if (detail.errcode !== undefined && Number(detail.errcode) !== 0) {
      this.logger?.warn?.(
        `集团企微 OAuth getuserdetail 失败 userid=${userid} errcode=${detail.errcode}`
      );
      throw new WecomApiError(
        Number(detail.errcode),
        String(detail.errmsg || '')
      );
    }

    const result: GroupWecomOAuthUser = { userid };
    const mobile = normalizePhone(detail.mobile);
    if (mobile) {
      result.mobile = mobile;
    }
    const name = typeof detail.name === 'string' ? detail.name.trim() : '';
    if (name) {
      result.name = name;
    }
    return result;
  }

  /**
   * 统一员工通知推送（template_card / text），绝不抛未捕获异常：
   * - 未配置（缺 corpId/secret/正整数 agentId）→ SKIPPED_WECOM_NOT_CONFIGURED
   * - 缺 wecomUserId → SKIPPED_NO_WECOM_USERID
   * - template_card 遇 90207/90206/40058 自动降级纯文本重发，成功返回 SENT + FALLBACK_TEXT error
   * - 遇 81013 / invaliduser / unlicenseduser → SKIPPED
   * - 其余异常 → FAILED（error 截断 500 字符）
   */
  async sendStaffMessage(
    input: SendStaffWecomMessageInput
  ): Promise<StaffWecomSendResult> {
    const wecomUserId =
      typeof input?.wecomUserId === 'string' ? input.wecomUserId.trim() : '';
    if (!wecomUserId) {
      return { status: 'SKIPPED', error: 'SKIPPED_NO_WECOM_USERID' };
    }

    let cfg: GroupWecomConfig;
    try {
      cfg = await this.getConfig();
    } catch (err) {
      if (err instanceof WecomNotConfiguredError) {
        return { status: 'SKIPPED', error: 'SKIPPED_WECOM_NOT_CONFIGURED' };
      }
      const failed = classifyWecomSendFailure(err);
      this.logger?.warn?.(
        `集团企微读取配置失败 touser=${wecomUserId}: ${failed.error || ''}`
      );
      return failed;
    }

    if (!cfg.agentId || !Number.isInteger(cfg.agentId) || cfg.agentId <= 0) {
      return { status: 'SKIPPED', error: 'SKIPPED_WECOM_NOT_CONFIGURED' };
    }

    try {
      const accessToken = await this.getAccessToken(cfg.corpId, cfg.secret);
      const msgType = input.msgType || 'template_card';

      if (msgType === 'text') {
        const textPayload = buildStaffTextPayload({
          wecomUserId,
          agentId: cfg.agentId,
          title: input.title,
          body: input.body,
          page: input.page,
          brandName: input.brandName,
        });
        return await this.postWecomMessage(accessToken, textPayload);
      }

      const appid = this.resolveStaffMiniAppId(input.appid);
      const cardPayload = buildStaffCardPayload({
        wecomUserId,
        agentId: cfg.agentId,
        title: input.title,
        body: input.body,
        appid,
        page: input.page,
        brandName: input.brandName,
        avatarUrl: input.avatarUrl,
      });

      try {
        return await this.postWecomMessage(accessToken, cardPayload);
      } catch (cardErr) {
        if (!shouldFallbackToText(cardErr)) {
          throw cardErr;
        }
        return await this.sendTextFallback(
          accessToken,
          cfg.agentId,
          wecomUserId,
          appid,
          input,
          cardErr
        );
      }
    } catch (err) {
      const result = classifyWecomSendFailure(err);
      this.logger?.warn?.(
        `集团企微消息发送未成功 touser=${wecomUserId} status=${
          result.status
        }: ${result.error || ''}`
      );
      return result;
    }
  }

  private resolveStaffMiniAppId(inputAppId?: string): string {
    const fromInput = typeof inputAppId === 'string' ? inputAppId.trim() : '';
    if (fromInput) return fromInput;
    const fromConfig =
      typeof this.staffWxConfig?.mini?.appid === 'string'
        ? this.staffWxConfig.mini.appid.trim()
        : '';
    if (fromConfig) return fromConfig;
    const fromEnv = (process.env.WX_STAFF_MINI_APPID || '').trim();
    if (fromEnv) return fromEnv;
    return DEFAULT_STAFF_MINI_APPID;
  }

  private async postWecomMessage(
    accessToken: string,
    payload: Record<string, unknown>
  ): Promise<StaffWecomSendResult> {
    const res = await axios.post(`${WECOM_API_BASE}/message/send`, payload, {
      params: { access_token: accessToken },
      timeout: WECOM_HTTP_TIMEOUT_MS,
    });
    const data = res?.data || {};
    if (data.errcode !== undefined && Number(data.errcode) !== 0) {
      throw new WecomApiError(Number(data.errcode), String(data.errmsg || ''));
    }
    if (typeof data.invaliduser === 'string' && data.invaliduser.trim()) {
      return {
        status: 'SKIPPED',
        error: `invaliduser: ${data.invaliduser.trim()}`.slice(0, 500),
      };
    }
    if (typeof data.unlicenseduser === 'string' && data.unlicenseduser.trim()) {
      return {
        status: 'SKIPPED',
        error: `unlicenseduser: ${data.unlicenseduser.trim()}`.slice(0, 500),
      };
    }
    return { status: 'SENT' };
  }

  private async sendTextFallback(
    accessToken: string,
    agentId: number,
    wecomUserId: string,
    appid: string,
    input: SendStaffWecomMessageInput,
    cardErr: unknown
  ): Promise<StaffWecomSendResult> {
    const errcode = extractWecomErrcode(cardErr);
    const errmsg =
      cardErr instanceof WecomApiError
        ? cardErr.errmsg || cardErr.message
        : cardErr instanceof Error
        ? cardErr.message
        : String(cardErr ?? '');
    this.logger?.warn?.(
      `集团企微 template_card 被拒(errcode=${
        errcode ?? 'unknown'
      })，降级纯文本重发 touser=${wecomUserId}`
    );
    const fallbackError = buildCardFallbackError({
      errcode,
      errmsg,
      appid,
      page: input.page,
    });
    try {
      const textPayload = buildStaffTextPayload({
        wecomUserId,
        agentId,
        title: input.title,
        body: input.body,
        page: input.page,
        brandName: input.brandName,
      });
      const textRes = await this.postWecomMessage(accessToken, textPayload);
      if (textRes.status === 'SENT') {
        return { status: 'SENT', error: fallbackError };
      }
      return textRes;
    } catch (textErr) {
      const result = classifyWecomSendFailure(textErr);
      this.logger?.warn?.(
        `集团企微纯文本降级发送失败 touser=${wecomUserId} status=${
          result.status
        }: ${result.error || ''}`
      );
      return result;
    }
  }
}

import {
  Config,
  Inject,
  InjectClient,
  ILogger,
  Logger,
  Provide,
} from '@midwayjs/core';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import * as crypto from 'crypto';
import { normalizePhone } from '../../base/person_backfill';
import {
  GroupWecomService,
  WecomApiError,
  WecomNotConfiguredError,
  WecomOAuthConsentRequiredError,
} from './wecom_client';
import { StaffLoginService, WecomClaimFailureReason } from './login';

/** OAuth state 有效期（秒）：10 分钟 */
export const QYWX_OAUTH_STATE_TTL_SECONDS = 600;

/** OAuth 回调路径（拼在 mono 对外基址后作为 redirectUri） */
export const QYWX_OAUTH_CALLBACK_PATH = '/app/staff/login/qywx-oauth/callback';

/** state 校验/消费失败原因 */
export type QywxOAuthStateFailure =
  | 'STATE_INVALID'
  | 'STATE_EXPIRED'
  | 'STATE_REPLAYED';

export interface QywxOAuthStateResult {
  ok: boolean;
  nonce: string | null;
  exp: number | null;
  reason: QywxOAuthStateFailure | null;
}

interface StatePayload {
  v: number;
  nonce: string;
  exp: number;
}

/** state 校验失败中文文案 */
export const STATE_FAILURE_MESSAGES: Record<QywxOAuthStateFailure, string> = {
  STATE_EXPIRED: '授权链接已过期，请返回员工端重新发起授权。',
  STATE_REPLAYED: '授权链接已使用，请返回员工端重新发起授权。',
  STATE_INVALID: '授权链接无效，请返回员工端重新发起授权。',
};

/** 企微 OAuth2 错误码 → 可读业务提示（不回显上游原文或敏感参数） */
const WECOM_OAUTH_ERROR_MESSAGES: Record<number, string> = {
  40001: '企业微信授权失败：应用凭据无效（secret 错误或已重置）',
  40013: '企业微信授权失败：企业 CorpID 无效',
  40014: '企业微信授权失败：access_token 无效',
  40029: '授权 code 无效或已使用，请返回员工端重新发起授权',
  42001: '企业微信授权失败：access_token 已过期，请重试',
  48001: '企业微信授权失败：应用无权限调用该接口（权限不足）',
  60011: '企业微信授权失败：成员不在应用可见范围或接口无权限',
  60020: '企业微信授权失败：可信 IP 校验未通过',
};

/** claimWecomIdentity 失败原因 → 中文页面文案 */
export const CLAIM_FAILURE_MESSAGES: Record<WecomClaimFailureReason, string> = {
  NO_MOBILE: '未获取到有效手机号，请联系管理员核对企微手机号后重试。',
  NO_PERSON_MATCH:
    '未找到与您的企微身份或手机号匹配的人员档案，请联系管理员核对人员信息。',
  MULTIPLE_PERSON:
    '匹配到多个人员档案，无法自动绑定，请联系管理员确认真实归属。',
  SHARED_PHONE: '该手机号被多人共用，无法自动绑定，请联系管理员处理。',
  WECOM_BOUND_OTHER: '该企业微信账号已绑定其他人员，请联系管理员处理。',
  STAFF_DISABLED: '对应的员工账号已停用，请联系管理员处理。',
  CONFLICT: '人员绑定信息存在冲突，请联系管理员处理。',
  UPSTREAM_ERROR: '系统繁忙，请稍后重试或返回员工端使用微信或账号密码登录。',
};

const DEFAULT_CLAIM_FAILURE_MESSAGE = '企微身份绑定失败，请联系管理员处理。';

/** HTML 转义（所有动态文案均经此处理，防 XSS） */
export function escapeHtml(input: unknown): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return String(input ?? '').replace(/[&<>"']/g, ch => map[ch] ?? ch);
}

function pageStyle(): string {
  return `
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f5f6f8;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#1f2329}
  .card{width:calc(100% - 48px);max-width:360px;background:#fff;border-radius:16px;padding:32px 24px;text-align:center;box-shadow:0 8px 24px rgba(31,35,41,.08)}
  .icon{width:56px;height:56px;border-radius:50%;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:600;color:#fff}
  .icon.ok{background:#07c160}
  .icon.fail{background:#e34d59}
  h1{font-size:18px;line-height:26px;margin:0 0 8px;font-weight:600}
  p{font-size:14px;line-height:22px;margin:0 0 24px;color:#5c6370;word-break:break-word}
  button{width:100%;height:44px;border:none;border-radius:22px;background:#07c160;color:#fff;font-size:16px;font-weight:500}
  button:active{opacity:.85}
  `;
}

const WX_JSSDK_URL = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js';

const WX_BACK_SCRIPT = `<script src="${WX_JSSDK_URL}"></script>
<script>
function goBack() {
  try {
    if (window.wx && wx.miniProgram && typeof wx.miniProgram.navigateBack === 'function') {
      wx.miniProgram.navigateBack({ delta: 1, fail: function () { history.back(); } });
      return;
    }
  } catch (e) {}
  try { history.back(); } catch (e) {}
}
</script>`;

/** 渲染授权成功页（800ms 后自动 wx.miniProgram.navigateBack，附手动返回按钮） */
export function renderOAuthSuccessPage(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>企微授权成功</title>
<style>${pageStyle()}</style>
</head>
<body>
<main class="card">
  <div class="icon ok">✓</div>
  <h1>授权成功</h1>
  <p>授权成功，正在返回员工端登录…</p>
  <button type="button" onclick="goBack()">返回员工端</button>
</main>
${WX_BACK_SCRIPT}
<script>setTimeout(goBack, 800);</script>
</body>
</html>`;
}

/** 渲染授权失败页（动态消息经 escapeHtml 转义，不自动返回） */
export function renderOAuthFailurePage(message: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>企微授权未完成</title>
<style>${pageStyle()}</style>
</head>
<body>
<main class="card">
  <div class="icon fail">!</div>
  <h1>授权未完成</h1>
  <p>${escapeHtml(message)}</p>
  <button type="button" onclick="goBack()">返回员工端</button>
</main>
${WX_BACK_SCRIPT}
</body>
</html>`;
}

function signStatePayload(secret: string, encodedPayload: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`staff-qywx-oauth-state:v1:${encodedPayload}`)
    .digest('base64url');
}

function describeWecomOAuthError(err: WecomApiError): string {
  const mapped = WECOM_OAUTH_ERROR_MESSAGES[err.errcode];
  if (mapped) return mapped;
  if (err.errcode > 0) {
    return `企业微信授权失败（errcode: ${err.errcode}），请联系管理员`;
  }
  return '企业微信授权失败，请稍后重试或联系管理员';
}

/**
 * 员工端企微 OAuth2 授权页服务（公开 H5，免员工 token，无 bindToken 参数）：
 * - start：生成一次性 HMAC-SHA256 签名 state，302 跳转集团企微 snsapi_privateinfo 授权页；
 * - callback：验 state 一次性消费 → 调 GroupWecomService.getOAuthUser 取 userid + mobile →
 *   直调本进程 StaffLoginService.claimWecomIdentity 写 base_person 与 staff_staff.qywxUserId →
 *   渲染成功页（800ms 自动返回员工端）或中文失败页（带 XSS 转义，不自动返回）。
 *
 * 安全约束：严禁将 code 写日志或落库。
 */
@Provide()
export class StaffQywxOAuthService {
  @Inject()
  groupWecomService: GroupWecomService;

  @Inject()
  staffLoginService: StaffLoginService;

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Config('module.staff.jwt')
  jwtConfig;

  @Logger()
  logger: ILogger;

  /** 缓存不可用时的进程内 nonce 防重放表（nonce -> 过期时间 ms） */
  private memoryNonces = new Map<string, number>();

  private getStateSecret(): string {
    return (
      (process.env.STAFF_OAUTH_STATE_SECRET || '').trim() ||
      this.jwtConfig?.secret ||
      'luolifen-staff-jwt-secret'
    );
  }

  /** 生成一次性签名 state（{ v: 1, nonce, exp }，10 分钟 TTL，HMAC-SHA256 域分隔） */
  createState(nowMs: number = Date.now()): string {
    const payload: StatePayload = {
      v: 1,
      nonce: crypto.randomBytes(16).toString('hex'),
      exp: Math.floor(nowMs / 1000) + QYWX_OAUTH_STATE_TTL_SECONDS,
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url'
    );
    const sig = signStatePayload(this.getStateSecret(), encoded);
    return `${encoded}.${sig}`;
  }

  /** 验签与过期校验（不消费 nonce） */
  verifyState(
    state: string | undefined | null,
    nowMs: number = Date.now()
  ): QywxOAuthStateResult {
    const fail = (reason: QywxOAuthStateFailure): QywxOAuthStateResult => ({
      ok: false,
      nonce: null,
      exp: null,
      reason,
    });
    if (!state || typeof state !== 'string') return fail('STATE_INVALID');
    const parts = state.split('.');
    if (parts.length !== 2) return fail('STATE_INVALID');
    const [encoded, sig] = parts;
    if (!encoded || !sig) return fail('STATE_INVALID');

    const expected = Buffer.from(
      signStatePayload(this.getStateSecret(), encoded),
      'utf8'
    );
    const actual = Buffer.from(sig, 'utf8');
    if (
      expected.length !== actual.length ||
      !crypto.timingSafeEqual(expected, actual)
    ) {
      return fail('STATE_INVALID');
    }

    let payload: StatePayload;
    try {
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    } catch {
      return fail('STATE_INVALID');
    }

    if (
      !payload ||
      payload.v !== 1 ||
      typeof payload.nonce !== 'string' ||
      payload.nonce.length === 0 ||
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp)
    ) {
      return fail('STATE_INVALID');
    }
    if (payload.exp * 1000 <= nowMs) {
      return fail('STATE_EXPIRED');
    }
    return { ok: true, nonce: payload.nonce, exp: payload.exp, reason: null };
  }

  /** 验签 + 过期校验 + 一次性消费 nonce（同一 state 二次回调返回 STATE_REPLAYED） */
  async verifyAndConsumeState(
    state: string | undefined | null,
    nowMs: number = Date.now()
  ): Promise<QywxOAuthStateResult> {
    const verified = this.verifyState(state, nowMs);
    if (!verified.ok) return verified;
    const fresh = await this.consumeNonce(
      verified.nonce as string,
      verified.exp as number,
      nowMs
    );
    if (!fresh) {
      return { ok: false, nonce: null, exp: null, reason: 'STATE_REPLAYED' };
    }
    return verified;
  }

  private async consumeNonce(
    nonce: string,
    expSeconds: number,
    nowMs: number
  ): Promise<boolean> {
    const ttlMs = Math.max(1000, expSeconds * 1000 - nowMs);
    const key = `staff:qywx-oauth:nonce:${nonce}`;

    this.purgeExpiredMemoryNonces(nowMs);
    if (this.memoryNonces.has(nonce)) {
      return false;
    }

    if (this.midwayCache?.get && this.midwayCache?.set) {
      try {
        const existed = await this.midwayCache.get(key);
        if (existed) {
          this.memoryNonces.set(nonce, nowMs + ttlMs);
          return false;
        }
        this.memoryNonces.set(nonce, nowMs + ttlMs);
        await this.midwayCache.set(key, 1, ttlMs);
        return true;
      } catch (err: any) {
        this.logger?.warn?.(
          `OAuth state nonce 缓存不可用，回落进程内 Map: ${err?.message || err}`
        );
      }
    } else {
      this.logger?.warn?.(
        'OAuth state nonce 缓存未注入，回落进程内 Map（仅单实例有效）'
      );
    }

    this.memoryNonces.set(nonce, nowMs + ttlMs);
    return true;
  }

  private purgeExpiredMemoryNonces(nowMs: number): void {
    for (const [k, exp] of this.memoryNonces) {
      if (exp <= nowMs) {
        this.memoryNonces.delete(k);
      }
    }
  }

  /**
   * 解析对外基址：
   * STAFF_OAUTH_PUBLIC_URL → APP_BASE_URL → 请求头 x-forwarded-proto / x-forwarded-host / host，去尾斜杠。
   * 注意：线上经 nginx /api/ 反代时 STAFF_OAUTH_PUBLIC_URL 需包含 /api，
   * 例如 https://yima.classmaster.cn/api，最终 redirectUri 为
   * https://yima.classmaster.cn/api/app/staff/login/qywx-oauth/callback。
   */
  resolvePublicBaseUrl(ctx: any): string {
    const configured = (
      process.env.STAFF_OAUTH_PUBLIC_URL ||
      process.env.APP_BASE_URL ||
      ''
    ).trim();
    if (configured) {
      return configured.replace(/\/+$/, '');
    }

    const headers = (ctx?.headers ?? ctx?.request?.headers ?? {}) as Record<
      string,
      string | string[] | undefined
    >;
    const firstHeader = (name: string): string => {
      const raw =
        headers[name] ??
        (typeof ctx?.get === 'function' ? ctx.get(name) : undefined);
      return (Array.isArray(raw) ? raw[0] : String(raw ?? ''))
        .split(',')[0]
        .trim();
    };
    const protoHeader = firstHeader('x-forwarded-proto').toLowerCase();
    const proto =
      protoHeader === 'https' || protoHeader === 'http'
        ? protoHeader
        : ctx?.protocol === 'https'
        ? 'https'
        : 'http';
    const host =
      firstHeader('x-forwarded-host') ||
      firstHeader('host') ||
      String(ctx?.host ?? '').trim();
    if (!host) {
      throw new Error(
        '无法确定对外基址：请配置 STAFF_OAUTH_PUBLIC_URL 或 APP_BASE_URL'
      );
    }
    return `${proto}://${host}`.replace(/\/+$/, '');
  }

  /**
   * GET /app/staff/login/qywx-oauth/start
   */
  async handleStart(ctx: any): Promise<void> {
    this.setNoStoreHeaders(ctx);
    let oauthUrl: string;
    try {
      const base = this.resolvePublicBaseUrl(ctx);
      const redirectUri = `${base}${QYWX_OAUTH_CALLBACK_PATH}`;
      const state = this.createState();
      oauthUrl = await this.groupWecomService.buildOAuthUrl(redirectUri, state);
    } catch (err: any) {
      if (err instanceof WecomNotConfiguredError) {
        this.logger?.warn?.(`qywx oauth start 未配置: ${err.message}`);
        this.writeHtml(
          ctx,
          503,
          renderOAuthFailurePage(
            '企业微信授权未配置，请联系管理员在全局配置或环境变量中配置企业微信应用凭据。'
          )
        );
        return;
      }
      this.logger?.error?.(
        `qywx oauth start 异常: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      this.writeHtml(
        ctx,
        500,
        renderOAuthFailurePage('授权页暂时无法访问，请稍后重试。')
      );
      return;
    }
    ctx.status = 302;
    ctx.redirect(oauthUrl);
  }

  /**
   * GET /app/staff/login/qywx-oauth/callback?code=...&state=...
   */
  async handleCallback(ctx: any, code?: string, state?: string): Promise<void> {
    this.setNoStoreHeaders(ctx);

    const stateResult = await this.verifyAndConsumeState(state);
    if (!stateResult.ok) {
      this.logger?.warn?.(
        `qywx oauth callback state 校验失败: ${stateResult.reason}`
      );
      this.writeHtml(
        ctx,
        400,
        renderOAuthFailurePage(
          STATE_FAILURE_MESSAGES[stateResult.reason ?? 'STATE_INVALID']
        )
      );
      return;
    }

    const trimmedCode = typeof code === 'string' ? code.trim() : '';
    if (!trimmedCode) {
      this.logger?.warn?.('qywx oauth callback 缺少 code');
      this.writeHtml(
        ctx,
        400,
        renderOAuthFailurePage('缺少授权参数，请返回员工端重新发起授权。')
      );
      return;
    }

    let oauthUser: { userid: string; mobile?: string; name?: string };
    try {
      oauthUser = await this.groupWecomService.getOAuthUser(trimmedCode);
    } catch (err: any) {
      this.logger?.warn?.(
        `qywx oauth 换取企微身份失败: ${
          err instanceof WecomApiError
            ? `errcode=${err.errcode}`
            : err instanceof Error
            ? err.name
            : 'unknown'
        }`
      );
      this.writeHtml(
        ctx,
        200,
        renderOAuthFailurePage(this.describeWecomError(err))
      );
      return;
    }

    const mobile = normalizePhone(oauthUser.mobile);
    if (!mobile) {
      this.logger?.warn?.(
        `qywx oauth 未取得有效手机号 userid=${oauthUser.userid}`
      );
      this.writeHtml(
        ctx,
        200,
        renderOAuthFailurePage(CLAIM_FAILURE_MESSAGES.NO_MOBILE)
      );
      return;
    }

    let claim: any;
    try {
      claim = await this.staffLoginService.claimWecomIdentity(
        oauthUser.userid,
        mobile
      );
    } catch (err: any) {
      this.logger?.warn?.(
        `qywx oauth 认领异常 userid=${oauthUser.userid}: ${err?.message || err}`
      );
      this.writeHtml(
        ctx,
        200,
        renderOAuthFailurePage(CLAIM_FAILURE_MESSAGES.UPSTREAM_ERROR)
      );
      return;
    }

    if (claim?.ok) {
      this.logger?.info?.(
        `qywx oauth 绑定成功 userid=${oauthUser.userid} personId=${
          claim.personId ?? 'none'
        }`
      );
      this.writeHtml(ctx, 200, renderOAuthSuccessPage());
      return;
    }

    const reason = claim?.reason as WecomClaimFailureReason | undefined;
    this.logger?.warn?.(
      `qywx oauth 绑定未完成 userid=${oauthUser.userid} reason=${
        reason ?? 'UNKNOWN'
      }`
    );
    this.writeHtml(
      ctx,
      200,
      renderOAuthFailurePage(
        (reason && CLAIM_FAILURE_MESSAGES[reason]) ||
          DEFAULT_CLAIM_FAILURE_MESSAGE
      )
    );
  }

  private describeWecomError(err: unknown): string {
    if (err instanceof WecomNotConfiguredError) {
      return '企业微信授权未配置，请联系管理员在全局配置或环境变量中配置企业微信应用凭据。';
    }
    if (err instanceof WecomOAuthConsentRequiredError) {
      return '未获得手机号授权：请在授权页勾选同意手机号授权后重试。';
    }
    if (err instanceof WecomApiError) {
      return describeWecomOAuthError(err);
    }
    return '企业微信授权失败，请稍后重试或联系管理员。';
  }

  private setNoStoreHeaders(ctx: any): void {
    if (typeof ctx?.set === 'function') {
      ctx.set('Cache-Control', 'no-store');
      ctx.set('Referrer-Policy', 'no-referrer');
    }
  }

  private writeHtml(ctx: any, status: number, html: string): void {
    ctx.status = status;
    ctx.type = 'text/html; charset=utf-8';
    ctx.body = html;
  }
}

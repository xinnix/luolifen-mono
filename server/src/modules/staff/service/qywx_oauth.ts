import { Config, Inject, ILogger, Logger, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { StaffQywxService } from './qywx';
import { StaffLoginService } from './login';
import { normalizePhone } from '../../base/person_backfill';

/** 一次性 OAuth state 用途标记（与 bindToken/员工登录 token 域隔离） */
export const QYWX_OAUTH_STATE_PURPOSE = 'staff-qywx-oauth-state';
/** OAuth state 有效期（10 分钟，与 bindToken 同口径） */
export const QYWX_OAUTH_STATE_TTL_SECONDS = 10 * 60;
/** OAuth 回调路径（拼在 mono 对外基址后作为 redirectUri） */
export const QYWX_OAUTH_CALLBACK_PATH = '/app/staff/login/qywx-oauth/callback';

/** 授权页失败原因（对应页面中文提示，不透出内部细节） */
export type QywxOAuthFailureReason =
  | 'BIND_TOKEN_INVALID'
  | 'CONFIG_MISSING'
  | 'STATE_INVALID'
  | 'STATE_EXPIRED'
  | 'STATE_REPLAYED'
  | 'CODE_MISSING'
  | 'USER_MISMATCH'
  | 'UPSTREAM_UNAVAILABLE'
  | 'NO_MOBILE'
  | 'NO_PERSON_MATCH'
  | 'MULTIPLE_PERSON'
  | 'SHARED_PHONE'
  | 'WECOM_BOUND_OTHER'
  | 'STAFF_DISABLED'
  | 'UPSTREAM_ERROR';

/** 各失败原因对应的中文提示（渲染到结果页；不泄露内部错误细节） */
export const QYWX_OAUTH_FAILURE_MESSAGES: Record<
  QywxOAuthFailureReason,
  string
> = {
  BIND_TOKEN_INVALID:
    '授权链接无效或已过期，请返回员工端重新发起企业微信授权。',
  CONFIG_MISSING: '服务配置异常，请联系管理员处理。',
  STATE_INVALID: '授权链接无效，请返回员工端重新发起企业微信授权。',
  STATE_EXPIRED: '授权已过期，请返回员工端重新发起企业微信授权。',
  STATE_REPLAYED: '授权链接已使用，请返回员工端重新发起企业微信授权。',
  CODE_MISSING: '缺少企业微信授权码，请返回员工端重新发起企业微信授权。',
  USER_MISMATCH: '企业微信身份校验不一致，请返回员工端重新发起企业微信授权。',
  UPSTREAM_UNAVAILABLE:
    '企业微信授权服务暂不可用，请稍后重试或返回员工端使用微信或账号密码登录。',
  NO_MOBILE:
    '未获取到企业微信绑定的手机号，无法自动认领员工账号，请返回员工端使用微信或账号密码登录。',
  NO_PERSON_MATCH:
    '未找到与您手机号匹配的员工档案，请返回员工端使用微信或账号密码登录。',
  MULTIPLE_PERSON:
    '该手机号对应多个员工档案，暂时无法自动认领，请返回员工端使用微信或账号密码登录。',
  SHARED_PHONE:
    '该手机号为公司公用号码，无法自动认领，请返回员工端使用微信或账号密码登录。',
  WECOM_BOUND_OTHER: '该企业微信已绑定其他员工账号，请联系管理员处理。',
  STAFF_DISABLED: '该账号已被禁用，请联系管理员。',
  UPSTREAM_ERROR: '系统繁忙，请稍后重试或返回员工端使用微信或账号密码登录。',
};

/** 授权页服务返回：302 跳转或 HTML 页面（controller 直接落到 ctx） */
export interface QywxOAuthPageResult {
  status: number;
  location?: string;
  html?: string;
}

/** HTML 转义（页面所有动态内容均经此处理，防 XSS） */
export function escapeHtml(input: any): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 微信 JSSDK（wx.miniProgram.navigateBack 返回员工端） */
const WX_JSSDK_URL = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js';

/** 渲染结果页（成功自动返回 / 失败展示原因与手动返回按钮） */
function renderPage(opts: {
  title: string;
  ok: boolean;
  message: string;
  autoBack?: boolean;
}): string {
  const title = escapeHtml(opts.title);
  const message = escapeHtml(opts.message);
  const icon = opts.ok ? '✓' : '!';
  const btnStyle = opts.ok ? 'display:none;' : '';
  // 自动返回仅成功页启用；失败页只提供按钮，不自动返回
  const autoScript = opts.autoBack
    ? `
    function tryAutoBack() {
      try {
        if (window.wx && window.wx.miniProgram && typeof window.wx.miniProgram.navigateBack === 'function') {
          window.wx.miniProgram.navigateBack({ delta: 1, fail: showBtn });
          return;
        }
      } catch (e) {}
      showBtn();
    }
    if (document.readyState === 'complete') {
      setTimeout(tryAutoBack, 200);
    } else {
      window.addEventListener('load', function () { setTimeout(tryAutoBack, 200); });
    }
    // 兜底：延时后仍未返回则展示按钮，由用户手动返回
    setTimeout(showBtn, 1800);`
    : '';
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>${title}</title>
<style>
  html, body { margin: 0; padding: 0; height: 100%; background: #f5f6f8; }
  body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Arial, sans-serif; color: #1f2329; display: flex; align-items: center; justify-content: center; }
  .card { width: 82%; max-width: 420px; background: #fff; border-radius: 16px; padding: 32px 24px; box-sizing: border-box; text-align: center; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.06); }
  .icon { width: 56px; height: 56px; line-height: 56px; margin: 0 auto 16px; border-radius: 50%; font-size: 30px; font-weight: 700; color: #fff; background: ${
    opts.ok ? '#07c160' : '#fa5151'
  }; }
  h1 { font-size: 20px; margin: 0 0 12px; font-weight: 600; }
  p { font-size: 15px; line-height: 1.6; color: #646a73; margin: 0 0 24px; word-break: break-word; }
  .btn { display: inline-block; min-width: 160px; padding: 12px 24px; border: none; border-radius: 8px; background: #07c160; color: #fff; font-size: 16px; font-weight: 500; ${btnStyle} }
  .btn:active { opacity: 0.8; }
</style>
</head>
<body>
<div class="card">
  <div class="icon">${icon}</div>
  <h1>${title}</h1>
  <p>${message}</p>
  <button id="backBtn" type="button" class="btn" onclick="goBack()">返回员工端</button>
</div>
<script src="${WX_JSSDK_URL}"></script>
<script>
(function () {
  var btn = document.getElementById('backBtn');
  function showBtn() { if (btn) { btn.style.display = 'inline-block'; } }
  window.showBtn = showBtn;
  window.goBack = function () {
    try {
      if (window.wx && window.wx.miniProgram && typeof window.wx.miniProgram.navigateBack === 'function') {
        window.wx.miniProgram.navigateBack({ delta: 1 });
        return;
      }
    } catch (e) {}
    try { window.history.back(); } catch (e) {}
  };${autoScript}
})();
</script>
</body>
</html>`;
}

/**
 * 员工端企微 OAuth2 授权页服务（公开 H5，免员工 token）
 *
 * start: bindToken 验签 → 生成一次性签名 state → 调 meiliclub 取授权地址 → 302
 * callback: state 验签/过期/用途/一次性 nonce → 调 meiliclub 用 code 换身份 →
 *   校验返回 userid 与 state.userid 一致 → claimWecomIdentity 无感认领并写绑定 →
 *   渲染结果页（成功自动返回员工端，失败展示中文原因 + 返回按钮）
 *
 * 安全：state 含 userid + nonce + exp 且一次性；页面动态文案统一 escapeHtml；
 * 错误只渲染固定中文文案，内部细节仅记服务端日志；不把任何 token 放进前端。
 */
@Provide()
export class StaffQywxOAuthService extends BaseService {
  @Inject()
  staffQywxService: StaffQywxService;

  @Inject()
  staffLoginService: StaffLoginService;

  @Config('module.staff.jwt')
  jwtConfig;

  @Logger()
  logger: ILogger;

  /** 已消费的 state nonce（nonce -> 过期时间毫秒），防重放 */
  private usedNonces = new Map<string, number>();

  /** 与 bindToken / 员工登录 token 共用 module.staff.jwt.secret */
  private getJwtSecret(): string {
    return this.jwtConfig?.secret || 'luolifen-staff-jwt-secret';
  }

  /** 签发一次性 OAuth state（含 userid + nonce + exp，purpose 域隔离） */
  createState(userid: string): string {
    const payload = {
      purpose: QYWX_OAUTH_STATE_PURPOSE,
      userid: String(userid || '').trim(),
      nonce: crypto.randomBytes(16).toString('hex'),
    };
    return jwt.sign(payload, this.getJwtSecret(), {
      expiresIn: QYWX_OAUTH_STATE_TTL_SECONDS,
    });
  }

  /**
   * 校验并消费 state：验签 + 过期 + 用途 + userid/nonce 非空 + 一次性 nonce
   * 校验通过即标记 nonce 已用（失败后重放也拒绝）
   */
  consumeState(state?: string):
    | { ok: true; userid: string }
    | {
        ok: false;
        reason: 'STATE_INVALID' | 'STATE_EXPIRED' | 'STATE_REPLAYED';
      } {
    if (!state || typeof state !== 'string') {
      return { ok: false, reason: 'STATE_INVALID' };
    }
    let info: any;
    try {
      info = jwt.verify(state, this.getJwtSecret());
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        return { ok: false, reason: 'STATE_EXPIRED' };
      }
      return { ok: false, reason: 'STATE_INVALID' };
    }
    if (
      !info ||
      info.purpose !== QYWX_OAUTH_STATE_PURPOSE ||
      typeof info.userid !== 'string' ||
      !info.userid.trim() ||
      typeof info.nonce !== 'string' ||
      !info.nonce.trim()
    ) {
      return { ok: false, reason: 'STATE_INVALID' };
    }
    this.purgeExpiredNonces();
    const nonce = info.nonce.trim();
    if (this.usedNonces.has(nonce)) {
      return { ok: false, reason: 'STATE_REPLAYED' };
    }
    const expMs =
      Number(info.exp) > 0
        ? Number(info.exp) * 1000
        : Date.now() + QYWX_OAUTH_STATE_TTL_SECONDS * 1000;
    this.usedNonces.set(nonce, expMs);
    return { ok: true, userid: info.userid.trim() };
  }

  /** 清理已过期的 nonce（过期 state 本就通不过验签，这里防 Map 无限增长） */
  private purgeExpiredNonces() {
    const now = Date.now();
    for (const [nonce, exp] of this.usedNonces) {
      if (exp <= now) {
        this.usedNonces.delete(nonce);
      }
    }
  }

  /** 失败页（不自动返回） */
  private failurePage(
    reason: QywxOAuthFailureReason,
    status = 200
  ): QywxOAuthPageResult {
    return {
      status,
      html: renderPage({
        title: '授权未完成',
        ok: false,
        message: QYWX_OAUTH_FAILURE_MESSAGES[reason],
        autoBack: false,
      }),
    };
  }

  /**
   * 授权起点：GET /app/staff/login/qywx-oauth/start?bindToken=...
   * bindToken 无效/过期返回 400 可读错误页；成功 302 到企微授权地址
   */
  async start(bindToken?: string): Promise<QywxOAuthPageResult> {
    let payload: { userid: string } | null = null;
    try {
      payload = this.staffQywxService.verifyBindToken(bindToken);
    } catch (err: any) {
      this.logger?.warn?.(
        `企微 OAuth 授权页校验 bindToken 异常: ${err?.message || err}`
      );
    }
    if (!payload?.userid) {
      return this.failurePage('BIND_TOKEN_INVALID', 400);
    }
    let baseUrl = '';
    try {
      baseUrl = this.staffQywxService.getWecomOAuthBaseUrl() || '';
    } catch (err: any) {
      this.logger?.warn?.(
        `企微 OAuth 授权页读取对外基址异常: ${err?.message || err}`
      );
    }
    if (!baseUrl) {
      this.logger?.error?.(
        '企微 OAuth 授权页未配置对外基址（APP_BASE_URL / SERVER_URL）'
      );
      return this.failurePage('CONFIG_MISSING', 500);
    }
    const state = this.createState(payload.userid);
    const redirectUri = `${baseUrl}${QYWX_OAUTH_CALLBACK_PATH}`;
    try {
      const { url } = await this.staffQywxService.wecomOAuthUrl({
        redirectUri,
        state,
      });
      return { status: 302, location: url };
    } catch (err: any) {
      this.logger?.warn?.(
        `企微 OAuth 授权页取授权地址失败: ${err?.message || err}`
      );
      return this.failurePage('UPSTREAM_UNAVAILABLE', 502);
    }
  }

  /**
   * 授权回调：GET /app/staff/login/qywx-oauth/callback?code=&state=
   * 任何失败均渲染 200 结果页（中文原因 + 返回员工端按钮，不自动返回）
   */
  async callback(code?: string, state?: string): Promise<QywxOAuthPageResult> {
    const verified: any = this.consumeState(state);
    if (!verified.ok) {
      return this.failurePage(verified.reason);
    }
    const authCode = typeof code === 'string' ? code.trim() : '';
    if (!authCode) {
      return this.failurePage('CODE_MISSING');
    }
    let user: { userId: string; mobile: string | null; name: string | null };
    try {
      user = await this.staffQywxService.wecomOAuthUser({ code: authCode });
    } catch (err: any) {
      this.logger?.warn?.(
        `企微 OAuth 授权页 code 换身份失败: ${err?.message || err}`
      );
      return this.failurePage('UPSTREAM_UNAVAILABLE');
    }
    if (!user || user.userId !== verified.userid) {
      this.logger?.warn?.(
        `企微 OAuth 授权页身份不一致: state=${verified.userid} 回调返回=${
          user?.userId || '-'
        }`
      );
      return this.failurePage('USER_MISMATCH');
    }
    let claim: any;
    try {
      const mobile = normalizePhone(user.mobile);
      claim = await this.staffLoginService.claimWecomIdentity(
        user.userId,
        mobile
      );
    } catch (err: any) {
      this.logger?.warn?.(
        `企微 OAuth 授权页无感认领异常: ${err?.message || err}`
      );
      return this.failurePage('UPSTREAM_ERROR');
    }
    if (claim?.ok) {
      return {
        status: 200,
        html: renderPage({
          title: '授权成功',
          ok: true,
          message: '授权成功，正在返回员工端登录…',
          autoBack: true,
        }),
      };
    }
    const reason: QywxOAuthFailureReason = Object.prototype.hasOwnProperty.call(
      QYWX_OAUTH_FAILURE_MESSAGES,
      claim?.reason
    )
      ? claim.reason
      : 'UPSTREAM_ERROR';
    this.logger?.warn?.(`企微 OAuth 授权页认领未成功: ${claim?.reason}`);
    return this.failurePage(reason);
  }
}

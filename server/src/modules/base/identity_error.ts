/**
 * 统一身份登录态业务码与放行白名单（P1）
 *
 * 约定：强制改密 / 待选身份拦截走 HTTP 200 + 业务码（body.code 为字符串，
 * 与员工端 QYWX_NOT_BOUND 约定一致），前端 request 拦截器据此跳对应页面。
 */
export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED';
export const IDENTITY_SELECT_REQUIRED = 'IDENTITY_SELECT_REQUIRED';

/** 强制改密状态下仍放行的后台接口（其余一律返回 PASSWORD_CHANGE_REQUIRED） */
export const PASSWORD_CHANGE_ALLOWED_URLS = [
  '/admin/base/comm/changePassword',
  '/admin/base/comm/person',
  '/admin/base/comm/permmenu',
  '/admin/base/comm/logout',
  '/admin/base/identity/list',
  '/admin/base/identity/select',
];

/** 多身份待选状态下仍放行的后台接口（其余一律返回 IDENTITY_SELECT_REQUIRED） */
export const IDENTITY_SELECT_ALLOWED_URLS = [
  '/admin/base/identity/list',
  '/admin/base/identity/select',
  '/admin/base/comm/person',
  '/admin/base/comm/permmenu',
  '/admin/base/comm/changePassword',
  '/admin/base/comm/logout',
];

/** 规范化路径：去掉查询串与尾部斜杠 */
export function normalizeAdminUrl(url: string): string {
  return String(url || '')
    .split('?')[0]
    .replace(/\/+$/, '');
}

/** 强改密状态下是否放行 */
export function isPasswordChangeAllowed(url: string): boolean {
  return PASSWORD_CHANGE_ALLOWED_URLS.includes(normalizeAdminUrl(url));
}

/** 待选身份状态下是否放行 */
export function isIdentitySelectAllowed(url: string): boolean {
  return IDENTITY_SELECT_ALLOWED_URLS.includes(normalizeAdminUrl(url));
}

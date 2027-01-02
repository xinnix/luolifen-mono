import { normalizePhone } from './person_backfill';

/** 新密码长度下限 */
export const PASSWORD_MIN_LENGTH = 8;
/** 新密码长度上限（后台登录表单 maxlength=20） */
export const PASSWORD_MAX_LENGTH = 20;

/**
 * 校验新密码强度（后台改密与员工端改密共用规则）：
 * - 长度 8-20 位；
 * - 同时包含字母与数字；
 * - 不能与原密码相同；
 * - 不能使用手机号后 6 位（统一账号初始密码口径）；
 * 返回 null 表示通过，否则返回中文错误提示。
 */
export function validateNewPassword(
  newPassword: any,
  opts: { oldPassword?: string; phone?: string | null } = {}
): string | null {
  const pwd = typeof newPassword === 'string' ? newPassword : '';
  if (!pwd) {
    return '新密码不能为空';
  }
  if (pwd.length < PASSWORD_MIN_LENGTH || pwd.length > PASSWORD_MAX_LENGTH) {
    return `新密码长度须为 ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} 位`;
  }
  if (!/[A-Za-z]/.test(pwd) || !/[0-9]/.test(pwd)) {
    return '新密码须同时包含字母和数字';
  }
  if (/\s/.test(pwd)) {
    return '新密码不能包含空白字符';
  }
  if (opts.oldPassword && pwd === opts.oldPassword) {
    return '新密码不能与原密码相同';
  }
  const phone = normalizePhone(opts.phone);
  if (phone && pwd === phone.slice(-6)) {
    return '新密码不能使用手机号后 6 位';
  }
  return null;
}

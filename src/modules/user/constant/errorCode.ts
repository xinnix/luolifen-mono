/**
 * 业务错误码
 * 约定：HTTP 恒返 200，code 由 CoolCommException(message, statusCode) 第二参给出；
 * 前端 request 层仅 code === 1000 时 resolve，其余 reject({ message, code })。
 * 1000 成功 / 1001 框架通用失败（未显式传码的默认值），业务码自 1002 起。
 */
export const PHONE_AUTH_REQUIRED = 1002; // 未授权手机号就领取积分/销售奖励/记录业绩
export const PHONE_ALREADY_BOUND = 1003; // 手机号已被其他账号占用（绑定拦截/领分守卫）
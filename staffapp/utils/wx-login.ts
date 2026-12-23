/**
 * 登录页微信 / 企业微信登录的纯逻辑工具（便于单测）
 */

/**
 * 从错误对象中提取可读提示：兼容服务端/请求层 { message } 与微信回调 { msg } 两种字段
 */
export function getLoginErrorMessage(err: any, fallback: string): string {
	const msg = err?.message || err?.msg;
	return typeof msg === "string" && msg.trim() ? msg : fallback;
}

/**
 * 企业微信登录入口文案：企微客户端内展示「企业微信登录」，普通微信内展示「微信登录」
 */
export function getWxEntryLabel(inWorkEnv: boolean): string {
	return inWorkEnv ? "企业微信登录" : "微信登录";
}

/**
 * 企业微信登录失败提示：未绑定返回专属引导文案，其余错误取 err 字段并兜底
 */
export function getQywxLoginErrorMessage(err: any): string {
	if (err?.code === "QYWX_NOT_BOUND") {
		return getLoginErrorMessage(
			err,
			"企业微信账号未绑定员工账号，请使用微信或账号密码登录"
		);
	}
	return getLoginErrorMessage(err, "企业微信登录失败，请重试");
}

/** 退出登录二次确认弹窗文案（与页面菜单项共用口径） */
export const LOGOUT_CONFIRM_TITLE = "退出登录";
export const LOGOUT_CONFIRM_CONTENT = "确定要退出当前账号吗？";

/** 退出登录二次确认：仅点击确认返回 true，取消或弹窗失败返回 false */
export function confirmLogout(): Promise<boolean> {
	return new Promise((resolve) => {
		uni.showModal({
			title: LOGOUT_CONFIRM_TITLE,
			content: LOGOUT_CONFIRM_CONTENT,
			success: (res) => resolve(!!res.confirm),
			fail: () => resolve(false),
		});
	});
}

/**
 * 退出登录执行器：二次确认后执行真正的登出回调（清 userInfo/token/refreshToken/商城会话并 reLaunch 登录页）。
 * 仅点击确认时调用 logout 并返回 true；取消或弹窗失败不调用 logout 并返回 false。
 */
export async function performLogout(logout: () => void): Promise<boolean> {
	if (!(await confirmLogout())) return false;
	logout();
	return true;
}

/**
 * 是否展示真实登出入口（工具页等）：体验模式绝不暴露真实登出，MOCK 演示层也不展示。
 */
export function shouldShowLogoutEntry(params: {
	mock: boolean;
	experienceActive: boolean;
}): boolean {
	return !params.mock && !params.experienceActive;
}

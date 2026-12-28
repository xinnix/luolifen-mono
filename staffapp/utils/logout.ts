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

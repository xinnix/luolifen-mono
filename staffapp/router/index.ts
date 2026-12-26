import { router, useStore } from "/@/cool";
import { isExperienceActive } from "/@/mock/experience/state";
import { useAiChatStore } from "/@/stores/ai-chat";

const ignoreToken = [
	"/pages/index/home",
	"/pages/index/website",
	"/pages/index/admin",
	"/pages/index/my",
	"/pages/user/login",
	"/pages/user/captcha",
	"/pages/user/doc",
	"/pages/experience/index",
];

router.beforeEach((to, next) => {
	// 路由跳转兜底自动收起小芬弹层（保留对话状态，防止返回时遮挡）
	try {
		const aiChat = useAiChatStore();
		if (aiChat.visible) {
			aiChat.close();
		}
	} catch {
		// Pinia 未挂载时忽略
	}

	// 体验模式：不依赖真实 token，所有页面直接放行（含角色选择页）
	if (isExperienceActive()) {
		next();
		return;
	}

	const { user } = useStore();

	if (ignoreToken.includes(to.path) || to.path.startsWith("/pages/demo")) {
		next();
	} else {
		if (user.token) {
			next();
		} else {
			router.login();
		}
	}
});

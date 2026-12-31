import { computed, ref } from "vue";
import { useCool, useStore, useWx } from "/@/cool";
import { isExperienceActive } from "/@/mock/experience/state";
import {
	QYWX_BIND_GUIDE_MODAL_CONFIRM,
	QYWX_BIND_GUIDE_MODAL_CONTENT,
	QYWX_BIND_SUCCESS_TOAST,
	resolveQywxBindEntryAction,
	shouldShowQywxBindHint,
} from "/@/utils/qywx-bind-status";
import {
	QYWX_NOT_BOUND_GUIDE,
	QYWX_OAUTH_GUIDE,
	QYWX_WX_NOT_BOUND_GUIDE,
} from "/@/utils/wx-login";
import {
	buildQywxOauthPageUrl,
	clearQywxOauthMarkers,
	consumeQywxOauthReturn,
	createQywxOauthFlow,
	markQywxOauthPending,
	type QywxLegacyFallbackMeta,
} from "/@/utils/qywx-oauth";

// 本次启动内暂时收起（仅内存态，冷启动后恢复提示直到绑定完成）
const dismissedInSession = ref(false);

export function useQywxBindHint() {
	const { service, storage } = useCool();
	const { user } = useStore();
	const wx = useWx();

	// 企微登录/绑定流程进行中（防重复点击）
	const binding = ref(false);

	const visible = computed(() =>
		shouldShowQywxBindHint({
			qywxUserId: user.info?.qywxUserId,
			experienceActive: isExperienceActive(),
			dismissed: dismissedInSession.value,
		})
	);

	/** 本次启动内暂时收起提示条 */
	function dismiss() {
		dismissedInSession.value = true;
	}

	/** 纯引导弹窗（普通微信内引导去企业微信打开） */
	function showGuideModal(content: string) {
		uni.showModal({
			content,
			showCancel: false,
			confirmText: QYWX_BIND_GUIDE_MODAL_CONFIRM,
		});
	}

	// 复用登录页同一套企微登录 / QYWX_NOT_BOUND / OAuth 授权状态机：
	// - 命中员工行：服务端写回 qywxUserId 并返回 token，刷新 user.get() 后提示消失
	// - 未绑定且开启 OAuth：跳现有授权页 web-view；返回后 onPageShow 自动重试一次
	// - 未绑定且未开启 OAuth：展示登录页已有引导文案（QYWX_NOT_BOUND_GUIDE），不自动调 wxLogin
	const flow = createQywxOauthFlow({
		inWorkEnv: () => wx.isWorkEnv(),
		getCode: () => wx.qyLoginCode(),
		getWxCode: () => wx.wxLoginCode(),
		loginQywx: (code: string, wxCode?: string) =>
			service.staff.login.qywx({ code, wxCode }),
		onSuccess: async (result: any) => {
			user.setToken(result);
			await user.get();
			uni.showToast({ title: QYWX_BIND_SUCCESS_TOAST, icon: "none" });
		},
		onError: (message: string) => {
			uni.showToast({ title: message, icon: "none" });
		},
		onLegacyFallback: (_token: string, meta?: QywxLegacyFallbackMeta) => {
			// 成员未绑定个人微信时不得引导微信登录，改为弹窗引导使用账号登录
			showGuideModal(
				meta?.wxNotBound ? QYWX_WX_NOT_BOUND_GUIDE : QYWX_NOT_BOUND_GUIDE
			);
		},
		onOauthRedirect: () => {
			markQywxOauthPending(storage);
			uni.navigateTo({ url: buildQywxOauthPageUrl() });
		},
	});

	async function runFlow(options: { fromOauthReturn?: boolean } = {}) {
		if (binding.value) return;
		binding.value = true;
		try {
			await flow.login(options);
		} finally {
			binding.value = false;
			const state = flow.snapshot();
			// 授权页返回仍未匹配员工档案：沿用登录页停留态引导文案
			if (state.promptVisible) {
				showGuideModal(QYWX_OAUTH_GUIDE);
			}
			// 已跳转授权页时保留等待标记；其余路径清掉可能晚于 onShow 写入的返回标记
			if (!state.redirecting) {
				clearQywxOauthMarkers(storage);
			}
		}
	}

	/** 点击「去绑定」 */
	async function onBind() {
		if (isExperienceActive()) return;
		if (
			resolveQywxBindEntryAction({ inWorkEnv: wx.isWorkEnv() }) ===
			"guide-modal"
		) {
			showGuideModal(QYWX_BIND_GUIDE_MODAL_CONTENT);
			return;
		}
		await runFlow();
	}

	/** 页面 onShow 调用：从企业微信授权页返回后自动重试一次企微登录 */
	function onPageShow(): Promise<void> {
		if (isExperienceActive()) return Promise.resolve();
		const returned = consumeQywxOauthReturn(storage);
		if (!returned || !wx.isWorkEnv()) return Promise.resolve();
		return runFlow({ fromOauthReturn: true });
	}

	return { visible, binding, dismiss, onBind, onPageShow };
}

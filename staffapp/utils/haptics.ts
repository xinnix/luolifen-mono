/**
 * 按住说话起录瞬间的触觉反馈：
 * - 微信小程序：优先 uni.vibrateShort({ type: "medium" })，缺失时回落 wx.vibrateShort；
 * - H5：navigator.vibrate 兜底，不支持或被策略拦截时静默忽略。
 * 调用方仅在真正起录成功时调用一次（一次按住只振一次，不连续振动）。
 */
export function triggerVoiceHaptic(): void {
	// #ifdef H5
	try {
		const nav = typeof navigator !== "undefined" ? navigator : undefined;
		if (nav && typeof nav.vibrate === "function") {
			nav.vibrate(30);
			return;
		}
	} catch {
		// 浏览器不支持或拒绝振动：静默忽略
	}
	// #endif
	// #ifdef MP-WEIXIN
	try {
		const uniApi = typeof uni !== "undefined" ? (uni as any) : undefined;
		if (uniApi && typeof uniApi.vibrateShort === "function") {
			uniApi.vibrateShort({ type: "medium" });
			return;
		}
		const wxApi = (globalThis as any).wx;
		if (wxApi && typeof wxApi.vibrateShort === "function") {
			wxApi.vibrateShort({ type: "medium" });
		}
	} catch {
		// 系统振动不可用/被拒绝：静默忽略
	}
	// #endif
}

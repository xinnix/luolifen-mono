import { defineStore } from "pinia";
import { computed, ref } from "vue";

/**
 * 全局浏览模式状态：用户模式 / 美容师模式
 * - 模式完全由用户身份决定：美容师直接进入美容师模式，其余身份进入用户模式，
 *   不提供手动切换入口；
 * - 同步由首页/扫码页拿到最新 user.info 后调 syncIdentity 强制对齐，
 *   身份变化（后台禁用/切换账号）时模式随之回落；
 * - 本 store 不依赖 user/brand store，避免循环依赖（brand 单向依赖本 store）。
 */
const useModeStore = defineStore("mode", function () {
	// 当前模式：user 用户模式（购买积分 + 普通礼品）/ expert 美容师模式（销售积分 + 美容师礼品）
	const mode = ref<"user" | "expert">("user");

	// 是否美容师模式（各页面按此切换积分字段/礼品类型/流水池）
	const isExpertMode = computed(() => mode.value === "expert");

	/**
	 * 设置模式（统一入口）
	 */
	function setMode(next: "user" | "expert") {
		mode.value = next;
	}

	/**
	 * 身份对齐：模式完全跟随身份——美容师强制美容师模式，其余身份强制用户模式。
	 * 首页/扫码页拿到最新 user.info 后调用，保证身份变化（后台禁用/切换账号）时
	 * 界面立即切回该身份对应的模式
	 * @param identity 当前用户身份（user.info.identity）
	 */
	function syncIdentity(identity?: string) {
		setMode(identity === "expert" ? "expert" : "user");
		return mode.value;
	}

	/**
	 * 重置为用户模式（登出/账号切换时调用）
	 */
	function reset() {
		setMode("user");
	}

	return { mode, isExpertMode, setMode, syncIdentity, reset };
});

export { useModeStore };

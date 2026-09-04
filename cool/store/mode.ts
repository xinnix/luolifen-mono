import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { storage } from "../utils";

// 本地缓存键（跨启动记忆浏览模式）
const STORAGE_KEY = "appMode";
// 本地缓存（与 user store 同款初始化方式）
const data = storage.info();

/**
 * 全局浏览模式状态：用户模式 / 美容师模式
 * - mode 持久化到本地缓存，跨启动记忆上次的模式；
 * - 恢复的有效性由首页拿到最新 user.info 后调 syncIdentity 校验，
 *   非美容师身份一律回落用户模式；
 * - 本 store 不依赖 user/brand store，避免循环依赖（brand 单向依赖本 store）。
 */
const useModeStore = defineStore("mode", function () {
	// 当前模式：user 用户模式（购买积分 + 普通礼品）/ expert 美容师模式（销售积分 + 美容师礼品）
	const mode = ref<"user" | "expert">(
		data[STORAGE_KEY] === "expert" ? "expert" : "user"
	);

	// 是否美容师模式（各页面按此切换积分字段/礼品类型/流水池）
	const isExpertMode = computed(() => mode.value === "expert");

	/**
	 * 设置模式（切换入口统一走这里），同步持久化
	 */
	function setMode(next: "user" | "expert") {
		mode.value = next;
		storage.set(STORAGE_KEY, next);
	}

	/**
	 * 切换模式（美容师模式 ↔ 用户模式）
	 */
	function toggle() {
		setMode(mode.value === "expert" ? "user" : "expert");
	}

	/**
	 * 身份校验：持久化的美容师模式仅对美容师身份有效，
	 * 非美容师（身份被后台禁用/切换账号）时回落用户模式
	 * @param identity 当前用户身份（user.info.identity）
	 */
	function syncIdentity(identity?: string) {
		if (mode.value === "expert" && identity !== "expert") {
			setMode("user");
		}
		return mode.value;
	}

	/**
	 * 重置为用户模式（登出/账号切换时调用）
	 */
	function reset() {
		setMode("user");
	}

	return { mode, isExpertMode, setMode, toggle, syncIdentity, reset };
});

export { useModeStore };

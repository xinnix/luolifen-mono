import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { useModeStore } from "./mode";

/**
 * 全局品牌选择状态
 * 用户在小程序首页切换品牌后，积分明细、订单中心等页面跟随该品牌
 * 品牌选择短暂存在于会话中，不持久化到本地缓存（每次进入首页重新选定）
 */
const useBrandStore = defineStore("brand", function () {
	const mode = useModeStore();

	// 当前选中的品牌 ID
	const currentBrandId = ref<number | undefined>(undefined);

	// 当前选中的品牌在生效品牌列表中的索引（用于首页卡片切换）
	const currentBrandIndex = ref(0);

	// 用户的全部品牌账户列表（缓存，避免各页面重复请求）
	const brandAccounts = ref<any[]>([]);

	// 当前选中的品牌名称（计算属性）
	const currentBrandName = ref("");

	// 当前选中的品牌 Logo
	const currentBrandLogo = ref("");

	// 有美容师账户（存在销售积分）的品牌子集，
	// 依赖后端 getAccountListByUserId 返回的 hasExpertAccount 字段
	const expertBrandAccounts = computed(() =>
		brandAccounts.value.filter((a) => a.hasExpertAccount)
	);

	// 当前模式生效的品牌列表：美容师模式只展示有美容师账户的品牌；用户模式为全量。
	// currentBrandIndex 的语义 = 本列表的下标（首页 swiper/指示点、积分明细品牌 tab 均消费此列表）
	const effectiveAccounts = computed(() =>
		mode.isExpertMode ? expertBrandAccounts.value : brandAccounts.value
	);

	/**
	 * 设置品牌列表
	 */
	function setBrandAccounts(accounts: any[]) {
		brandAccounts.value = accounts || [];

		// 已有选中的品牌时保持选中不变：按 brandId 在生效列表中重新定位索引，
		// 避免账户列表顺序变化（如新增账户排到前面）导致卡片与积分/礼品脱节
		if (currentBrandId.value) {
			const idx = effectiveAccounts.value.findIndex(
				(b) => b.brandId === currentBrandId.value
			);
			currentBrandIndex.value = idx >= 0 ? idx : 0;
		}
	}

	/**
	 * 切换品牌
	 * @param brandId 目标品牌 ID
	 * @param brandName 品牌名称（可选）
	 * @param brandLogo 品牌 Logo（可选）
	 */
	function switchBrand(brandId: number, brandName?: string, brandLogo?: string) {
		currentBrandId.value = brandId;
		currentBrandName.value = brandName || "";
		currentBrandLogo.value = brandLogo || "";

		// 同步更新索引（按生效列表定位）
		const idx = effectiveAccounts.value.findIndex(
			(b) => b.brandId === brandId
		);
		if (idx !== -1) {
			currentBrandIndex.value = idx;
		}
	}

	/**
	 * 通过索引切换品牌（首页 swiper 切换时使用）
	 */
	function switchBrandByIndex(index: number) {
		if (index < 0 || index >= effectiveAccounts.value.length) return;
		const acc = effectiveAccounts.value[index];
		if (acc) {
			currentBrandId.value = acc.brandId;
			currentBrandName.value = acc.brandName || "";
			currentBrandLogo.value = acc.brandLogo || "";
			currentBrandIndex.value = index;
		}
	}

	/**
	 * 初始化品牌状态（默认选中生效列表第一个品牌）
	 */
	function initBrand(accounts: any[]) {
		setBrandAccounts(accounts);
		if (effectiveAccounts.value.length > 0) {
			switchBrandByIndex(0);
		} else {
			currentBrandId.value = undefined;
			currentBrandName.value = "";
			currentBrandLogo.value = "";
			currentBrandIndex.value = 0;
		}
	}

	/**
	 * 校正当前选中：模式切换/账户列表变化后，
	 * 当前品牌不在生效列表 → 回落第一个生效品牌；列表为空 → 清除选中
	 */
	function revalidateSelection() {
		if (effectiveAccounts.value.length === 0) {
			currentBrandId.value = undefined;
			currentBrandName.value = "";
			currentBrandLogo.value = "";
			currentBrandIndex.value = 0;
			return;
		}
		const idx = effectiveAccounts.value.findIndex(
			(b) => b.brandId === currentBrandId.value
		);
		// 选中品牌仍生效但索引错位 → 校正；不生效 → 回落第一个
		if (idx !== -1) {
			currentBrandIndex.value = idx;
		} else {
			switchBrandByIndex(0);
		}
	}

	/**
	 * 清除品牌状态
	 */
	function clear() {
		currentBrandId.value = undefined;
		currentBrandIndex.value = 0;
		brandAccounts.value = [];
		currentBrandName.value = "";
		currentBrandLogo.value = "";
	}

	return {
		currentBrandId,
		currentBrandIndex,
		brandAccounts,
		currentBrandName,
		currentBrandLogo,
		expertBrandAccounts,
		effectiveAccounts,
		setBrandAccounts,
		switchBrand,
		switchBrandByIndex,
		initBrand,
		revalidateSelection,
		clear,
	};
});

export { useBrandStore };

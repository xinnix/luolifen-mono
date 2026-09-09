import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { THEME, THEME_PRESETS, type BrandThemeValue } from "/@/styles/theme";
import { useBrandStore } from "./brand";
import { useUserStore } from "./user";

/**
 * 全局品牌主题状态
 * 跟随品牌账户切换自动换肤：
 * - watch 品牌选中（currentBrandId）、账户列表、登录态
 * - 从当前品牌账户上取后端下发的 theme（brand_theme 表数据），
 *   与内置预设 THEME_PRESETS 按 code 合并（DB 值覆盖同名字段，预设兜底缺省/未知）
 * - 更新 styles/theme.ts 的 THEME（模板 THEME.* 自动重渲染），
 *   并派生 pageStyle（CSS 变量串）供各页 <page-meta :page-style> 应用
 * 游客态（未登录）固定默认玫瑰金主题。
 */

// hex(#RGB/#RRGGBB) → "r, g, b" 三元组字符串（供 rgba(var(--app-color-primary-rgb), α) 派生）
function hexToRgb(hex: string): string {
	let h = (hex || "").replace("#", "").trim();
	if (h.length === 3) {
		h = h
			.split("")
			.map((c) => c + c)
			.join("");
	}
	const n = parseInt(h, 16);
	if (Number.isNaN(n) || h.length !== 6) return "198, 124, 92"; // 兜底默认玫瑰金
	return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

const useThemeStore = defineStore("theme", function () {
	const brand = useBrandStore();
	const user = useUserStore();

	// 当前生效的主题（默认玫瑰金）
	const theme = ref<BrandThemeValue>(THEME_PRESETS.default);

	/**
	 * 解析当前应生效的主题：
	 * 游客态 → default；当前品牌账户带下发 theme 且 code 在预设内 → 预设合并 DB 值；否则 → default
	 */
	function resolve(): BrandThemeValue {
		if (!user.token) return THEME_PRESETS.default;
		// 从全量账户里找（不用 effectiveAccounts：美容师模式过滤会丢品牌）
		const acc = brand.brandAccounts.find(
			(a: any) => a.brandId === brand.currentBrandId
		);
		const t = acc?.theme;
		if (!t || !t.code || !THEME_PRESETS[t.code]) {
			return THEME_PRESETS.default;
		}
		return { ...THEME_PRESETS[t.code], ...t };
	}

	/**
	 * 应用主题：更新响应式 theme + 就地同步 THEME 常量（非主题键不覆盖）
	 */
	function apply() {
		const next = resolve();
		theme.value = next;
		Object.assign(THEME, {
			primary: next.primaryColor,
			primaryDark: next.primaryColorDark,
			primaryLight: next.primaryColorLight,
		});
	}

	/**
	 * page-meta 内联样式串：品牌主题相关 CSS 变量。
	 * 渐变/阴影/rgb 三元组由 primaryColor 系派生（与后端约定：不入库，公式唯一）。
	 */
	const pageStyle = computed(() => {
		const t = theme.value;
		const rgb = hexToRgb(t.primaryColor);
		return [
			`--app-color-primary:${t.primaryColor}`,
			`--app-color-primary-rgb:${rgb}`,
			`--app-color-primary-dark:${t.primaryColorDark}`,
			`--app-color-primary-light:${t.primaryColorLight}`,
			`--app-color-primary-bg:${t.primaryBg}`,
			`--app-color-primary-border:${t.primaryBorder}`,
			`--app-color-points:${t.points}`,
			`--app-gradient-primary:linear-gradient(135deg, ${t.primaryColor} 0%, ${t.primaryColorDark} 100%)`,
			`--app-shadow-primary:0 4rpx 12rpx rgba(${rgb}, 0.3)`,
		].join(";");
	});

	// 品牌切换/账户列表刷新/登录登出（登出不清 brand store，故必须 watch token）→ 重算主题
	watch(
		[
			() => brand.currentBrandId,
			() => brand.brandAccounts,
			() => user.token,
		],
		apply,
		{ immediate: true }
	);

	return { theme, pageStyle };
});

export { useThemeStore };

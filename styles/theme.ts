import { reactive } from "vue";

/**
 * 全局主题常量：供模板属性（uni-icons 的 color 等运行时字符串 prop）与 JS 逻辑使用。
 * SCSS 侧对应 styles/tokens.scss（经 uni.scss 自动注入），两处需同步修改。
 *
 * THEME 为 reactive 对象：品牌主题切换时由 cool/store/theme.ts 以 Object.assign
 * 就地更新 primary/primaryDark/primaryLight，模板中的 THEME.* 引用自动重渲染。
 * 注意：只能 assign 更新属性，不可对 THEME 重新赋值（会丢失响应式引用）。
 */

// 语义色值（与 styles/tokens.scss 的 $app-* 一一对应；主色三项随品牌主题动态更新）
export const THEME = reactive({
	primary: "#C67C5C",
	primaryDark: "#B5695D",
	primaryLight: "#E89B7A",
	success: "#7FA876",
	warning: "#D89F5C",
	error: "#D87878",
	badge: "#FF4444",
	text1: "#333333",
	text2: "#666666",
	text3: "#999999",
	text4: "#CCCCCC",
	darkGold: "#EFE0B9",
});

/** 品牌主题色板（与 server 端 brand_theme 表字段一一对应；DB 值覆盖同名字段） */
export interface BrandThemeValue {
	code: string; // 主题唯一编码
	name: string; // 主题名称
	primaryColor: string; // 主色
	primaryColorDark: string; // 主色深端（按压态/渐变深端/积分数字深色）
	primaryColorLight: string; // 主色浅端（装饰渐变用）
	primaryBg: string; // 主色浅底
	primaryBorder: string; // 主色浅底描边
	points: string; // 积分数字色
}

/**
 * 内置主题预设：后端 brand_theme 数据的兜底镜像。
 * - 游客态 / 账户未下发 theme / theme.code 未知 → 用 default
 * - 后端下发的 theme 对象按 code 合并到预设上（DB 值覆盖同名字段）
 * 新增主题时后端入库即可生效；此表仅保证缺数据时的正确渲染。
 */
export const THEME_PRESETS: Record<string, BrandThemeValue> = {
	default: {
		code: "default",
		name: "默认主题",
		primaryColor: "#C67C5C",
		primaryColorDark: "#B5695D",
		primaryColorLight: "#E89B7A",
		primaryBg: "#F9F4F2",
		primaryBorder: "#E8D8D0",
		points: "#C67C5C",
	},
	gelinruo: {
		code: "gelinruo",
		name: "葛林若",
		primaryColor: "#FF977D",
		primaryColorDark: "#ED5B39",
		primaryColorLight: "#FFB49E",
		primaryBg: "#FFF3EE",
		primaryBorder: "#FFD9CC",
		points: "#ED5B39",
	},
	shengdinier: {
		code: "shengdinier",
		name: "圣迪妮尔",
		primaryColor: "#7605A5",
		primaryColorDark: "#5C0383",
		primaryColorLight: "#9B3FD1",
		primaryBg: "#F7EBFD",
		primaryBorder: "#E1C8F2",
		points: "#7605A5",
	},
	daiangsi: {
		code: "daiangsi",
		name: "黛昂丝",
		primaryColor: "#0B9BD3",
		primaryColorDark: "#087BAA",
		primaryColorLight: "#55BBE4",
		primaryBg: "#EAF7FD",
		primaryBorder: "#C4E6F7",
		points: "#0B9BD3",
	},
	zhiying: {
		code: "zhiying",
		name: "直营品牌",
		primaryColor: "#BF1785",
		primaryColorDark: "#991269",
		primaryColorLight: "#D25DAA",
		primaryBg: "#FAEBF5",
		primaryBorder: "#F2D1E7",
		points: "#BF1785",
	},
};

// hex(#RGB/#RRGGBB) → "r, g, b" 三元组字符串（供 rgba(var(--app-color-primary-rgb), α) 派生）
export function hexToRgb(hex: string): string {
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

/**
 * 从品牌账户上解析其应生效的主题：账户带下发 theme 且 code 在预设内 → 预设合并 DB 值；
 * 缺 theme / code 未知 → 回落默认玫瑰金。（游客态判断由调用方负责）
 */
export function resolveAccountTheme(acc: any): BrandThemeValue {
	const t = acc?.theme;
	if (!t || !t.code || !THEME_PRESETS[t.code]) {
		return THEME_PRESETS.default;
	}
	return { ...THEME_PRESETS[t.code], ...t };
}

export type CardTheme = { bg: string; glow: string };

// 品牌积分卡主题：按该品牌 brand_theme 主题色派生多层渐变——右上品牌浅色泛光 +
// 左下深端收光 + 主体 primary → dark 对角渐变（与全局主行动渐变同公式），色相全部取自品牌主题。
export function brandCardTheme(acc: any): CardTheme {
	const t = resolveAccountTheme(acc);
	const rgbLight = hexToRgb(t.primaryColorLight);
	const rgbDark = hexToRgb(t.primaryColorDark);
	return {
		bg: [
			// 右上品牌浅色泛光：光源感
			`radial-gradient(120% 130% at 88% 8%, rgba(${rgbLight}, 0.5) 0%, rgba(${rgbLight}, 0) 55%)`,
			// 左下深端收光：体积感（用主题深端而非黑，保持色相一致）
			`radial-gradient(140% 120% at 0% 100%, rgba(${rgbDark}, 0.85) 0%, rgba(${rgbDark}, 0) 60%)`,
			// 主体品牌渐变
			`linear-gradient(135deg, ${t.primaryColor} 0%, ${t.primaryColorDark} 100%)`,
		].join(","),
		glow: `rgba(${rgbLight}, 0.35)`,
	};
}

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
};

export type CardTheme = { bg: string; glow: string };

// 品牌主题色调色板（深色调 + 金文字，协调不突兀；按卡片索引循环取色，相邻不同色）。
// 自 pages/index/index.vue 下沉共享，后续扩展只改这里。
export const BRAND_CARD_THEMES: CardTheme[] = [
	{ bg: "linear-gradient(135deg, #2b2520 0%, #15110d 100%)", glow: "rgba(198,124,92,0.18)" },
	{ bg: "linear-gradient(135deg, #3a2434 0%, #1c1018 100%)", glow: "rgba(198,92,124,0.16)" },
	{ bg: "linear-gradient(135deg, #1f302a 0%, #0e1815 100%)", glow: "rgba(124,180,150,0.14)" },
	{ bg: "linear-gradient(135deg, #1f2a3a 0%, #0e141e 100%)", glow: "rgba(124,150,198,0.16)" },
	{ bg: "linear-gradient(135deg, #2c2438 0%, #15101e 100%)", glow: "rgba(150,124,198,0.16)" },
	{ bg: "linear-gradient(135deg, #3a2c1f 0%, #1c150e 100%)", glow: "rgba(198,150,92,0.16)" },
];

// 美容师模式调色板：紫金夜色系，与个人模式的暖棕系形成明显的模式视觉区分
export const EXPERT_CARD_THEMES: CardTheme[] = [
	{ bg: "linear-gradient(135deg, #2e2450 0%, #17102b 100%)", glow: "rgba(155,110,220,0.22)" },
	{ bg: "linear-gradient(135deg, #24304f 0%, #101830 100%)", glow: "rgba(110,150,220,0.2)" },
	{ bg: "linear-gradient(135deg, #402450 0%, #1e102b 100%)", glow: "rgba(200,110,220,0.2)" },
	{ bg: "linear-gradient(135deg, #50244a 0%, #2b1025 100%)", glow: "rgba(220,110,190,0.2)" },
	{ bg: "linear-gradient(135deg, #223a4a 0%, #0f1e28 100%)", glow: "rgba(110,190,220,0.18)" },
	{ bg: "linear-gradient(135deg, #3a2a55 0%, #1c1430 100%)", glow: "rgba(180,140,230,0.2)" },
];

// 按卡片索引取主题（isExpert 为美容师模式标记）
export function brandCardTheme(idx: number, isExpert: boolean): CardTheme {
	const themes = isExpert ? EXPERT_CARD_THEMES : BRAND_CARD_THEMES;
	return themes[Math.abs(idx) % themes.length];
}

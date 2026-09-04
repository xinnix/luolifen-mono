/**
 * 全局主题常量：供模板属性（uni-icons 的 color 等运行时字符串 prop）与 JS 逻辑使用。
 * SCSS 侧对应 styles/tokens.scss（经 uni.scss 自动注入），两处需同步修改。
 */

// 语义色值（与 styles/tokens.scss 的 $app-* 一一对应）
export const THEME = {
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
} as const;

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

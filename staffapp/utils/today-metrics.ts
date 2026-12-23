import type { StaffForma } from "./staff-roles";

/** 今日页数据速览指标（与 MallStaffMetric / meiliclub glance.metrics 同构） */
export interface TodayMetricLike {
	v: string;
	l: string;
	d?: string;
	tone?: string;
}

export const MY_CUSTOMERS_LABEL = "我的顾客";

/**
 * 美容师数据速览追加「我的顾客」卡（数量 = 「我的顾客」列表接口 total，与列表页同口径）。
 *
 * - 仅美容师形态（SELF + expert）展示；其他形态原样返回；
 * - total 缺失（请求失败/未返回）不造 0，原样返回（卡片隐藏）；
 * - 同标签去重：后续 meiliclub 若在 glance.metrics 直接下发该卡，不会重复渲染。
 */
export function withMyCustomersMetric<T extends TodayMetricLike>(
	metrics: T[],
	forma: StaffForma,
	total: number | null | undefined
): T[] {
	if (forma !== "beautician") return metrics;
	if (total == null || !Number.isFinite(total) || total < 0) return metrics;
	const rest = metrics.filter((m) => m.l !== MY_CUSTOMERS_LABEL);
	return [...rest, { v: String(total), l: MY_CUSTOMERS_LABEL } as T];
}

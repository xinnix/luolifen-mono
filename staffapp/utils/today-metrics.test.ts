import { describe, expect, it } from "vitest";
import { MY_CUSTOMERS_LABEL, withMyCustomersMetric, type TodayMetricLike } from "./today-metrics";

const BASE: TodayMetricLike[] = [
	{ v: "1,260", l: "我的销售积分余额", d: "本月获得 460" },
	{ v: "¥4,280", l: "本店今日售出", d: "9 件" },
	{ v: "3", l: "今日待办回访", d: "1 位今天到店" },
];

describe("MY_CUSTOMERS_LABEL 标签常量", () => {
	it("与页面展示文案一致（today.vue 按该标签匹配可下钻卡片）", () => {
		expect(MY_CUSTOMERS_LABEL).toBe("我的顾客");
	});
});

describe("withMyCustomersMetric 美容师速览追加我的顾客卡", () => {
	it("美容师形态追加到末尾，数量取列表 total", () => {
		const out = withMyCustomersMetric(BASE, "beautician", 3);
		expect(out).toHaveLength(4);
		expect(out[3]).toEqual({ v: "3", l: MY_CUSTOMERS_LABEL });
		// 不改入参
		expect(BASE).toHaveLength(3);
	});

	it("数量 0 正常展示；缺失/非法/负数时不造 0，原样返回（卡片隐藏）", () => {
		expect(withMyCustomersMetric(BASE, "beautician", 0)[3]).toEqual({ v: "0", l: MY_CUSTOMERS_LABEL });
		expect(withMyCustomersMetric(BASE, "beautician", null)).toBe(BASE);
		expect(withMyCustomersMetric(BASE, "beautician", undefined)).toBe(BASE);
		expect(withMyCustomersMetric(BASE, "beautician", NaN)).toBe(BASE);
		expect(withMyCustomersMetric(BASE, "beautician", -1)).toBe(BASE);
	});

	it("非美容师形态一律不追加", () => {
		for (const forma of ["trainer", "manager", "owner", null] as const) {
			expect(withMyCustomersMetric(BASE, forma, 3)).toBe(BASE);
		}
	});

	it("后端已下发「我的顾客」时按标签去重，仍用最新 total 覆盖", () => {
		const withServerCard: TodayMetricLike[] = [
			...BASE,
			{ v: "99", l: MY_CUSTOMERS_LABEL },
		];
		const out = withMyCustomersMetric(withServerCard, "beautician", 3);
		expect(out).toHaveLength(4);
		expect(out.filter((m) => m.l === MY_CUSTOMERS_LABEL)).toEqual([
			{ v: "3", l: MY_CUSTOMERS_LABEL },
		]);
	});
});

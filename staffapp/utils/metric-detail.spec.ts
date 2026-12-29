import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// 屏蔽 service 入口（mall.ts 依赖链上有 vite 虚拟模块/uni 运行时）
vi.mock("/@/cool/service/index", () => ({ service: {} }));

// mall.ts 顶层会访问 uni：挂最小 stub，只测本地 mock 数据契约（不发真实请求）
(globalThis as any).uni = {
	getSystemInfoSync: () => ({ platform: "devtools", system: "iOS", model: "", brand: "" }),
	getStorageSync: () => "",
	setStorageSync: () => undefined,
	removeStorageSync: () => undefined,
	request: () => {
		throw new Error("体验模式不应发起任何真实网络请求");
	},
};

let state: typeof import("/@/mock/experience/state");
let handlers: typeof import("/@/mock/experience/handlers");
let F: typeof import("/@/mock/experience/fixtures");
let mall: typeof import("/@/cool/service/mall");
let resolveMetricDrill: typeof import("/@/utils/metric-drill").resolveMetricDrill;

beforeAll(async () => {
	state = await import("/@/mock/experience/state");
	handlers = await import("/@/mock/experience/handlers");
	F = await import("/@/mock/experience/fixtures");
	mall = await import("/@/cool/service/mall");
	({ resolveMetricDrill } = await import("/@/utils/metric-drill"));
});

beforeEach(() => {
	state.__resetExperienceStateForTest();
});

async function metricDetail(role: string, type: string, extra = "") {
	state.startExperience(role as any);
	const res: any = await handlers.experienceMallRequest(
		`/api/staff/metric-detail?type=${encodeURIComponent(type)}${extra}`,
		undefined,
		"GET"
	);
	return res.data;
}

async function todayMetrics(role: string) {
	state.startExperience(role as any);
	return mall.mallStaffToday();
}

describe("体验模式：数据速览卡片与详情同源一致", () => {
	it("总部四卡与 guide-overview summary 同源（5 店 / 4 活跃美导 / 80% / 1 待改善），且无旧数字残留", async () => {
		state.startExperience("hq");
		const today = await mall.mallStaffToday();
		expect(today.metrics.map((m) => m.key)).toEqual([
			"store_count",
			"active_guides",
			"guide_visit_rate",
			"store_red",
		]);
		expect(today.metrics.map((m) => m.v)).toEqual(["5", "4", "80%", "1"]);

		const overviewRes: any = await handlers.experienceMallRequest(
			"/api/staff/guide-overview/stores?days=30",
			undefined,
			"GET"
		);
		const summary = overviewRes.data.summary;
		expect(summary.storeCount).toBe(5);
		expect(summary.activeGuideCount).toBe(4);
		expect(summary.visitRate).toBe(0.8);
		expect(summary.redStoreCount).toBe(1);
		expect(today.metrics[0].v).toBe(String(summary.storeCount));
		expect(today.metrics[1].v).toBe(String(summary.activeGuideCount));
		expect(today.metrics[2].v).toBe(Math.round(summary.visitRate * 100) + "%");
		expect(today.metrics[3].v).toBe(String(summary.redStoreCount));

		// 静态 ROLE_DATA.hq.metrics 与 handler 派生结果完全同步
		expect(F.ROLE_DATA.hq.metrics).toEqual(
			today.metrics.map((m) => ({ key: m.key, v: m.v, l: m.l, d: m.d }))
		);

		// 旧数字 486 / 132 / 72% / 12 家门店 在总部体验数据与小芬话术里均不再出现
		const dump = JSON.stringify({
			hq: F.ROLE_DATA.hq,
			flows: F.CHAT_FLOWS.hq,
			metrics: F.ROLE_DATA.hq.metrics,
		});
		expect(dump).not.toMatch(/486/);
		expect(dump).not.toMatch(/132/);
		expect(dump).not.toMatch(/72%/);
		expect(dump).not.toMatch(/12\s*家门店/);
		expect(dump).not.toMatch(/28\s*个城市/);

		const chat = handlers.experienceChatSync("/api/staff/chat", {
			messages: [{ role: "user", content: "今天全国大盘怎么样" }],
		});
		expect(chat.reply).toContain("5 家");
		expect(chat.reply).toContain("80%");
		expect(chat.reply).not.toMatch(/486|132|72%/);
	});

	it("美导：卡片数字 = 登记业绩详情汇总 = 明细笔数与求合（38 笔 / ¥12,860），上月 ¥10,860", async () => {
		const today = await todayMetrics("guide");
		expect(today.metrics.map((m) => m.key)).toEqual([
			"performance_amount",
			"performance_count",
			"visit_rate",
		]);
		expect(today.metrics[0].v).toBe("¥12,860");
		expect(today.metrics[0].d).toBe("+18.4%");
		expect(today.metrics[1].v).toBe("38");
		expect(today.metrics[2].v).toBe("92.0%");

		const cur = await metricDetail("guide", "performance");
		expect(cur.summary.value).toBe("¥12,860");
		expect(cur.summary.delta).toBe("+18.4%");
		expect(cur.summary.meta[0]).toEqual({ label: "登记笔数", value: "38 笔" });
		expect(cur.performance.totalCount).toBe(38);
		expect(cur.performance.records).toHaveLength(38);
		expect(cur.performance.totalAmountFen).toBe(1286000);
		expect(F.sumFen(cur.performance.records)).toBe(cur.performance.totalAmountFen);
		expect(cur.performance.records.every((r: any) => r.quantity === 1)).toBe(true);

		const prev = await metricDetail("guide", "performance", "&period=lastMonth");
		expect(prev.summary.value).toBe("¥10,860");
		expect(prev.performance.totalCount).toBe(34);
		expect(prev.performance.records).toHaveLength(34);
		expect(prev.performance.totalAmountFen).toBe(1086000);
		expect(F.sumFen(prev.performance.records)).toBe(prev.performance.totalAmountFen);

		// 走类型化 service（mallStaffMetricDetail）结果同构
		state.startExperience("guide");
		const viaService = await mall.mallStaffMetricDetail("performance", { period: "lastMonth" });
		expect(viaService.summary.value).toBe("¥10,860");
		expect(viaService.performance?.totalCount).toBe(34);
	});

	it("美导：回访完成率 46/50 = 92.0%，本周 18/21 与 ROLE_SUMMARY 对齐，待回访项带任务 id", async () => {
		const month = await metricDetail("guide", "visits");
		expect(month.summary.value).toBe("92.0%");
		expect(month.summary.meta[0].value).toBe("46 / 50");
		expect(month.visits.rate).toBeCloseTo(0.92, 4);
		expect(month.visits.done).toBe(46);
		expect(month.visits.total).toBe(50);
		expect(month.visits.statusCounts).toEqual({ all: 50, done: 46, pending: 3, overdue: 1 });
		expect(month.visits.records).toHaveLength(50);
		const counted = month.visits.records.reduce(
			(acc: any, r: any) => {
				acc[r.status] += 1;
				return acc;
			},
			{ done: 0, pending: 0, overdue: 0 }
		);
		expect(counted).toEqual({ done: 46, pending: 3, overdue: 1 });
		const pending = month.visits.records.filter((r: any) => r.status === "pending");
		expect(pending.map((r: any) => r.taskId).sort()).toEqual(["g1", "g2", "g3"]);
		const guideTaskIds = F.ROLE_DATA.guide.tasks.map((t) => t.id);
		for (const r of pending) expect(guideTaskIds).toContain(r.taskId);

		const overdue = await metricDetail("guide", "visits", "&status=overdue");
		expect(overdue.visits.records).toHaveLength(1);
		expect(overdue.visits.records[0].taskId).toBe("g4");

		const week = await metricDetail("guide", "visits", "&period=week");
		expect(week.visits.done).toBe(18);
		expect(week.visits.total).toBe(21);
		expect(week.visits.done).toBe(F.ROLE_SUMMARY.guide.done);
		expect(week.visits.total).toBe(F.ROLE_SUMMARY.guide.total);
	});

	it("店长：回访完成率 47/60 = 78.3%，逾期 5 条且员工维度 od 与 ROLE_SUMMARY.manager.rows 对齐", async () => {
		const today = await todayMetrics("manager");
		expect(today.metrics.map((m) => m.key)).toEqual(["store_sales", "visit_rate", "low_stock"]);
		expect(today.metrics[0].v).toBe("¥68,200");
		expect(today.metrics[0].d).toBe("+4.8%");
		expect(today.metrics[1].v).toBe("78.3%");
		expect(today.metrics[1].d).toBe("5 条逾期");
		expect(today.metrics[2].v).toBe("3");

		const month = await metricDetail("manager", "visits");
		expect(month.summary.value).toBe("78.3%");
		expect(month.visits.scope).toBe("team");
		expect(month.visits.rate).toBeCloseTo(0.7833, 4);
		expect(month.visits.done).toBe(47);
		expect(month.visits.total).toBe(60);
		expect(month.visits.overdue).toBe(5);
		expect(month.visits.statusCounts).toEqual({ all: 60, done: 47, pending: 8, overdue: 5 });
		expect(month.visits.employees).toHaveLength(3);

		const summaryRows = F.ROLE_SUMMARY.manager.rows as Array<{ name: string; od: number }>;
		for (const emp of month.visits.employees) {
			const row = summaryRows.find((r) => r.name === emp.name);
			expect(row).toBeTruthy();
			expect(emp.overdue).toBe(row!.od);
			expect(emp.done + emp.pending + emp.overdue).toBe(emp.total);
		}
		const sumEmp = month.visits.employees.reduce(
			(acc: any, e: any) => {
				acc.done += e.done;
				acc.total += e.total;
				acc.pending += e.pending;
				acc.overdue += e.overdue;
				return acc;
			},
			{ done: 0, total: 0, pending: 0, overdue: 0 }
		);
		expect(sumEmp).toEqual({ done: 47, total: 60, pending: 8, overdue: 5 });

		// 点员工看回访明细
		const wangqian = await metricDetail("manager", "visits", "&employee=" + encodeURIComponent("王倩"));
		expect(wangqian.visits.scope).toBe("self");
		expect(wangqian.visits.employeeName).toBe("王倩");
		expect(wangqian.visits.done).toBe(17);
		expect(wangqian.visits.total).toBe(22);
		expect(wangqian.visits.overdue).toBe(3);
		expect(wangqian.visits.records).toHaveLength(22);
		const wqOverdue = await metricDetail(
			"manager",
			"visits",
			"&employee=" + encodeURIComponent("王倩") + "&status=overdue"
		);
		expect(wqOverdue.visits.records).toHaveLength(3);
		expect(wqOverdue.visits.records.every((r: any) => r.employee === "王倩" && r.status === "overdue")).toBe(
			true
		);
	});

	it("店长：11 月本店销售 ¥68,200、+4.8%、第 3 名；员工/商品/趋势均与总盘同源", async () => {
		const detail = await metricDetail("manager", "store-sales");
		expect(detail.summary.value).toBe("¥68,200");
		expect(detail.summary.label).toBe("11 月本店销售");
		expect(detail.summary.delta).toBe("+4.8%");
		expect(detail.summary.meta).toContainEqual({ label: "辖区排名", value: "第 3 名 / 5 家" });

		const sales = detail.storeSales;
		expect(sales.amountFen).toBe(6820000);
		expect(sales.rank).toBe(3);
		expect(sales.storeCount).toBe(5);
		expect(sales.employees.map((e: any) => e.name).sort()).toEqual(["李婷", "王倩", "周敏"].sort());
		expect(F.sumFen(sales.employees)).toBe(6820000);
		expect(F.sumFen(sales.products)).toBe(6820000);
		expect(sales.trend).toHaveLength(30);
		expect(F.sumFen(sales.trend)).toBe(6820000);
		expect(sales.recent.length).toBeGreaterThan(0);
	});

	it("店长：低库存 3 个品种，菁萃礼盒只剩 5 盒，均低于安全线且补货建议自洽", async () => {
		const detail = await metricDetail("manager", "low-stock");
		expect(detail.summary.value).toBe("3");
		expect(detail.summary.delta).toContain("5 盒");
		const low = detail.lowStock;
		expect(low.count).toBe(3);
		expect(low.products).toHaveLength(3);
		const gift = low.products.find((p: any) => p.name === "菁萃礼盒");
		expect(gift).toBeTruthy();
		expect(gift.stock).toBe(5);
		expect(gift.unit).toBe("盒");
		expect(gift.note).toContain("5 盒");
		for (const p of low.products) {
			expect(p.stock).toBeLessThan(p.safetyLine);
			expect(p.sales30).toBeGreaterThan(0);
			expect(p.daysLeft).toBeGreaterThanOrEqual(1);
			expect(p.suggestReplenish).toBeGreaterThan(0);
		}
		// 与今日早报话术自洽
		const briefItems = F.ROLE_DATA.manager.brief.items;
		const stockItem = briefItems.find((it) => it.taskId === "m3");
		expect(stockItem?.note).toContain("5 盒");
		const m3 = F.ROLE_DATA.manager.tasks.find((t) => t.id === "m3");
		expect(m3?.title).toContain("3 个产品低于安全库存");
	});

	it("美容师：本店今日售出 9 条金额合计 ¥4,280、件数合计 9，顾客可映射到体验顾客", async () => {
		const today = await todayMetrics("expert");
		expect(today.metrics.map((m) => m.key)).toEqual([
			"points_balance",
			"today_sales",
			"visit_todo",
		]);
		expect(today.metrics[0].v).toBe("1,260");
		expect(today.metrics[1].v).toBe("¥4,280");
		expect(today.metrics[1].d).toBe("9 件");
		expect(today.metrics[2].v).toBe("3");

		const detail = await metricDetail("expert", "today-sales");
		expect(detail.summary.value).toBe("¥4,280");
		expect(detail.summary.meta).toContainEqual({ label: "售出件数", value: "9 件" });
		const sales = detail.todaySales;
		expect(sales.records).toHaveLength(9);
		expect(F.sumFen(sales.records)).toBe(428000);
		expect(sales.totalAmountFen).toBe(428000);
		expect(sales.records.reduce((s: number, r: any) => s + r.quantity, 0)).toBe(9);
		expect(sales.totalQuantity).toBe(9);
		expect(sales.avgOrderFen).toBe(Math.round(428000 / 9));

		const expertCustomers = F.customerIdsForRole("expert");
		for (const r of sales.records) {
			expect(expertCustomers).toContain(r.customerId);
			expect(F.customerBase(r.customerId)).toBeTruthy();
		}
	});

	it("五个体验角色所有下发 key 均可解析下钻目标（产线无 key 则不可点）", async () => {
		for (const role of ["hq", "dealer", "guide", "manager", "expert"]) {
			const today = await todayMetrics(role);
			for (const m of today.metrics) {
				if (!m.key) continue;
				expect(resolveMetricDrill(role, m.key)).not.toBeNull();
			}
		}
		// 产线形态：无 key 的指标不会被解析
		expect(resolveMetricDrill("guide", "")).toBeNull();
		expect(resolveMetricDrill("guide", undefined)).toBeNull();
	});
});

describe("体验模式：metric-detail 角色守卫与错误 type", () => {
	it("错角色用 EXPERIENCE_UNSUPPORTED 风格报错", async () => {
		const forbidden: Array<[string, string]> = [
			["hq", "performance"],
			["hq", "visits"],
			["hq", "store-sales"],
			["hq", "low-stock"],
			["hq", "today-sales"],
			["guide", "store-sales"],
			["guide", "low-stock"],
			["guide", "today-sales"],
			["manager", "performance"],
			["manager", "today-sales"],
			["expert", "performance"],
			["expert", "visits"],
			["expert", "store-sales"],
			["expert", "low-stock"],
			["dealer", "visits"],
		];
		for (const [role, type] of forbidden) {
			state.startExperience(role as any);
			await expect(
				handlers.experienceMallRequest(
					`/api/staff/metric-detail?type=${type}`,
					undefined,
					"GET"
				)
			).rejects.toMatchObject({ code: "EXPERIENCE_UNSUPPORTED" });
		}
	});

	it("未知 type / 缺少 type / 不存在的员工均报错", async () => {
		state.startExperience("guide");
		await expect(
			handlers.experienceMallRequest("/api/staff/metric-detail?type=nope", undefined, "GET")
		).rejects.toMatchObject({ code: "EXPERIENCE_UNSUPPORTED" });
		await expect(
			handlers.experienceMallRequest("/api/staff/metric-detail", undefined, "GET")
		).rejects.toMatchObject({ code: "EXPERIENCE_UNSUPPORTED" });

		state.startExperience("manager");
		await expect(
			handlers.experienceMallRequest(
				"/api/staff/metric-detail?type=visits&employee=" + encodeURIComponent("不存在"),
				undefined,
				"GET"
			)
		).rejects.toMatchObject({ code: "EXPERIENCE_UNSUPPORTED" });
	});
});

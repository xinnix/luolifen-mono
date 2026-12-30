/**
 * 体验模式本地 fixtures（1216 演示世界口径）。
 *
 * 只被 mock/experience/handlers.ts 动态 import，进入体验模式或首次请求时才加载，
 * 不会打进正常模式的初始 bundle。所有数据均为虚构演示数据，与真实接口无关。
 */

const NOW = new Date();

function pad(n: number) {
	return n < 10 ? "0" + n : String(n);
}

/** 相对今天的 ISO 时间（offsetDays 负数=过去） */
export function isoAt(offsetDays: number, hour = 10, minute = 0): string {
	const d = new Date(
		NOW.getFullYear(),
		NOW.getMonth(),
		NOW.getDate() + offsetDays,
		hour,
		minute,
		0,
		0
	);
	return d.toISOString();
}

/** 相对今天的自然日 YYYY-MM-DD */
export function dateAt(offsetDays: number): string {
	const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + offsetDays);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const TODAY = dateAt(0);

// ============================================
// 门店与健康度
// ============================================

export interface StoreFixture {
	id: number;
	code: string;
	name: string;
	shortName: string;
	dealerId: number;
	dealerName: string;
	lead: string;
	score: number;
	dims: number[];
	week: number[];
	metrics: Record<string, [number, number]>;
}

export const STORES: StoreFixture[] = [
	{
		id: 1,
		code: "sg",
		name: "拾光美肌·滨江店",
		shortName: "拾光美肌",
		dealerId: 2,
		dealerName: "杭州区域",
		lead: "陈静",
		score: 90,
		dims: [84, 88, 96, 90, 93],
		week: [88, 89, 90, 91, 90, 91, 90],
		metrics: {
			scanCount: [42, 39],
			newBindingCount: [12, 9],
			couponRedeemRate: [0.71, 0.67],
			attributedRevenueFen: [1240000, 1137600],
			taskCompletionRate: [0.86, 0.81],
			repurchaseRate: [0.38, 0.36],
		},
	},
	{
		id: 2,
		code: "my",
		name: "慕颜护肤·万象城店",
		shortName: "慕颜护肤",
		dealerId: 2,
		dealerName: "杭州区域",
		lead: "吴芳",
		score: 83,
		dims: [80, 82, 86, 84, 82],
		week: [81, 80, 81, 82, 82, 83, 83],
		metrics: {
			scanCount: [24, 23],
			newBindingCount: [6, 6],
			couponRedeemRate: [0.64, 0.62],
			attributedRevenueFen: [610000, 592200],
			taskCompletionRate: [0.79, 0.78],
			repurchaseRate: [0.33, 0.33],
		},
	},
	{
		id: 3,
		code: "qb",
		name: "清本美业·西湖店",
		shortName: "清本美业",
		dealerId: 2,
		dealerName: "杭州区域",
		lead: "陈立",
		score: 71,
		dims: [62, 68, 74, 70, 80],
		week: [76, 75, 74, 74, 73, 72, 71],
		metrics: {
			scanCount: [18, 15],
			newBindingCount: [6, 8],
			couponRedeemRate: [0.58, 0.52],
			performanceAmountFen: [386000, 344600],
			taskCompletionRate: [0.64, 0.73],
			repurchaseRate: [0.31, 0.31],
		},
	},
	{
		id: 4,
		code: "rs",
		name: "润色肌研·城西店",
		shortName: "润色肌研",
		dealerId: 2,
		dealerName: "杭州区域",
		lead: "何雨",
		score: 86,
		dims: [96, 86, 84, 76, 90],
		week: [82, 83, 84, 85, 85, 86, 86],
		metrics: {
			scanCount: [26, 15],
			newBindingCount: [18, 9],
			couponRedeemRate: [0.62, 0.54],
			attributedRevenueFen: [590000, 517500],
			taskCompletionRate: [0.72, 0.75],
			activeStaffRate: [0.5, 0.5],
		},
	},
	{
		id: 5,
		code: "yz",
		name: "芸之美·星光店",
		shortName: "芸之美",
		dealerId: 2,
		dealerName: "杭州区域",
		lead: "许诺",
		score: 44,
		dims: [48, 40, 44, 52, 36],
		week: [52, 51, 50, 49, 47, 46, 44],
		metrics: {
			scanCount: [4, 10],
			newBindingCount: [1, 1],
			couponRedeemRate: [0.33, 0.45],
			attributedRevenueFen: [180000, 219600],
			taskCompletionRate: [0.41, 0.56],
			repurchaseRate: [0.12, 0.17],
		},
	},
];

export function storeById(id: number) {
	return STORES.find((s) => s.id === id) || null;
}

export function gradeOf(score: number | null): "GREEN" | "YELLOW" | "RED" | "UNKNOWN" {
	if (score == null) return "UNKNOWN";
	if (score >= 80) return "GREEN";
	if (score >= 50) return "YELLOW";
	return "RED";
}

const DIM_KEYS = ["acquisition", "visit", "performance", "team", "customer"] as const;

export function buildHealthItem(store: StoreFixture, offset: number) {
	const idx = Math.max(0, Math.min(6, 6 + offset));
	const totalScore = store.week[idx] ?? store.score;
	const diff = totalScore - store.score;
	const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
	const fiveScores: Record<string, number> = {};
	DIM_KEYS.forEach((k, i) => {
		fiveScores[k] = clamp(store.dims[i] + diff);
	});
	const metrics: Record<string, { value: number; prevValue: number } | null> = {};
	for (const [k, pair] of Object.entries(store.metrics)) {
		metrics[k] = { value: pair[0], prevValue: pair[1] };
	}
	return {
		storeExternalId: String(store.id),
		dealerExternalId: String(store.dealerId),
		storeName: store.name,
		date: dateAt(offset),
		fiveScores,
		totalScore,
		grade: gradeOf(totalScore),
		metrics,
		missingMetrics: [],
		computedAt: isoAt(offset, 6, 0),
	};
}

// ============================================
// 角色今日数据与任务（1216 世界）
// ============================================

export interface TaskFixture {
	id: string;
	kind: string;
	title: string;
	sub: string;
	dueAt: string;
	dueKind: string;
	points: string[];
	script: string;
	alt: string;
	rows: [string, string][];
	tip: string;
	phone: string;
	next: string;
	canUrge?: boolean;
	customerId?: string;
	/** 顾客企微外部联系人 external_userid（「去会话」按钮用；空串=无关联企微） */
	externalUserId?: string;
	codeValue?: string;
	expiryDate?: string;
	taskType?: string;
	/** 任务分类（可选；缺省由 wireTask 按 kind/taskType 推导） */
	category?: "CUSTOMER" | "GOODS" | "PERFORMANCE" | "GENERIC";
	/** 语义跳转键（可选；缺省由 wireTask 按 kind 推导） */
	actionKey?: string;
}

export interface RoleMetric {
	/** 数据速览指标 key（体验模式用于下钻详情；产线不下发） */
	key?: string;
	v: string;
	l: string;
	d?: string;
	tone?: string;
}

export interface RoleFixture {
	metrics: RoleMetric[];
	brief: {
		headline: string;
		items: Array<{ title: string; kind: string; note: string; taskId: string }>;
	};
	tasks: TaskFixture[];
	doneTasks: TaskFixture[];
}

function customerLink(name: string): {
	customerId?: string;
	phone?: string;
	externalUserId?: string;
} {
	const map: Record<string, { customerId: string; phone: string; externalUserId?: string }> = {
		王艳: { customerId: "wyy", phone: "13800000216", externalUserId: "wm_wangyan_demo_001" },
		钱初: { customerId: "qc", phone: "13700008842" },
		许棠: { customerId: "xt", phone: "15000003390" },
		李姐: { customerId: "g1", phone: "13900003027", externalUserId: "wm_li_jie_demo_001" },
		王姐: { customerId: "g2", phone: "13600007715" },
		张阿姨: { customerId: "g3", phone: "13500006048" },
		陈女士: { customerId: "g4", phone: "15800002210" },
		赵先生: { customerId: "g5", phone: "18600009033" },
	};
	return map[name] || {};
}

function withCustomer(
	task: Omit<TaskFixture, "phone" | "customerId" | "externalUserId">
): TaskFixture {
	const link = customerLink(task.title);
	return {
		...task,
		phone: link.phone || "",
		customerId: link.customerId || "",
		externalUserId: link.externalUserId || "",
	};
}

// ============================================
// 数据速览指标详情 fixtures（所有汇总均由明细派生，保证卡片 = 头部 = 明细同源）
// ============================================

export function formatYuanFen(fen: number): string {
	const abs = Math.abs(Math.round(Number(fen) || 0));
	const yuan = Math.floor(abs / 100);
	const cent = abs % 100;
	const intStr = String(yuan).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	const sign = fen < 0 ? "-" : "";
	return `${sign}¥${intStr}${cent ? "." + String(cent).padStart(2, "0") : ""}`;
}

export function sumFen(rows: Array<{ amountFen: number }>): number {
	return rows.reduce((sum, r) => sum + (Number(r.amountFen) || 0), 0);
}

export function formatRatePercent(rate: number | null): string {
	if (rate == null || !Number.isFinite(rate)) return "—";
	return (rate * 100).toFixed(1) + "%";
}

export interface HqMetricSummaryInput {
	guideCount: number;
	activeGuideCount: number;
	visitRate: number | null;
	visitedStoreCount: number;
	boundStoreCount: number;
	storeCount: number;
	redStoreCount: number;
}

/** 总部四张数据速览卡：口径与 guide-overview summary（演示世界 5 店 / 4 活跃美导 / 80% / 1 待改善）同源 */
export function buildHqMetrics(summary: HqMetricSummaryInput, redStoreLabel?: string): RoleMetric[] {
	const rateText = summary.visitRate == null ? "—" : Math.round(summary.visitRate * 100) + "%";
	return [
		{
			key: "store_count",
			v: String(summary.storeCount),
			l: "合作门店",
			d: `杭州区域 · ${summary.boundStoreCount} 家`,
		},
		{
			key: "active_guides",
			v: String(summary.activeGuideCount),
			l: "活跃美导",
			d: `共 ${summary.guideCount} 位美导`,
		},
		{
			key: "guide_visit_rate",
			v: rateText,
			l: "美导到店率",
			d: `已到店 ${summary.visitedStoreCount}/${summary.storeCount} 店`,
		},
		{
			key: "store_red",
			v: String(summary.redStoreCount),
			l: "门店待改善",
			d: summary.redStoreCount > 0 ? redStoreLabel || "需重点跟进" : "暂无待改善门店",
		},
	];
}

/** 演示世界基准 summary（与 handlers.buildGuideStores(30).summary 一致，测试会断言同步） */
export const HQ_SUMMARY_SEED: HqMetricSummaryInput = {
	guideCount: 5,
	activeGuideCount: 4,
	visitRate: 0.8,
	visitedStoreCount: 4,
	boundStoreCount: 5,
	storeCount: 5,
	redStoreCount: 1,
};

// ---- 美导「本月登记业绩 / 登记笔数」 ----

export interface PerfRecordFixture {
	id: string;
	date: string;
	product: string;
	quantity: number;
	amountFen: number;
	customerName: string;
	storeName: string;
	source: string;
}

const PERF_PRICE_FEN: Record<string, number> = {
	舒缓面膜: 16800,
	舒缓乳液: 25800,
	菁萃面霜: 39800,
	屏障修护精华: 43000,
	焕亮精华: 45600,
};

const PERF_SPECS: Record<"month" | "lastMonth", Array<[string, number]>> = {
	// 本月 38 笔，合计 ¥12,860
	month: [
		["舒缓面膜", 7],
		["舒缓乳液", 10],
		["菁萃面霜", 5],
		["屏障修护精华", 7],
		["焕亮精华", 9],
	],
	// 上月 34 笔，合计 ¥10,860（本月环比 +18.4%）
	lastMonth: [
		["舒缓面膜", 8],
		["舒缓乳液", 8],
		["菁萃面霜", 9],
		["屏障修护精华", 9],
	],
};

const PERF_CUSTOMERS = ["李姐", "王姐", "张阿姨", "陈女士", "赵先生", "郑一一", "高圆"];
const PERF_SOURCES = ["一物一码登记", "口述登记", "到店核销"];

export function buildPerformanceRecords(period: "month" | "lastMonth"): PerfRecordFixture[] {
	const specs = PERF_SPECS[period];
	const offsetBase = period === "month" ? 0 : 30;
	const records: PerfRecordFixture[] = [];
	let idx = 0;
	for (const [product, count] of specs) {
		for (let k = 0; k < count; k++) {
			const daysAgo = offsetBase + (idx % 28);
			records.push({
				id: `perf-${period === "month" ? "cur" : "prev"}-${idx + 1}`,
				date: dateAt(-daysAgo),
				product,
				quantity: 1,
				amountFen: PERF_PRICE_FEN[product],
				customerName: PERF_CUSTOMERS[idx % PERF_CUSTOMERS.length],
				storeName: "清本美业·西湖店",
				source: PERF_SOURCES[idx % PERF_SOURCES.length],
			});
			idx += 1;
		}
	}
	return records.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export const PERFORMANCE_RECORDS: Record<"month" | "lastMonth", PerfRecordFixture[]> = {
	month: buildPerformanceRecords("month"),
	lastMonth: buildPerformanceRecords("lastMonth"),
};

// ---- 回访完成率（美导个人 / 店长按员工汇总） ----

export type VisitStatus = "done" | "pending" | "overdue";

export interface VisitRecordFixture {
	id: string;
	customerName: string;
	customerId?: string;
	visitType: string;
	time: string;
	daysAgo: number;
	status: VisitStatus;
	taskId?: string;
	employee?: string;
}

const GUIDE_VISIT_CUSTOMERS: Array<[string, string]> = [
	["李姐", "g1"],
	["王姐", "g2"],
	["张阿姨", "g3"],
	["陈女士", "g4"],
	["赵先生", "g5"],
	["郑一一", "zyy"],
	["高圆", "gy"],
];

const VISIT_TYPES = ["复购提醒", "售后回访", "常规回访", "生日关怀", "到店提醒"];

function buildGuideVisits(): VisitRecordFixture[] {
	const records: VisitRecordFixture[] = [];
	// 已完成 46 条：本周（daysAgo<=6）18 条 + 更早 28 条
	for (let i = 0; i < 46; i++) {
		const daysAgo = i < 18 ? i % 7 : 7 + ((i - 18) % 21);
		const [customerName, customerId] = GUIDE_VISIT_CUSTOMERS[i % GUIDE_VISIT_CUSTOMERS.length];
		records.push({
			id: `gv-d-${i + 1}`,
			customerName,
			customerId,
			visitType: VISIT_TYPES[i % VISIT_TYPES.length],
			time: isoAt(-daysAgo, 9 + (i % 9), (i * 7) % 60),
			daysAgo,
			status: "done",
		});
	}
	// 未完成 4 条：本周 3 条待回访（可点进现有体验任务）+ 1 条逾期（更早）
	const open: Array<Omit<VisitRecordFixture, "id" | "time">> = [
		{ customerName: "李姐", customerId: "g1", visitType: "复购提醒", daysAgo: 0, status: "pending", taskId: "g1" },
		{ customerName: "王姐", customerId: "g2", visitType: "常规回访", daysAgo: 1, status: "pending", taskId: "g2" },
		{ customerName: "张阿姨", customerId: "g3", visitType: "生日关怀", daysAgo: 2, status: "pending", taskId: "g3" },
		{ customerName: "陈女士", customerId: "g4", visitType: "售后回访", daysAgo: 8, status: "overdue", taskId: "g4" },
	];
	open.forEach((row, i) => {
		records.push({
			...row,
			id: `gv-o-${i + 1}`,
			time: isoAt(-row.daysAgo, 10 + i, (i * 13) % 60),
		});
	});
	return records.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
}

export const GUIDE_VISIT_RECORDS: VisitRecordFixture[] = buildGuideVisits();

// 店长视角：王倩 / 李婷 / 周敏 三人合计 47/60 = 78.3%，逾期 3+2+0 = 5 条（与 ROLE_SUMMARY.manager.rows 的 od 对齐）
const MANAGER_VISIT_PLAN: Array<{ name: string; done: number; pending: number; overdue: number }> = [
	{ name: "王倩", done: 17, pending: 2, overdue: 3 },
	{ name: "李婷", done: 14, pending: 2, overdue: 2 },
	{ name: "周敏", done: 16, pending: 4, overdue: 0 },
];

export const MANAGER_VISIT_EMPLOYEES: string[] = MANAGER_VISIT_PLAN.map((p) => p.name);

function buildManagerVisits(): VisitRecordFixture[] {
	const records: VisitRecordFixture[] = [];
	let seq = 0;
	for (const plan of MANAGER_VISIT_PLAN) {
		const push = (status: VisitStatus, count: number) => {
			for (let i = 0; i < count; i++) {
				const daysAgo = seq % 28;
				const [customerName, customerId] = GUIDE_VISIT_CUSTOMERS[seq % GUIDE_VISIT_CUSTOMERS.length];
				records.push({
					id: `mv-${seq + 1}`,
					customerName,
					customerId,
					visitType: VISIT_TYPES[seq % VISIT_TYPES.length],
					time: isoAt(-daysAgo, 9 + (seq % 9), (seq * 11) % 60),
					daysAgo,
					status,
					employee: plan.name,
				});
				seq += 1;
			}
		};
		push("done", plan.done);
		push("pending", plan.pending);
		push("overdue", plan.overdue);
	}
	return records.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
}

export const MANAGER_VISIT_RECORDS: VisitRecordFixture[] = buildManagerVisits();

// ---- 店长「11 月本店销售」 ----

export interface StoreSalesEmployeeFixture {
	name: string;
	role: string;
	amountFen: number;
	orders: number;
}

export const STORE_SALES_EMPLOYEES: StoreSalesEmployeeFixture[] = [
	{ name: "王倩", role: "美导", amountFen: 2460000, orders: 68 },
	{ name: "周敏", role: "美导", amountFen: 2220000, orders: 52 },
	{ name: "李婷", role: "美导", amountFen: 2140000, orders: 52 },
];

export const STORE_SALES_PRODUCTS = [
	{ name: "菁萃面霜", quantity: 35, amountFen: 1393000 },
	{ name: "焕亮精华", quantity: 26, amountFen: 1185600 },
	{ name: "舒缓乳液", quantity: 45, amountFen: 1161000 },
	{ name: "到店护理套组", quantity: 11, amountFen: 968000 },
	{ name: "修护安瓶套组", quantity: 14, amountFen: 952000 },
	{ name: "屏障修护精华", quantity: 18, amountFen: 774000 },
	{ name: "舒缓面膜", quantity: 23, amountFen: 386400 },
];

/** 11 月 1 日—11 月 30 日每日销售额（分），合计 ¥68,200 */
export const STORE_SALES_TREND_FEN = [
	150000, 202000, 254000, 163000, 255000, 307000, 176000, 228000, 280000, 189000,
	281000, 190000, 202000, 254000, 163000, 215000, 307000, 216000, 228000, 280000,
	189000, 241000, 190000, 242000, 254000, 163000, 215000, 267000, 216000, 303000,
];

export function buildStoreSalesTrend() {
	return STORE_SALES_TREND_FEN.map((amountFen, i) => ({
		date: `11-${pad(i + 1)}`,
		amountFen,
	}));
}

export const STORE_SALES_RECENT = [
	{ id: "ss-r1", date: "11-29", customerName: "李姐", customerId: "g1", employee: "王倩", product: "屏障修护精华", quantity: 2, amountFen: 86000 },
	{ id: "ss-r2", date: "11-28", customerName: "陈女士", customerId: "g4", employee: "李婷", product: "菁萃面霜", quantity: 1, amountFen: 39800 },
	{ id: "ss-r3", date: "11-27", customerName: "郑一一", customerId: "zyy", employee: "周敏", product: "焕亮精华", quantity: 1, amountFen: 45600 },
	{ id: "ss-r4", date: "11-26", customerName: "王姐", customerId: "g2", employee: "王倩", product: "修护安瓶套组", quantity: 1, amountFen: 68000 },
	{ id: "ss-r5", date: "11-25", customerName: "高圆", customerId: "gy", employee: "李婷", product: "舒缓乳液", quantity: 2, amountFen: 51600 },
	{ id: "ss-r6", date: "11-24", customerName: "张阿姨", customerId: "g3", employee: "周敏", product: "到店护理套组", quantity: 1, amountFen: 88000 },
];

export const STORE_SALES_PREV_FEN = 6507600; // 10 月 ¥65,076，11 月环比 +4.8%
export const STORE_SALES_RANK = 3;
export const STORE_SALES_STORE_COUNT = 5;

// ---- 店长「低库存品种」 ----

export interface LowStockFixture {
	id: string;
	name: string;
	spec: string;
	unit: string;
	stock: number;
	safetyLine: number;
	sales30: number;
	suggestReplenish: number;
	note: string;
}

export const LOW_STOCK_PRODUCTS: LowStockFixture[] = [
	{ id: "ls1", name: "菁萃礼盒", spec: "礼盒装", unit: "盒", stock: 5, safetyLine: 12, sales30: 40, suggestReplenish: 25, note: "年底送礼季动销快，这 5 盒撑不过这周" },
	{ id: "ls2", name: "到店护理套组", spec: "单次卡", unit: "次", stock: 5, safetyLine: 8, sales30: 32, suggestReplenish: 20, note: "体验日名额已报满，护理位消耗快" },
	{ id: "ls3", name: "焕亮精华", spec: "30ml", unit: "瓶", stock: 12, safetyLine: 15, sales30: 30, suggestReplenish: 18, note: "换季提亮需求上升，建议补至安全线以上" },
];

// ---- 美容师「本店今日售出」 ----

export interface TodaySaleRecordFixture {
	id: string;
	time: string;
	customerName: string;
	customerId: string;
	itemName: string;
	quantity: number;
	amountFen: number;
}

/** 今日 9 条记录，金额合计 ¥4,280、件数合计 9 */
export const TODAY_SALES_RECORDS: TodaySaleRecordFixture[] = [
	{ id: "ts-1", time: isoAt(0, 9, 20), customerName: "王艳", customerId: "wyy", itemName: "屏障修护精华", quantity: 1, amountFen: 43000 },
	{ id: "ts-2", time: isoAt(0, 9, 55), customerName: "钱初", customerId: "qc", itemName: "舒缓乳液", quantity: 1, amountFen: 25800 },
	{ id: "ts-3", time: isoAt(0, 10, 40), customerName: "许棠", customerId: "xt", itemName: "焕亮精华", quantity: 1, amountFen: 45600 },
	{ id: "ts-4", time: isoAt(0, 11, 15), customerName: "王艳", customerId: "wyy", itemName: "到店护理套组", quantity: 1, amountFen: 88000 },
	{ id: "ts-5", time: isoAt(0, 13, 30), customerName: "钱初", customerId: "qc", itemName: "屏障修护精华", quantity: 1, amountFen: 43000 },
	{ id: "ts-6", time: isoAt(0, 14, 20), customerName: "许棠", customerId: "xt", itemName: "舒缓乳液", quantity: 1, amountFen: 25800 },
	{ id: "ts-7", time: isoAt(0, 15, 40), customerName: "王艳", customerId: "wyy", itemName: "舒缓乳液", quantity: 1, amountFen: 25800 },
	{ id: "ts-8", time: isoAt(0, 16, 25), customerName: "钱初", customerId: "qc", itemName: "到店护理套组", quantity: 1, amountFen: 88000 },
	{ id: "ts-9", time: isoAt(0, 17, 10), customerName: "许棠", customerId: "xt", itemName: "屏障修护精华", quantity: 1, amountFen: 43000 },
];

// ---- 卡片指标与明细同源派生 ----

const GUIDE_PERF_AMOUNT_FEN = sumFen(PERFORMANCE_RECORDS.month);
const GUIDE_PERF_COUNT = PERFORMANCE_RECORDS.month.length;
const GUIDE_PREV_AMOUNT_FEN = sumFen(PERFORMANCE_RECORDS.lastMonth);
const GUIDE_PERF_DELTA_PCT = GUIDE_PREV_AMOUNT_FEN
	? Math.round(((GUIDE_PERF_AMOUNT_FEN - GUIDE_PREV_AMOUNT_FEN) / GUIDE_PREV_AMOUNT_FEN) * 1000) / 10
	: 0;
const GUIDE_VISIT_DONE = GUIDE_VISIT_RECORDS.filter((r) => r.status === "done").length;
const GUIDE_VISIT_TOTAL = GUIDE_VISIT_RECORDS.length;
const MANAGER_VISIT_DONE = MANAGER_VISIT_RECORDS.filter((r) => r.status === "done").length;
const MANAGER_VISIT_TOTAL = MANAGER_VISIT_RECORDS.length;
const MANAGER_VISIT_OVERDUE = MANAGER_VISIT_RECORDS.filter((r) => r.status === "overdue").length;
const STORE_SALES_TOTAL_FEN = sumFen(STORE_SALES_EMPLOYEES);
const STORE_SALES_DELTA_PCT = STORE_SALES_PREV_FEN
	? Math.round(((STORE_SALES_TOTAL_FEN - STORE_SALES_PREV_FEN) / STORE_SALES_PREV_FEN) * 1000) / 10
	: 0;
const TODAY_SALES_TOTAL_FEN = sumFen(TODAY_SALES_RECORDS);
const TODAY_SALES_QUANTITY = TODAY_SALES_RECORDS.reduce((sum, r) => sum + r.quantity, 0);

export const ROLE_DATA: Record<string, RoleFixture> = {
	hq: {
		metrics: buildHqMetrics(HQ_SUMMARY_SEED, "芸之美·星光店 44 分"),
		brief: {
			headline:
				"今天 5 家合作门店整体平稳：4 家已有美导到店，杭州区域的星光店仍待改善。先看跨区扫码预警和待改善门店。",
			items: [
				{ title: "跨区扫码预警 2 起待核查", kind: "audit", note: "杭州区域 · 批次 B2611", taskId: "h1" },
				{ title: "3 个辖区回访积压超标", kind: "manage", note: "星光店连续 6 天排第一", taskId: "h2" },
				{ title: "换季保湿专题待派发", kind: "material", note: "总部内容已就绪", taskId: "h3" },
			],
		},
		tasks: [
			{
				id: "h1",
				kind: "audit",
				title: "跨区扫码预警待核查",
				sub: "批次 B2611 的货在宁波被扫到 3 次",
				dueAt: isoAt(0, 12),
				dueKind: "",
				points: [
					"宁波 · 3 次扫码验真",
					"归属杭州区域 · 11 月发往芸之美·星光店",
					"建议先问星光店这批货的流向",
				],
				script: "许诺你好，批次 B2611 在宁波被扫到 3 次，请说明一下这批货现在的流向，今天内回复。",
				alt: "许诺，总部稽核这边看到批次 B2611 在宁波有 3 次扫码记录，麻烦核对下这批货是门店自用、调拨还是其他情况。",
				rows: [
					["预警", "宁波 · 3 次扫码验真"],
					["归属", "杭州区域 · 11 月发往星光店"],
				],
				tip: "同一批次在归属区域外被扫到 3 次，建议先问星光店这批货的流向。",
				phone: "",
				next: "已通知星光店许诺说明该批次流向。",
				canUrge: true,
			},
			{
				id: "h2",
				kind: "manage",
				title: "3 个辖区回访积压超 10 条",
				sub: "星光店连续 6 天排第一",
				dueAt: isoAt(0, 14),
				dueKind: "",
				points: ["芸之美·星光店 14 条", "慕颜护肤·万象城店 12 条", "润色肌研·城西店 11 条"],
				script: "三位店长好，店里回访积压已经超过 10 条，今天先各清一批。星光店请假名单里要优先提醒。",
				alt: "各位店长，回访积压连续几天偏高了，先安排今天把到期回访清零，有困难随时说。",
				rows: [
					["芸之美·星光店", "14 条"],
					["慕颜护肤·万象城店", "12 条"],
					["润色肌研·城西店", "11 条"],
				],
				tip: "星光店连续 6 天排第一，店里只有许诺一个人，可能需要人手。",
				phone: "",
				next: "已提醒 3 位店长。",
				canUrge: true,
			},
			{
				id: "h3",
				kind: "material",
				title: "换季保湿专题待派发",
				sub: "总部新内容已就绪",
				dueAt: isoAt(0, 15),
				dueKind: "",
				points: ["朋友圈图文 5 张 · 文案 3 版", "覆盖全国 5 家合作门店", "已通过合规检查"],
				script: "各位伙伴，换季保湿专题已经上线营销页，这周重点推锁水护理，记得按平台版本发。",
				alt: "换季保湿专题已经派发，大家可以在营销页一键成稿，本周重点讲锁水这一步。",
				rows: [
					["内容", "换季保湿专题"],
					["形态", "图文 5 张 · 文案 3 版"],
				],
				tip: "总部内容一键派发后，各门店会收到内容任务。",
				phone: "",
				next: "已派发换季保湿专题。",
				canUrge: false,
			},
			{
				id: "h4",
				kind: "stock",
				title: "菁萃礼盒库存高于阈值",
				sub: "礼盒已 89 天没有出库",
				dueAt: isoAt(0, 16),
				dueKind: "",
				points: ["仓里 1,260 盒 · 阈值 1,000", "修护安瓶套组 1,180 盒", "礼盒已 89 天没有出库"],
				script: "礼盒动销偏慢，先让城西店和滨江店把活动做起来，年末送礼季再集中调拨。",
				alt: "礼盒库存偏高，建议结合体验日和年底送礼清单先做一轮动销，再安排调拨。",
				rows: [
					["菁萃礼盒", "仓里 1,260 盒 · 阈值 1,000"],
					["修护安瓶套组", "仓里 1,180 盒 · 阈值 1,000"],
					["动销", "礼盒已 89 天没有出库"],
				],
				tip: "礼盒压在仓里会影响周转，建议先做动销再补货。",
				phone: "",
				next: "已生成动销提醒。",
				canUrge: false,
			},
		],
		doneTasks: [
			{
				id: "h-d1",
				kind: "audit",
				title: "核对华东区域 11 月分账",
				sub: "已核对 42 家门店分账明细",
				dueAt: isoAt(-1, 16),
				dueKind: "",
				points: [],
				script: "",
				alt: "",
				rows: [],
				tip: "",
				phone: "",
				next: "",
				taskType: "AUDIT",
			},
			{
				id: "h-d2",
				kind: "manage",
				title: "发布 12 月会员日通知",
				sub: "已同步全部合作门店",
				dueAt: isoAt(-1, 10),
				dueKind: "",
				points: [],
				script: "",
				alt: "",
				rows: [],
				tip: "",
				phone: "",
				next: "",
				taskType: "ANNOUNCE",
			},
		],
	},
	dealer: {
		metrics: [],
		brief: {
			headline:
				"今天有 4 件事。城西店增长最快、该补货；星光店周转偏慢；滨江店的精华库存也偏低了。",
			items: [
				{ title: "关注润色肌研·城西店补货", kind: "repurchase", note: "11 月新会员 +18，热销品已低于安全库存", taskId: "d2" },
				{ title: "芸之美·星光店周转 0.6 次", kind: "stock", note: "礼盒与安瓶偏慢，建议先唤醒再补货", taskId: "d2" },
				{ title: "2 单货明天自动确认", kind: "receive", note: "西湖店、滨江店都还没验收", taskId: "d1" },
			],
		},
		tasks: [
			{
				id: "d1",
				kind: "receive",
				title: "2 单货明天自动确认",
				sub: "门店还没验：西湖店、滨江店",
				dueAt: isoAt(1, 18),
				dueKind: "warn",
				points: [
					"清本美业·西湖店：1 单 · 4 箱 36 件 · 发出 6 天",
					"拾光美肌·滨江店：1 单 · 2 箱 18 件 · 发出 5 天",
					"门店不验货也会被自动确认收货",
				],
				script: "陈立、陈静两位店长，你们各有一单货明天 18:00 会自动确认，麻烦今天抽空先验一下，缺件当场上报异常。",
				alt: "两位店长好，在途单明天就自动确认了，今天先点验货，有问题趁早提。",
				rows: [
					["清本美业·西湖店", "1 单 · 4 箱 36 件 · 发出 6 天"],
					["拾光美肌·滨江店", "1 单 · 2 箱 18 件 · 发出 5 天"],
				],
				tip: "门店不验货也会被自动确认。发条提醒，让店长先验货再确认。",
				phone: "",
				next: "已提醒西湖店陈立、滨江店陈静。",
				canUrge: true,
			},
			{
				id: "d2",
				kind: "stock",
				title: "2 个产品库存高于区域阈值",
				sub: "菁萃礼盒 89 天没动销",
				dueAt: isoAt(0, 15),
				dueKind: "",
				points: [
					"菁萃礼盒：仓里 1,260 盒 · 阈值 1,000",
					"修护安瓶套组：仓里 1,180 盒 · 阈值 1,000",
					"城西店、滨江店的屏障修护精华已经偏低",
				],
				script: "礼盒和安瓶仓里压得有点多，先调 400 件去城西店和滨江店，把低库存补上，礼盒同步做体验日动销。",
				alt: "仓里礼盒周转偏慢，建议先给城西、滨江两家店补一批屏障修护精华，礼盒搭配体验日一起动销。",
				rows: [
					["菁萃礼盒", "仓里 1,260 盒 · 阈值 1,000"],
					["修护安瓶套组", "仓里 1,180 盒 · 阈值 1,000"],
					["动销", "礼盒已 89 天没有出库"],
				],
				tip: "城西店、滨江店的屏障修护精华已经偏低。从仓里调出去，比压在仓里划算。",
				phone: "",
				next: "已生成调拨单草稿：调拨 400 件到辖区 2 家低库存门店。",
				canUrge: false,
			},
			{
				id: "d3",
				kind: "audit",
				title: "窜货预警待核查",
				sub: "批次 B2611 的货在宁波被扫到",
				dueAt: isoAt(0, 16),
				dueKind: "",
				points: [
					"预警：宁波 · 3 次扫码验真",
					"归属：杭州区域 · 11 月发往星光店",
					"建议先问星光店这批货的流向",
				],
				script: "许诺，批次 B2611 在宁波被扫到 3 次，麻烦说明一下这批货的流向，今天内回我一下。",
				alt: "许诺你好，系统提示你店里的批次 B2611 在外地有扫码记录，先核对下有没有调拨或顾客带走。",
				rows: [
					["预警", "宁波 · 3 次扫码验真"],
					["归属", "杭州区域 · 11 月发往星光店"],
				],
				tip: "同一批次在归属区域外被扫到 3 次，建议先问星光店这批货的流向。",
				phone: "",
				next: "已通知星光店许诺说明该批次流向。",
				canUrge: true,
			},
			{
				id: "d4",
				kind: "manage",
				title: "3 家门店回访积压超 10 条",
				sub: "星光店连续 6 天排第一",
				dueAt: isoAt(0, 17),
				dueKind: "",
				points: ["芸之美·星光店：14 条", "慕颜护肤·万象城店：12 条", "润色肌研·城西店：11 条"],
				script: "各位店长，这三家店回访积压都过 10 条了，今天先各清一批，星光店人手紧的话我们协调支援。",
				alt: "三位店长好，回访积压偏高，先安排今天把到期回访清零，星光店需要人手随时说。",
				rows: [
					["芸之美·星光店", "14 条"],
					["慕颜护肤·万象城店", "12 条"],
					["润色肌研·城西店", "11 条"],
				],
				tip: "星光店连续 6 天排第一，店里只有许诺一个人，可能需要人手。",
				phone: "",
				next: "已提醒 3 位店长。",
				canUrge: true,
			},
		],
		doneTasks: [
			{
				id: "d-d1",
				kind: "manage",
				title: "核对 10 月辖区门店分账",
				sub: "5 家门店分账已确认",
				dueAt: isoAt(-1, 15),
				dueKind: "",
				points: [],
				script: "",
				alt: "",
				rows: [],
				tip: "",
				phone: "",
				next: "",
			},
		],
	},
	guide: {
		metrics: [
			{ key: "performance_amount", v: formatYuanFen(GUIDE_PERF_AMOUNT_FEN), l: "本月登记业绩", d: `+${GUIDE_PERF_DELTA_PCT}%`, tone: "up" },
			{ key: "performance_count", v: String(GUIDE_PERF_COUNT), l: "登记笔数", d: "" },
			{ key: "visit_rate", v: formatRatePercent(GUIDE_VISIT_DONE / GUIDE_VISIT_TOTAL), l: "回访完成率", d: `${GUIDE_VISIT_DONE} 次` },
		],
		brief: {
			headline:
				"今天要跟进 4 位。先联系李姐：她 45 天前买的精华，按用量这周就用完了。",
			items: [
				{ title: "回访李姐", kind: "repurchase", note: "精华快用完，正是提复购的时候", taskId: "g1" },
				{ title: "跟进王姐", kind: "follow", note: "上次说周末带朋友来体验", taskId: "g2" },
				{ title: "张阿姨后天生日", kind: "birthday", note: "提前约到店，把护理礼留好", taskId: "g3" },
			],
		},
		tasks: [
			withCustomer({
				id: "g1",
				kind: "repurchase",
				title: "李姐",
				sub: "屏障修护精华快用完了",
				dueAt: isoAt(0, 10),
				dueKind: "",
				points: [
					"45 天前买了屏障修护精华 × 2，按每天 2 泵算，这周用完",
					"累计购买 4 次，认抗初老这条线",
					"上次回访：说最近熬夜、担心暗沉；只有周三、周五白天方便接电话",
				],
				script: "李姐，上次您拿的两瓶精华，按每天的用量这周差不多见底了。换季皮肤容易干，周五上午我在店里，您方便的话过来坐坐，我帮您看看皮肤状态。",
				alt: "李姐，算算日子您那两瓶精华快用完了，这周别断了保养。周五我在店，过来我给您做个补水检测，顺便把面霜的用法也给您讲讲。",
				rows: [
					["会员等级", "钻致会员"],
					["上次购买", "45 天前 · 屏障修护精华 × 2"],
					["方便时间", "周三、周五白天"],
				],
				tip: "按用量推算，这周正好是复购窗口。",
				next: "李姐说月底发工资再买。要我在月底再提醒一次吗？",
				taskType: "REPURCHASE",
			}),
			withCustomer({
				id: "g2",
				kind: "follow",
				title: "王姐",
				sub: "上次说带朋友来体验",
				dueAt: isoAt(0, 10),
				dueKind: "",
				points: [
					"12 天前买了菁萃面霜 × 1",
					"上次回访：说周末带朋友来体验补水项目",
					"记得：朋友是敏感肌，怕刺激",
				],
				script: "王姐，上次您说周末带朋友来体验补水，这周六下午我把位置留出来了。您朋友是敏感肌的话也不用担心，我们用的都是温和项目。",
				alt: "王姐，周六下午的体验位我给您和朋友留好了。敏感肌做之前我会先帮她测一下耐受，您让她放心来。",
				rows: [
					["会员等级", "润活会员"],
					["上次购买", "12 天前 · 菁萃面霜 × 1"],
					["备注", "朋友是敏感肌"],
				],
				tip: "带新客到店优先留体验位。",
				next: "王姐约了周六 14:30 带朋友到店。",
				taskType: "FOLLOW",
			}),
			withCustomer({
				id: "g3",
				kind: "birthday",
				title: "张阿姨",
				sub: "后天生日",
				dueAt: isoAt(0, 11),
				dueKind: "",
				points: [
					"累计购买 6 次，客单价最高",
					"偏爱身体护理线",
					"去年生日到店领过护理礼",
				],
				script: "张阿姨，后天就是您生日了，提前祝您生日快乐。今年的护理礼我给您留好了，这周哪天来都能领，来之前跟我说一声，我把时间给您留出来。",
				alt: "张阿姨，马上到您生日了，祝您生日快乐。店里备了一份护理礼，是您常用的身体护理那一套，这周过来就能领。",
				rows: [
					["会员等级", "钻致会员"],
					["生日", "后天"],
					["偏好", "身体护理线"],
				],
				tip: "生日关怀提前约到店，护理礼先留好。",
				next: "张阿姨说周五上午过来领。",
				taskType: "BIRTHDAY",
			}),
			withCustomer({
				id: "g4",
				kind: "after",
				title: "陈女士",
				sub: "3 天前买了舒缓乳液，问问用得怎么样",
				dueAt: isoAt(0, 14),
				dueKind: "",
				points: [
					"3 天前买了舒缓乳液 × 1",
					"首次购买，之前只在店里做过 1 次护理",
					"住在店对面小区，到店方便",
				],
				script: "陈女士，前几天拿的舒缓乳液用了几天啦？要是觉得还不够润，告诉我一声，我给您调一下用量。店里有新的补水体验，路过随时进来坐。",
				alt: "陈女士，舒缓乳液用着还顺手吗？天气干的话可以在脸颊多按一层，不用省。您住得近，什么时候想过来试试补水，提前说一声就好。",
				rows: [
					["会员等级", "润活会员"],
					["上次购买", "3 天前 · 舒缓乳液 × 1"],
				],
				tip: "首次购买，售后回访重点问用法。",
				next: "陈女士说用着不错，想周末来做补水。",
				taskType: "AFTER",
			}),
			withCustomer({
				id: "g5",
				kind: "repurchase",
				title: "赵先生",
				sub: "45 天前买的舒缓乳液到期",
				dueAt: isoAt(1, 10),
				dueKind: "",
				points: [
					"45 天前买了舒缓乳液 × 1",
					"累计购买 2 次，偏好清爽质地",
					"上次是晚上 8 点后接的电话",
				],
				script: "赵先生，上次的乳液按日常用量差不多用一个多月了。天气转干，这次可以试试滋润一点的版本，您要的话我给您留一瓶。",
				alt: "赵先生，算下来您那瓶乳液这几天该用完了。最近降温皮肤容易起皮，需要补货跟我说，给您留货。",
				rows: [
					["会员等级", "润活会员"],
					["上次购买", "45 天前 · 舒缓乳液 × 1"],
					["联系时间", "晚上 8 点后"],
				],
				tip: "晚上 8 点后再联系更容易接通。",
				next: "赵先生说这周末路过店里来拿。",
				taskType: "REPURCHASE",
			}),
		],
		doneTasks: [
			{
				id: "g-d1",
				kind: "after",
				title: "回访周女士",
				sub: "已确认使用感受，周末到店",
				dueAt: isoAt(-1, 15),
				dueKind: "",
				points: [],
				script: "",
				alt: "",
				rows: [],
				tip: "",
				phone: "",
				next: "",
				taskType: "AFTER",
			},
		],
	},
	manager: {
		metrics: [
			{ key: "store_sales", v: formatYuanFen(STORE_SALES_TOTAL_FEN), l: "11 月本店销售", d: `+${STORE_SALES_DELTA_PCT}%`, tone: "up" },
			{ key: "visit_rate", v: formatRatePercent(MANAGER_VISIT_DONE / MANAGER_VISIT_TOTAL), l: "回访完成率", d: `${MANAGER_VISIT_OVERDUE} 条逾期`, tone: "down" },
			{ key: "low_stock", v: String(LOW_STOCK_PRODUCTS.length), l: "低库存品种", d: `礼盒只剩 ${LOW_STOCK_PRODUCTS[0].stock} 盒` },
		],
		brief: {
			headline:
				"今天有 5 件事。最要紧的是在途的那单货：明天 18:00 会被自动确认，先验这单。",
			items: [
				{ title: "验收在途货", kind: "receive", note: "不验货也会被自动确认", taskId: "m1" },
				{ title: "3 个产品低于安全库存", kind: "stock", note: "菁萃礼盒只剩 5 盒", taskId: "m3" },
				{ title: "小王还有 3 条回访逾期", kind: "manage", note: "今天早上先提醒她", taskId: "m4" },
			],
		},
		tasks: [
			{
				id: "m1",
				kind: "receive",
				title: "在途 1 单货明天自动确认",
				sub: "总部发来，不验也会自动确认",
				dueAt: isoAt(1, 18),
				dueKind: "warn",
				points: ["流转单 LY1120031 · 总部发来", "发出 6 天前 · 4 箱 36 件", "明天 18:00 自动确认"],
				script: "这单货明天 18:00 会自动确认，今天先清点 4 箱 36 件，缺件当场上报异常。",
				alt: "在途单 LY1120031 明天自动确认，建议今天安排验货，发现缺件马上在系统上报异常。",
				rows: [
					["流转单", "LY1120031 · 总部发来"],
					["发出", "6 天前 · 4 箱 36 件"],
					["自动确认", "明天 18:00"],
					["后续", "另一单今天下午到，不急"],
				],
				tip: "不验货也会被自动确认。验货时发现缺件，当场上报异常。",
				phone: "",
				next: "明天 12:00 到点提醒已设置。",
				canUrge: false,
			},
			{
				id: "m2",
				kind: "exception",
				title: "异常单等总部处理",
				sub: "11 月 18 日上报，缺 2 箱",
				dueAt: isoAt(-9, 10),
				dueKind: "overdue",
				points: ["流转单 LY1108077 · 区域仓发来", "异常：缺 2 箱（18 件）", "总部处理中，已等 9 天"],
				script: "LY1108077 缺 2 箱已经上报 9 天了，麻烦帮忙跟进一下总部处理进度，入库凭证我都留好了。",
				alt: "你好，LY1108077 的缺件异常已经等了 9 天，想催一下处理进度，凭证齐全可以随时提供。",
				rows: [
					["流转单", "LY1108077 · 区域仓发来"],
					["异常", "缺 2 箱（18 件）"],
					["上报", "9 天前"],
					["状态", "总部处理中"],
				],
				tip: "超过 7 天未处理。建议催办，并把入库凭证留好。",
				phone: "",
				next: "已提醒总部的处理人。",
				canUrge: true,
			},
			{
				id: "m3",
				kind: "stock",
				title: "3 个产品低于安全库存",
				sub: "菁萃礼盒最紧，只剩 5 盒",
				dueAt: isoAt(0, 11),
				dueKind: "",
				points: ["菁萃礼盒：5 盒", "到店护理套组：5 次", "焕亮精华：12 瓶"],
				script: "店里三个产品低于安全库存，菁萃礼盒只剩 5 盒，先列个补货单草稿，发货前再核对一次。",
				alt: "礼盒和护理套组都到安全线以下了，建议今天生成补货单草稿，到发货里确认后再提交。",
				rows: [
					["菁萃礼盒", "5 盒"],
					["到店护理套组", "5 次"],
					["焕亮精华", "12 瓶"],
				],
				tip: "年底送礼季礼盒走得快，这 5 盒撑不过这周。",
				phone: "",
				next: "草稿已生成：3 个产品。到「发货」里核对后提交。",
				canUrge: false,
			},
			{
				id: "m4",
				kind: "manage",
				title: "小王还有 3 条回访逾期",
				sub: "其中 1 位顾客的复购窗口快关了",
				dueAt: isoAt(-2, 9),
				dueKind: "overdue",
				points: ["王倩（小王）：待办 6 条 · 逾期 3 条", "周敏（小周）：待办 5 条 · 逾期 0 条"],
				script: "小王，你手上有 3 条回访逾期，其中一位顾客的复购窗口这两天就关了，今天先处理这几条。",
				alt: "小王你好，系统里看到你有 3 条回访逾期，今天明早的早报我会把这几条排在最前面，先清一下。",
				rows: [
					["王倩（小王）", "待办 6 条 · 逾期 3 条"],
					["周敏（小周）", "待办 5 条 · 逾期 0 条"],
				],
				tip: "小王昨天休息。逾期的 3 条里，有 1 位顾客的复购窗口这两天就关了。",
				phone: "",
				next: "已提醒小王，明早她的早报会把这 3 条排在最前面。",
				canUrge: true,
			},
			{
				id: "m5",
				kind: "material",
				title: "总部新内容待派给同事",
				sub: "换季保湿专题 · 朋友圈图文",
				dueAt: isoAt(0, 15),
				dueKind: "",
				points: ["内容：朋友圈图文 5 张 · 文案 3 版", "派发：总部今天 09:12"],
				script: "店里今天把换季保湿专题派给三位同事，每人会生成一条内容任务，文案按各自口吻改写。",
				alt: "换季保湿专题已经到店，建议今天派给三位同事，趁周末前把朋友圈发出去。",
				rows: [
					["内容", "朋友圈图文 5 张 · 文案 3 版"],
					["派发", "总部今天 09:12"],
				],
				tip: "派给同事后，每人会生成一条内容任务，文案按各自口吻改写。",
				phone: "",
				next: "已派给 3 位同事，各生成一条内容任务。",
				canUrge: false,
			},
		],
		doneTasks: [
			{
				id: "m-d1",
				kind: "manage",
				title: "晨会核对今日预约",
				sub: "今日到店预约 6 位，已确认 5 位",
				dueAt: isoAt(-1, 9),
				dueKind: "",
				points: [],
				script: "",
				alt: "",
				rows: [],
				tip: "",
				phone: "",
				next: "",
				taskType: "MANAGE",
			},
		],
	},
	expert: {
		metrics: [
			{ key: "points_balance", v: "1,260", l: "销售积分余额", d: "本月获得 460", tone: "up" },
			{ key: "today_sales", v: formatYuanFen(TODAY_SALES_TOTAL_FEN), l: "本店今日售出", d: `${TODAY_SALES_QUANTITY} 件`, tone: "" },
			{ key: "visit_todo", v: "3", l: "今日待办回访", d: "1 位今天到店", tone: "" },
		],
		brief: {
			headline:
				"今天先回访 3 位。王艳昨天做完测肤、领了到店券，今天下午可能到店，先把她的护理位和记录准备好。",
			items: [
				{ title: "王艳今天可能到店", kind: "store_visit", note: "到店券待使用；偏干、屏障偏弱", taskId: "b1" },
				{ title: "钱初一个多月没来了", kind: "repurchase", note: "钻致会员，常买安瓶套组和到店护理", taskId: "b2" },
				{ title: "许棠上周买了焕亮精华", kind: "after", note: "问问用得顺不顺手", taskId: "b3" },
			],
		},
		tasks: [
			withCustomer({
				id: "b1",
				kind: "store_visit",
				title: "王艳",
				sub: "今天可能到店，到店券待使用",
				dueAt: isoAt(0, 10),
				dueKind: "",
				points: [
					"昨天做了 AI 测肤：偏干、屏障偏弱",
					"已加企微；领了到店体验券，还没核销",
					"昨天在商城下了一单 ¥446，这个月到店 3 次",
				],
				script: "王艳你好，我是陈静。昨天看过你的肌肤测评，偏干、屏障有点弱，先别叠太多功效产品。你领的到店体验券这周都能用，来之前跟我说一声，我把时间给你留出来。",
				alt: "王艳你好，我是拾光美肌的陈静。你领的到店体验券还留着，这周过来我按你的测评结果给你配屏障修护护理，做完把居家怎么用也给你讲清楚。",
				rows: [
					["会员等级", "芙蓉新肌"],
					["积分余额", "1,824"],
					["测肤", "偏干 · 屏障偏弱"],
				],
				tip: "到店券 30 天内有效，今天可能到店。",
				next: "王艳说周六 14:00 过来做屏障修护护理。",
				taskType: "STORE_VISIT",
			}),
			withCustomer({
				id: "b2",
				kind: "repurchase",
				title: "钱初",
				sub: "一个多月没来，常买安瓶套组",
				dueAt: isoAt(0, 11),
				dueKind: "",
				points: [
					"钻致会员，累计消费 ¥2,560",
					"常买修护安瓶套组和到店护理套组",
					"最近一次到店是 11 月 8 日，之前几乎每个月都来",
				],
				script: "钱姐，好久没见您了。算算日子您那盒安瓶差不多用完了，这周店里位置比较多，您哪天方便我给您留一个，顺便给您看看最近的皮肤状态。",
				alt: "钱姐，有一阵子没见到您了。您常做的那套到店护理这个月还可以约，安瓶要是用完了我也先给您备一盒。",
				rows: [
					["会员等级", "钻致会员"],
					["累计消费", "¥2,560"],
					["上次到店", "11 月 8 日"],
				],
				tip: "一个多月没到店，正处在复购唤醒窗口。",
				next: "钱初说周五上午过来。",
				taskType: "REPURCHASE",
			}),
			withCustomer({
				id: "b3",
				kind: "after",
				title: "许棠",
				sub: "上周买了焕亮精华，问问用得怎么样",
				dueAt: isoAt(0, 15),
				dueKind: "",
				points: [
					"11 月 19 日买了焕亮精华 ¥456",
					"累计到店 2 次，累计消费 ¥980",
					"换季时皮肤容易泛红",
				],
				script: "许棠，上周拿的焕亮精华用了几天啦？要是有点发热或者发红，先隔天用一次，等皮肤适应了再每天用。有不放心的随时找我。",
				alt: "许棠，焕亮精华用着还顺手吗？您换季容易泛红，头两周可以隔天晚上用一次，白天记得做好防晒。想过来让我看看的话提前说一声。",
				rows: [
					["会员等级", "润活会员"],
					["上次购买", "11 月 19 日 · 焕亮精华"],
					["肌肤备注", "换季容易泛红"],
				],
				tip: "换季容易泛红，提醒隔天使用并做好防晒。",
				next: "许棠说用着挺好，想再带一盒送给朋友。",
				taskType: "AFTER",
			}),
		],
		doneTasks: [
			{
				id: "b-d1",
				kind: "store_visit",
				title: "沈湄",
				sub: "已到店领取菁萃礼盒",
				dueAt: isoAt(-1, 16),
				dueKind: "",
				points: [],
				script: "",
				alt: "",
				rows: [],
				tip: "",
				phone: "",
				next: "",
				taskType: "STORE_VISIT",
			},
		],
	},
};

/** 今日统计（按角色） */
export const ROLE_SUMMARY: Record<string, any> = {
	hq: {
		type: "people",
		title: "按辖区汇总",
		rows: [
			{ name: "杭州区域", sub: "经销商 刘敏", todo: 11, od: 2, pct: 82 },
			{ name: "宁波区域", sub: "经销商 周岚", todo: 8, od: 1, pct: 88 },
			{ name: "苏州区域", sub: "经销商 沈宁", todo: 6, od: 0, pct: 91 },
		],
	},
	dealer: {
		type: "people",
		title: "按门店汇总",
		rows: [
			{ name: "芸之美·星光店", sub: "美容师 许诺", todo: 14, od: 6, pct: 58.1 },
			{ name: "润色肌研·城西店", sub: "店长 何雨", todo: 11, od: 3, pct: 66.7 },
			{ name: "慕颜护肤·万象城店", sub: "店长 吴芳", todo: 12, od: 2, pct: 70 },
			{ name: "清本美业·西湖店", sub: "店长 陈立", todo: 9, od: 5, pct: 77.8 },
			{ name: "拾光美肌·滨江店", sub: "美容师 陈静", todo: 7, od: 1, pct: 82 },
		],
	},
	guide: { type: "self", title: "本周回访", done: 18, total: 21, foot: "回访带来复购 3 单" },
	manager: {
		type: "people",
		title: "按员工汇总",
		rows: [
			{ name: "王倩", sub: "美导", todo: 6, od: 3, pct: 62.5 },
			{ name: "李婷", sub: "美导", todo: 4, od: 2, pct: 71.4 },
			{ name: "周敏", sub: "美导", todo: 5, od: 0, pct: 85.7 },
		],
	},
	expert: { type: "self", title: "本周回访", done: 9, total: 12, foot: "回访带来复购 2 单" },
};

export function roleKeyOf(personaKey: string): string {
	return personaKey === "beautician" ? "expert" : personaKey;
}

// ============================================
// 营销内容（总部派发 + 成稿）
// ============================================

export interface ContentFixture {
	id: string;
	title: string;
	brief: string;
	channel: string;
	contentType: string;
	dispatchedAt: string;
	pack: string;
	fixed: string | null;
	compliance: string;
	assets: Array<{ id: string; type: string; caption: string; url: string }>;
	fx: any;
	xhs: any;
	dy: any;
}

export const CONTENTS: ContentFixture[] = [
	{
		id: "c1",
		title: "换季保湿专题",
		brief: "换季补水护理，讲清先补水再锁水的 3 个步骤。",
		channel: "WECOM_MOMENT",
		contentType: "IMAGE_TEXT",
		dispatchedAt: isoAt(0, 9, 12),
		pack: "图文 5 张 · 文案 3 版",
		fixed: null,
		compliance: "未发现违规表述；发布前请确认活动时间与价格有效。",
		assets: [
			{ id: "c1-a1", type: "image", caption: "护理前后对比", url: "" },
			{ id: "c1-a2", type: "image", caption: "产品图", url: "" },
			{ id: "c1-a3", type: "image", caption: "店内环境", url: "" },
		],
		fx: {
			text: "这几天风一吹脸就开始紧绷的姐妹举手。不是缺水，是锁不住水。\n店里这周给补水护理加了「锁水」这一步，做完当天上妆都服帖。\n想来试的私我，周三、周五上午都有位置。",
			images: 3,
			hint: "护理前后对比放第 1 张，第 2 张放产品，第 3 张放店内环境",
		},
		xhs: {
			titles: [
				"换季脸紧绷？我在店里学到 3 步锁水法",
				"风一吹脸就干？补水别只拍水",
				"换季保湿，第 3 步才是关键",
			],
			body: "最近风一吹脸就紧绷，上妆还卡粉。\n\n在店里跟着做了几次，记下这 3 步：\n1. 先用温毛巾敷 30 秒\n2. 精华按 2 泵，掌心搓热再按压上脸\n3. 最后用面霜封住，这步别省\n\n做完当天上妆真的服帖很多。敏感肌的话第 1 步时间减半。\n\n想试的姐妹可以来店里找我，周三、周五上午都在。",
			tags: ["换季护肤", "保湿", "干皮自救", "补水护理", "护肤日常"],
			images: 4,
			hint: "首图用前后对比，第 2 张放产品，后 2 张放步骤图",
		},
		dy: {
			hook: "风一吹脸就紧绷的，进来听我说 30 秒。",
			shots: [
				["0–3 秒", "对着镜头，手指轻点脸颊", "风一吹脸就紧绷的，进来听我说 30 秒。"],
				["3–12 秒", "坐在护理床边，手里拿精华", "不是你缺水，是锁不住水。先敷温毛巾 30 秒，再按两泵精华，掌心搓热往上按压。"],
				["12–22 秒", "镜头给面霜和涂面霜的手", "关键在最后一步：用面霜封住。这步省了，前面全白做。"],
				["22–30 秒", "回到镜头，微笑", "周三、周五上午我在店里，想试的评论区扣 1。"],
			],
			tags: ["换季护肤", "保湿小妙招", "美容师日常"],
			tip: "竖屏拍，护理床边自然光最好。口播照着念就行，不用背。",
		},
	},
	{
		id: "c2",
		title: "熬夜急救面膜",
		brief: "熬夜后早上三分钟急救流程，突出温和与冷藏用法。",
		channel: "XIAOHONGSHU",
		contentType: "IMAGE_TEXT",
		dispatchedAt: isoAt(-3, 16, 40),
		pack: "图文 4 张 · 文案 2 版",
		fixed: null,
		compliance: "未发现违规表述；避免出现「修复」「消炎」等医疗功效词。",
		assets: [
			{ id: "c2-a1", type: "image", caption: "面膜与闹钟同框", url: "" },
			{ id: "c2-a2", type: "image", caption: "敷面特写", url: "" },
		],
		fx: {
			text: "昨晚又熬夜了，早上脸色真的没法看。\n出门前敷了店里这款舒缓面膜 10 分钟，上妆才没那么卡。\n最近总熬夜的姐妹可以来店里试试，我给你们留两片。",
			images: 3,
			hint: "面膜放床头拍第 1 张，第 2 张放敷面特写，第 3 张放产品",
		},
		xhs: {
			titles: [
				"熬夜后脸色差？我早上只做这一件事",
				"急救面膜怎么选，美容师只看这一点",
				"总熬夜的姐妹，这片面膜帮过我很多个早上",
			],
			body: "昨晚追剧到两点，早上起来脸黄还出油。\n\n我的急救流程就三步：\n1. 冷水拍脸 10 下，先把油压下去\n2. 舒缓面膜冷藏 5 分钟再敷，10 分钟就摘\n3. 正常上妆，粉底里别再混精华\n\n面膜选温和的，成分表越短越好，敏感肌先在耳后试。\n\n店里这款我这周自己也在用，想试的来找我。",
			tags: ["熬夜急救", "面膜推荐", "早上护肤", "美容师日常"],
			images: 4,
			hint: "首图放面膜和闹钟同框，后面放三步流程",
		},
		dy: {
			hook: "熬夜的姐妹，早上别急着上妆。",
			shots: [
				["0–3 秒", "素颜对镜头，指眼下", "熬夜的姐妹，早上别急着上妆。"],
				["3–13 秒", "洗手台前，冷水拍脸", "先冷水拍 10 下，把油压下去，不然粉底全卡在 T 区。"],
				["13–23 秒", "从冰箱拿面膜，敷上", "面膜提前放冷藏，敷 10 分钟就摘，别贪久。"],
				["23–30 秒", "对镜头，展示上妆后的脸", "再做正常上妆，服帖很多。想试的评论区扣 1。"],
			],
			tags: ["熬夜护肤", "急救面膜", "早八人"],
			tip: "在洗手台实拍，开头 3 秒一定要素颜出镜。",
		},
	},
	{
		id: "c3",
		title: "年底礼物清单",
		brief: "按预算分三档的护理礼清单，适合年底送礼场景。",
		channel: "DOUYIN",
		contentType: "SHORT_VIDEO",
		dispatchedAt: isoAt(-7, 10, 5),
		pack: "短视频脚本 + 封面图",
		fixed: "已自动改掉 1 处不合规表述：「最有面子」改为「很有面子」",
		compliance: "已自动规避绝对化用语；发布前请核对价格与库存。",
		assets: [
			{ id: "c3-a1", type: "image", caption: "三档礼盒合影", url: "" },
			{ id: "c3-a2", type: "image", caption: "手写清单", url: "" },
		],
		fx: {
			text: "一到年底就不知道送什么？\n我按预算整理了一份护理礼清单，分了三档，送妈妈、送闺蜜都用得上。\n要清单的私我，我发给你。",
			images: 2,
			hint: "第 1 张放礼盒摆拍，第 2 张放手写清单",
		},
		xhs: {
			titles: [
				"年底送礼不踩雷：护理礼清单按预算分好了",
				"送妈妈送闺蜜都行，这份护理礼清单收好",
				"预算 300 以内，也能送出很有面子的护理礼",
			],
			body: "每年年底都被问送什么，今年干脆整理成清单。\n\n按预算分了三档：\n100 以内：小样礼盒，送同事邻居\n100 到 300：单片面膜加护手霜，送闺蜜\n300 以上：护理卡加正装，送妈妈婆婆\n\n都是店里常被回头客买走的，按预算选就行。包装可以帮忙写贺卡。\n\n要完整版的评论区扣清单。",
			tags: ["年底送礼", "礼物清单", "护理礼盒", "送妈妈的礼物"],
			images: 4,
			hint: "首图放三档礼盒的合影，后面每档各一张",
		},
		dy: {
			hook: "年底送礼还在纠结？30 秒给你一份清单。",
			shots: [
				["0–3 秒", "桌上摆三档礼盒，手依次点", "年底送礼还在纠结？30 秒给你一份清单。"],
				["3–12 秒", "拿起第一档", "100 以内，小样礼盒，送同事邻居，拿到手不尴尬。"],
				["12–22 秒", "拿起第二档、第三档", "100 到 300，面膜加护手霜送闺蜜。300 以上，护理卡加正装，送妈妈婆婆很有面子。"],
				["22–30 秒", "回到镜头", "要完整清单的，评论区扣清单，我发给你。"],
			],
			tags: ["年底送礼", "礼物清单", "美容师推荐"],
			tip: "礼盒提前摆好，一次拍完。三档要按从便宜到贵的顺序拿。",
		},
	},
	{
		id: "c4",
		title: "门店护理体验日",
		brief: "周六体验日 39.9 元补水护理，12 个名额，带朋友送小样。",
		channel: "GENERIC",
		contentType: "IMAGE_TEXT",
		dispatchedAt: isoAt(-8, 10, 0),
		pack: "朋友圈 + 顾客群文案",
		fixed: null,
		compliance: "未发现违规表述；「39.9」价格请与门店活动一致。",
		assets: [
			{ id: "c4-a1", type: "image", caption: "体验价海报", url: "" },
			{ id: "c4-a2", type: "image", caption: "护理室环境", url: "" },
		],
		fx: {
			text: "这周六店里做体验日，补水护理体验价 39.9，位置只有 12 个。\n带朋友来，两个人都送小样。\n想来的直接私我占位。",
			images: 2,
			hint: "第 1 张放体验价海报，第 2 张放护理室环境",
		},
		xhs: {
			titles: [
				"39.9 做一次补水护理，这家店本周六开放",
				"周末不知道去哪？来做个补水护理",
				"第一次做护理，我推荐这个体验日",
			],
			body: "这周六店里做体验日，补水护理体验价 39.9。\n\n流程大概 40 分钟：清洁、补水、锁水，做完脸上是那种喝饱水的感觉。\n\n位置只有 12 个，带朋友来两个人都送小样。\n\n第一次做护理也不用担心，做之前会先帮你测皮肤状态，全程不推销。\n\n想来可以私信我占位。",
			tags: ["补水护理", "体验日", "周末去哪", "美容院推荐"],
			images: 3,
			hint: "首图放海报，第 2 张放护理室，第 3 张放小样",
		},
		dy: {
			hook: "这周六 39.9 做一次补水护理，位置只有 12 个。",
			shots: [
				["0–3 秒", "对镜头，举三根手指", "这周六 39.9 做一次补水护理，位置只有 12 个。"],
				["3–13 秒", "在护理室走一圈", "全程 40 分钟，清洁、补水、锁水，做之前先帮你测皮肤状态。"],
				["13–22 秒", "展示小样", "带朋友来，两个人都送小样。"],
				["22–28 秒", "回到镜头", "全程不推销。想来评论区扣 1，我给你占位。"],
			],
			tags: ["补水护理", "体验日", "美容师日常"],
			tip: "提前把护理室收拾好，开自然光拍。",
		},
	},
];

export function contentById(id: string) {
	return CONTENTS.find((c) => c.id === id) || null;
}

// ============================================
// 资讯（总部资讯 + 评论 + AI 总结）
// ============================================

export interface NewsCommentFixture {
	id: string;
	name: string;
	role?: string;
	store?: string;
	time: string;
	text: string;
	likes: number;
	official?: boolean;
}

export interface NewsFixture {
	id: string;
	cat: string;
	categoryName: string;
	title: string;
	source: string;
	summary: string;
	aiOneLine: string;
	points: string[];
	takeaway: string;
	body: string[];
	comments: NewsCommentFixture[];
	reads: number;
	top?: boolean;
	fresh?: boolean;
	publishedAt: string;
	read?: boolean;
}

export const NEWS_CATEGORIES: Record<string, string> = {
	skill: "销售技巧",
	product: "产品知识",
	industry: "行业动态",
	platform: "平台规则",
	company: "公司动态",
};

export const NEWS: NewsFixture[] = [
	{
		id: "n1",
		cat: "company",
		categoryName: "公司动态",
		title: "扫码验真页可以看产品检测报告了",
		source: "总部运营",
		summary: "顾客扫产品码验真时，能直接看到这一批的检测报告。",
		aiOneLine: "回访时多了一个让人放心的由头：扫码能看到检测报告。",
		points: [
			"顾客扫任意一个产品码，验真页底部多了「查看检测报告」",
			"报告按批次出，和顾客手里这盒是对得上的",
			"门店不用做任何操作，已经全量上线",
		],
		takeaway: "回访时提一句「现在扫码能看到检测报告」，比讲成分更容易让顾客放心。",
		body: [
			"从今天起，顾客用微信扫描产品上的二维码进入验真页，往下滑就能看到这个产品所属批次的检测报告，包括检测机构、检测日期和各项指标的结论。",
			"报告是按批次提供的。同一批次的产品对应同一份报告，所以顾客看到的就是自己手里这盒产品的报告，不是一张通用图。",
			"这次更新不需要门店做任何配置。之前已经卖出去的产品，只要批次信息完整，同样可以查看。",
		],
		comments: [
			{ id: "n1-c1", name: "陈静", role: "美容师", store: "拾光美肌·滨江店", time: isoAt(0, 8, 30), text: "上午已经有顾客自己发现了，说看着放心。", likes: 6 },
			{ id: "n1-c2", name: "罗丽芬总部", time: isoAt(0, 9, 10), text: "大家回访时可以顺带提一下。有顾客反馈报告打不开的，把码值发到辖区群里，我们来查批次。", likes: 18, official: true },
		],
		reads: 286,
		top: true,
		fresh: true,
		publishedAt: isoAt(0, 8, 30),
		read: false,
	},
	{
		id: "n2",
		cat: "skill",
		categoryName: "销售技巧",
		title: "年底客流下降，4 家门店这样把体验日做起来",
		source: "总部精选 · 转自门店经营观察",
		summary: "4 家门店做体验日的共同点：名额有限、带朋友有礼、全程不推销。",
		aiOneLine: "名额限定 10 到 12 个、带朋友有礼、体验全程不推销。",
		points: [
			"名额限定在 10 到 12 个，报满就关，比长期有效的报名多三成",
			"带朋友来两人都送小样，老客带新客最划算",
			"体验全程不推销，想成交放到第二天的回访里",
		],
		takeaway: "营销页里的「门店护理体验日」就是按这个思路做的。发的时候把「只有 12 个位置」写进第一句。",
		body: [
			"11 月以来，不少门店反映工作日客流明显下降。我们看了杭州区域 4 家门店最近一个月的做法，它们都在做体验日，而且有三件事是相同的。",
			"第一是限制名额。每场只放 10 到 12 个位置，报满就关。和长期有效的报名相比，限定名额的报名量多了三成左右。第二是老客带新客：带一位朋友来，两个人都送小样。这 4 家店里，新客有六成以上是老客带来的。",
			"第三是体验全程不推销。顾客做完就走，第二天由美容师回访询问感受。有购买意愿的，在回访里再推荐。店长们反馈，这样做的成交率比当场推销高，顾客也没有反感。",
		],
		comments: [
			{ id: "n2-c1", name: "吴芳", role: "店长", store: "慕颜护肤·万象城店", time: isoAt(-1, 18, 2), text: "我们上周六试了一场，12 个位置两天就报满了。", likes: 9 },
			{ id: "n2-c2", name: "王倩", role: "美导", store: "清本美业·西湖店", time: isoAt(-1, 19, 14), text: "不推销这条最难忍住，但确实第二天回访的时候顾客态度好很多。", likes: 5 },
			{ id: "n2-c3", name: "罗丽芬总部", time: isoAt(0, 9, 0), text: "体验日的名额海报在营销页的「门店护理体验日」里，可以直接用。", likes: 12, official: true },
		],
		reads: 412,
		fresh: true,
		publishedAt: isoAt(-1, 17, 20),
		read: false,
	},
	{
		id: "n3",
		cat: "platform",
		categoryName: "平台规则",
		title: "美妆短视频内容规范更新，这 4 类表述别再用",
		source: "总部精选 · 转自平台规则",
		summary: "主要卡 4 类表述：医疗功效、绝对化用语、暗示疗效的对比、没有依据的成分功效。",
		aiOneLine: "医疗功效、绝对化用语、暗示疗效的对比、无依据的成分功效这 4 类别再用。",
		points: [
			"「修复」「消炎」这类医疗功效词不能用，可以换成「舒缓」「温和」",
			"「第一」「最有效」等绝对化用语，命中会被限流",
			"前后对比要标注「效果因人而异」，不能暗示疗效",
			"成分功效要有依据，没有依据的写「含有」，不写「能」",
		],
		takeaway: "营销页的抖音成稿，小芬发给你之前已经按这份规范检查过。自己另外加的文字，注意避开这 4 类。",
		body: [
			"短视频平台本周更新了美妆类目的内容规范，集中在四类表述上。总部运营整理了一份对照表，这里说重点。",
			"医疗功效是第一条。修复、消炎、祛痘这类词都属于医疗功效表述，生活美容和化妆品都不能用，可以换成舒缓、温和、改善外观等说法。第二条是绝对化用语，第一、最有效、顶级，命中后视频会被限流。",
			"第三条是对比内容。使用前后对比画面的，需要在画面里标注「效果因人而异」。第四条是成分功效：讲某个成分的作用要有依据，没有依据的，写「含有」而不是「能」，避免被判定为虚假宣传。",
		],
		comments: [
			{ id: "n3-c1", name: "刘敏", role: "经销商", store: "杭州区域", time: isoAt(-1, 11, 30), text: "已经转给辖区 4 家店了，让她们发之前对一遍。", likes: 7 },
			{ id: "n3-c2", name: "李婷", role: "美导", store: "清本美业·西湖店", time: isoAt(-1, 13, 5), text: "之前有一条视频用了「修复」，难怪一直没量。", likes: 4 },
		],
		reads: 538,
		fresh: true,
		publishedAt: isoAt(-1, 10, 5),
		read: false,
	},
	{
		id: "n4",
		cat: "industry",
		categoryName: "行业动态",
		title: "成分观察：明年春季保湿市场的 3 个方向",
		source: "总部精选 · 转自行业报告",
		summary: "行业报告看好 3 个方向：锁水型保湿、敏感肌温和配方、用肤感代替功效做卖点。",
		aiOneLine: "锁水型保湿、敏感肌温和配方、用肤感代替功效做卖点。",
		points: [
			"锁水排在补水前面，顾客开始在意「能留住多少」",
			"敏感肌温和配方增长最快，配方表越短越受欢迎",
			"卖点从「含什么成分」转向「用完什么感觉」",
		],
		takeaway: "焕活系列正好在锁水这条线上。顾客问「有什么不一样」，可以从锁水讲起，不用背成分。",
		body: [
			"这是总部精选的一份行业报告要点，展望明年春季的保湿市场。",
			"第一个方向是锁水。过去两年讲保湿都在讲补水，现在顾客更在意水分能不能留在皮肤里，「锁水」成了新的关键词。第二个方向是敏感肌温和配方，这是增长最快的一块，配方表短、成分简单的产品更受欢迎。",
			"第三个方向是卖点表达的变化。顾客对成分名的记忆负担越来越重，「用完是什么感觉」比「含有什么成分」更能打动人。",
		],
		comments: [
			{ id: "n4-c1", name: "何雨", role: "店长", store: "润色肌研·城西店", time: isoAt(-1, 12, 40), text: "锁水这个词确实好讲，顾客一听就懂。", likes: 3 },
		],
		reads: 197,
		fresh: false,
		publishedAt: isoAt(-1, 9, 0),
		read: true,
	},
	{
		id: "n5",
		cat: "skill",
		categoryName: "销售技巧",
		title: "案例：一位美导怎么把复购率做到 46%",
		source: "总部精选 · 转自门店经营观察",
		summary: "她只做三件事：卖出去两天内一定回访、按用量算复购日、每次只提一个建议。",
		aiOneLine: "售出后两天内必回访、按用量推算复购日、每次只提一个建议。",
		points: [
			"售出后两天内必回访，先问使用感受，不提新产品",
			"按顾客的用量推算用完的日子，提前一周提醒",
			"每次回访只提一个建议，不贪多",
		],
		takeaway: "任务页里的「复购提醒」和「售后回访」，就是按这个做法排的。",
		body: [
			"这位美导在浙江一家门店工作了三年，名下老客的复购率是 46%，店里平均是 31%。总部整理了她的做法，主要是三件事。",
			"第一，卖出去两天内一定回访，只问使用感受，不提任何新产品。第二，她会按顾客的用量推算产品用完的日子，提前一周提醒，提醒的话术很短，只说日子到了，不催。",
			"第三，每次回访只提一个建议。顾客这次接受了，下次再提下一个。她说一次提三个，顾客一个也记不住。",
		],
		comments: [
			{ id: "n5-c1", name: "周敏", role: "美导", store: "清本美业·西湖店", time: isoAt(-3, 17, 2), text: "按用量算复购日这个我们现在的任务里已经有了，确实好用。", likes: 8 },
			{ id: "n5-c2", name: "陈立", role: "店长", store: "清本美业·西湖店", time: isoAt(-3, 18, 15), text: "一次只提一个建议，我准备在周会上讲讲。", likes: 5 },
		],
		reads: 364,
		fresh: false,
		publishedAt: isoAt(-3, 16, 20),
		read: true,
	},
	{
		id: "n6",
		cat: "product",
		categoryName: "产品知识",
		title: "敏感肌顾客护理前，这 3 个问题要先问",
		source: "总部培训",
		summary: "护理前先问三件事：最近有没有泛红刺痛、正在用什么药、上次护理后有没有不舒服。",
		aiOneLine: "护理前先问：最近有没有泛红刺痛、正在用什么药、上次护理后有没有不舒服。",
		points: [
			"最近一周有没有泛红、刺痛或脱皮，有就先不做去角质",
			"正在使用外用药的，护理前要问清楚",
			"上次护理后如果不舒服，这次换更温和的方案",
		],
		takeaway: "给敏感肌顾客做护理之前，先把这三个问题问一遍，再定方案。",
		body: [
			"这是总部培训整理的一份护理前沟通要点，针对敏感肌顾客。",
			"护理前需要先问清楚三个问题。第一，最近一周皮肤有没有泛红、刺痛或脱皮。如果有，这次不做去角质类的项目。第二，目前是否在使用外用药物。正在用药的顾客，护理方案需要更保守。",
			"第三，上一次护理之后皮肤有没有不舒服。如果有过，这次要换成更温和的方案，并且在护理前先做小面积测试。",
		],
		comments: [
			{ id: "n6-c1", name: "何雨", role: "店长", store: "润色肌研·城西店", time: isoAt(-5, 11, 20), text: "新来的美容师我都让她把这三个问题背下来。", likes: 6 },
		],
		reads: 151,
		fresh: false,
		publishedAt: isoAt(-5, 10, 0),
		read: true,
	},
];

export function newsById(id: string) {
	return NEWS.find((n) => n.id === id) || null;
}

// ============================================
// 顾客（列表 + 档案）
// ============================================

export interface CustomerRowFixture {
	id: string;
	nickname: string;
	phoneMasked: string;
	levelName: string;
	pointsBalance: number;
	boundStoreName: string;
	boundBeauticianName: string;
	lastOrderAt: string;
}

const CUSTOMER_BASE: Record<string, any> = {
	wyy: {
		id: "wyy",
		nickname: "王艳",
		phoneMasked: "138 **** 0216",
		phone: "13800000216",
		levelName: "芙蓉新肌",
		pointsBalance: 1824,
		boundStoreName: "拾光美肌·滨江店",
		boundBeauticianName: "陈静",
		lastOrderAt: isoAt(-1, 17, 3),
		boundAt: "昨天",
		role: "expert",
		externalUserId: "wm_wangyan_demo_001",
		recentOrders: [
			{
				id: "o-wyy-1",
				orderNo: "MC2026121117032",
				statusLabel: "已完成",
				paidFen: 44600,
				createdAt: isoAt(-1, 17, 3),
				itemSummary: "黛昂丝 舒润保湿霜 50g × 1、罗丽芬 多肽紧致抗皱精华液 × 1",
			},
		],
		coupons: [
			{ title: "到店体验 · 屏障修护护理 60 分钟", statusLabel: "待使用", storeName: "拾光美肌·滨江店", redeemedAt: null },
			{ title: "兑换卡 · 修护精华小样", statusLabel: "待使用", storeName: "美丽俱乐部商城", redeemedAt: null },
			{ title: "新人专享 满 399 减 80", statusLabel: "已使用", storeName: "美丽俱乐部商城", redeemedAt: isoAt(-1, 17, 3) },
		],
		skinSummary: {
			reportDate: "昨天",
			skinType: "偏干 · 屏障偏弱",
			concerns: ["干燥起皮", "换季容易紧绷"],
			summary: "角质层含水量偏低，换季容易紧绷。先把屏障修护好，再谈提亮；功效产品一次只加一种。",
		},
		memories: [
			{ id: "wyy-m1", type: "CONTEXT", subject: "护肤习惯", content: "平时是精简护肤，早上只有三步，周末会做一次补水面膜。", sourceType: "STAFFAPP", status: "ACTIVE", createdAt: isoAt(-20, 10) },
			{ id: "wyy-m2", type: "PREFERENCE", subject: "香型偏好", content: "不喜欢香味重的面霜，偏好无香或淡香。", sourceType: "AI", status: "NEEDS_REVIEW", createdAt: isoAt(0, 9) },
		],
		tasks: [
			{ id: "b1", taskType: "STORE_VISIT", title: "王艳今天可能到店", status: "PENDING", createdAt: isoAt(0, 8) },
		],
		itemcode: [
			{ kind: "售出", soldAt: isoAt(-3, 11, 20), productName: "葛林若 焕采透亮精华 30ml", dealerName: "拾光美肌·滨江店" },
		],
		contactLinked: true,
	},
	qc: {
		id: "qc",
		nickname: "钱初",
		phoneMasked: "137 **** 8842",
		phone: "13700008842",
		levelName: "钻致会员",
		pointsBalance: 3960,
		boundStoreName: "拾光美肌·滨江店",
		boundBeauticianName: "陈静",
		lastOrderAt: isoAt(-35, 15, 30),
		boundAt: "11 月 8 日",
		role: "expert",
		recentOrders: [
			{
				id: "o-qc-1",
				orderNo: "MC2026110815301",
				statusLabel: "已完成",
				paidFen: 136000,
				createdAt: isoAt(-35, 15, 30),
				itemSummary: "修护安瓶套组 × 2",
			},
		],
		coupons: [
			{ title: "到店护理 · 修护安瓶护理 60 分钟", statusLabel: "待使用", storeName: "拾光美肌·滨江店", redeemedAt: null },
		],
		skinSummary: {
			reportDate: "11 月 8 日",
			skinType: "混合偏干",
			concerns: ["T 区出油", "换季紧绷"],
			summary: "T 区偏油、两颊偏干，屏障状态一般。建议安瓶套组按周期使用，配合到店护理。",
		},
		memories: [
			{ id: "qc-m1", type: "HISTORY", subject: "常购产品", content: "常买修护安瓶套组和到店护理套组，累计消费 ¥2,560。", sourceType: "STAFFAPP", status: "ACTIVE", createdAt: isoAt(-35, 16) },
		],
		tasks: [
			{ id: "b2", taskType: "REPURCHASE", title: "钱初一个多月没来了", status: "PENDING", createdAt: isoAt(0, 8) },
		],
		itemcode: [
			{ kind: "售出", soldAt: isoAt(-35, 15, 30), productName: "修护安瓶套组", dealerName: "拾光美肌·滨江店" },
		],
		contactLinked: true,
	},
	xt: {
		id: "xt",
		nickname: "许棠",
		phoneMasked: "150 **** 3390",
		phone: "15000003390",
		levelName: "润活会员",
		pointsBalance: 1210,
		boundStoreName: "拾光美肌·滨江店",
		boundBeauticianName: "陈静",
		lastOrderAt: isoAt(-5, 19, 10),
		boundAt: "11 月 19 日",
		role: "expert",
		recentOrders: [
			{
				id: "o-xt-1",
				orderNo: "MC2026111919100",
				statusLabel: "已完成",
				paidFen: 45600,
				createdAt: isoAt(-5, 19, 10),
				itemSummary: "焕亮精华 × 1",
			},
		],
		coupons: [
			{ title: "到店体验 · 舒缓补水护理 45 分钟", statusLabel: "已使用", storeName: "拾光美肌·滨江店", redeemedAt: isoAt(-5, 18, 0) },
		],
		skinSummary: {
			reportDate: "11 月 19 日",
			skinType: "敏感偏干",
			concerns: ["换季泛红"],
			summary: "换季容易泛红，首次使用功效类精华建议隔天晚上用一次，白天做好防晒。",
		},
		memories: [
			{ id: "xt-m1", type: "PREFERENCE", subject: "肌肤状态", content: "换季时皮肤容易泛红。", sourceType: "STAFFAPP", status: "ACTIVE", createdAt: isoAt(-5, 18, 30) },
		],
		tasks: [
			{ id: "b3", taskType: "AFTER", title: "许棠上周买了焕亮精华", status: "PENDING", createdAt: isoAt(0, 8) },
		],
		itemcode: [
			{ kind: "售出", soldAt: isoAt(-5, 19, 10), productName: "焕亮精华", dealerName: "拾光美肌·滨江店" },
		],
		contactLinked: true,
	},
};

const GUIDE_CUSTOMER_SEEDS: Array<{
	id: string;
	name: string;
	level: string;
	phone: string;
	points: number;
	lastDays: number;
	staff: string;
	note: string;
	externalUserId?: string;
}> = [
	{ id: "g1", name: "李姐", level: "钻致会员", phone: "139 **** 3027", points: 2640, lastDays: 45, staff: "周敏", note: "45 天前买了屏障修护精华 × 2，按每天 2 泵算，这周用完", externalUserId: "wm_li_jie_demo_001" },
	{ id: "g2", name: "王姐", level: "润活会员", phone: "136 **** 7715", points: 980, lastDays: 12, staff: "周敏", note: "12 天前买了菁萃面霜 × 1；朋友是敏感肌" },
	{ id: "g3", name: "张阿姨", level: "钻致会员", phone: "135 **** 6048", points: 4120, lastDays: 9, staff: "周敏", note: "后天生日，偏爱身体护理线" },
	{ id: "g4", name: "陈女士", level: "润活会员", phone: "158 **** 2210", points: 300, lastDays: 3, staff: "周敏", note: "3 天前买了舒缓乳液 × 1，首次购买" },
	{ id: "g5", name: "赵先生", level: "润活会员", phone: "186 **** 9033", points: 760, lastDays: 45, staff: "周敏", note: "45 天前买了舒缓乳液 × 1，偏好清爽质地" },
	{ id: "zyy", name: "郑一一", level: "润活会员", phone: "133 **** 5521", points: 1530, lastDays: 18, staff: "陈立", note: "11 月 25 日到店，偏好温和护肤" },
	{ id: "gy", name: "高圆", level: "钻致会员", phone: "188 **** 4417", points: 2880, lastDays: 30, staff: "陈立", note: "11 月 6 日到店，关注抗初老" },
];

for (const seed of GUIDE_CUSTOMER_SEEDS) {
	const rawPhone = seed.phone.replace(/\s|\*/g, "");
	CUSTOMER_BASE[seed.id] = {
		id: seed.id,
		nickname: seed.name,
		phoneMasked: seed.phone,
		phone: rawPhone.padEnd(11, "0").slice(0, 11),
		levelName: seed.level,
		pointsBalance: seed.points,
		boundStoreName: "清本美业·西湖店",
		boundBeauticianName: seed.staff,
		lastOrderAt: isoAt(-seed.lastDays, 15, 0),
		boundAt: `${seed.lastDays} 天前`,
		role: "guide",
		externalUserId: seed.externalUserId || null,
		recentOrders: [
			{
				id: `o-${seed.id}-1`,
				orderNo: `MC2026${seed.id.toUpperCase()}01`,
				statusLabel: "已完成",
				paidFen: 39800 + seed.points,
				createdAt: isoAt(-seed.lastDays, 15, 0),
				itemSummary: "屏障修护精华 × 1",
			},
		],
		coupons: [
			{ title: "到店体验 · 屏障修护护理 60 分钟", statusLabel: "待使用", storeName: "清本美业·西湖店", redeemedAt: null },
		],
		skinSummary: {
			reportDate: `${seed.lastDays} 天前`,
			skinType: "偏干",
			concerns: ["换季紧绷"],
			summary: "角质层偏干，换季需要加强保湿与屏障护理。",
		},
		memories: [
			{ id: `${seed.id}-m1`, type: "CONTEXT", subject: "回访要点", content: seed.note, sourceType: "STAFFAPP", status: "ACTIVE", createdAt: isoAt(-seed.lastDays, 16) },
		],
		tasks: [],
		itemcode: [
			{ kind: "售出", soldAt: isoAt(-seed.lastDays, 15, 0), productName: "屏障修护精华", dealerName: "清本美业·西湖店" },
		],
		contactLinked: true,
	};
}

export function customerBase(id: string) {
	return CUSTOMER_BASE[id] || null;
}

/** 当前角色可见的顾客列表 id */
export function customerIdsForRole(role: string): string[] {
	if (role === "expert") return ["wyy", "qc", "xt"];
	if (role === "guide") return ["g1", "g2", "g3", "g4", "g5"];
	if (role === "manager") return ["g1", "g2", "g3", "g4", "g5", "zyy", "gy"];
	return [];
}

// ============================================
// 积分、到店单、口述业绩
// ============================================

export const POINTS_LEDGER = [
	{ id: "p1", type: "EARN", amount: 120, balanceAfter: 1260, sourceType: "一物一码核销", sourceId: "c1", createdAt: isoAt(-1, 16, 20) },
	{ id: "p2", type: "EARN", amount: 180, balanceAfter: 1140, sourceType: "激活入账", sourceId: "c2", createdAt: isoAt(-3, 11, 5) },
	{ id: "p3", type: "REDEEM", amount: -149, balanceAfter: 960, sourceType: "礼品兑换", sourceId: "r1", createdAt: isoAt(-6, 13, 40) },
	{ id: "p4", type: "EARN", amount: 120, balanceAfter: 1109, sourceType: "一物一码核销", sourceId: "c3", createdAt: isoAt(-8, 18, 22) },
	{ id: "p5", type: "EARN", amount: 40, balanceAfter: 989, sourceType: "码校验", sourceId: "c4", createdAt: isoAt(-10, 10, 12) },
	{ id: "p6", type: "IMPORT", amount: 949, balanceAfter: 949, sourceType: "存量导入", sourceId: "c5", createdAt: isoAt(-11, 9, 0) },
];

export const POINTS_BASE = {
	balance: 1260,
	totalEarned: 3480,
	hasAccount: true,
	accounts: [
		{ identityType: "EXPERT", identityExtId: 1, name: "陈静", brandId: 1, balance: 1260, totalEarned: 3480 },
	],
};

export const VISIT_ORDER = {
	orderId: "MV20261211002",
	orderNo: "MV20261211002",
	orderStatus: "PAID",
	couponStatus: "ISSUED",
	productName: "到店体验 · 屏障修护护理 60 分钟",
	customerNickname: "王艳",
	store: { id: "1", name: "拾光美肌·滨江店" },
	expireAt: isoAt(20, 23, 59),
	originalAmountFen: 3980,
	discountFen: 3980,
	canFulfill: true,
};

export const PERF_DRAFT = {
	draft: {
		codeValue: "LF26121000731",
		productName: "菁萃面霜",
		quantity: 2,
		customerName: "王姐",
		note: "",
	},
	missing: [],
	issues: [],
	degraded: false,
};

// ============================================
// 美导巡店总览（经销商/总部看板）
// ============================================

export const GUIDES = [
	{ guideExtId: 101, name: "周敏", guideCode: "G101", phoneTail: "3316", status: 1, ownerType: "DEALER", dealerId: 2, dealerName: "杭州区域", storeIds: [3, 1], active: true },
	{ guideExtId: 102, name: "王倩", guideCode: "G102", phoneTail: "2089", status: 1, ownerType: "DEALER", dealerId: 2, dealerName: "杭州区域", storeIds: [3], active: true },
	{ guideExtId: 103, name: "李婷", guideCode: "G103", phoneTail: "5412", status: 1, ownerType: "DEALER", dealerId: 2, dealerName: "杭州区域", storeIds: [3], active: false },
	{ guideExtId: 104, name: "许诺", guideCode: "G104", phoneTail: "7730", status: 1, ownerType: "DEALER", dealerId: 2, dealerName: "杭州区域", storeIds: [5], active: true },
	{ guideExtId: 105, name: "吴芳", guideCode: "G105", phoneTail: "6651", status: 1, ownerType: "DEALER", dealerId: 2, dealerName: "杭州区域", storeIds: [2], active: true },
];

/** 基础巡店记录：guideExtId -> storeId -> 最近到店时间（无 = 未到店） */
export const GUIDE_VISITS_BASE: Record<number, Record<number, string>> = {
	101: { 3: isoAt(0, 9, 20), 1: isoAt(-2, 15, 0) },
	102: { 3: isoAt(-1, 14, 0) },
	103: {},
	104: { 5: isoAt(-4, 11, 0) },
	105: { 2: isoAt(-3, 16, 0) },
};

// ============================================
// 问小芬预设回复（按角色）
// ============================================

export const CHAT_FLOWS: Record<string, Array<{ match: string[]; text: string; card?: any; actionKey?: string; actionLabel?: string }>> = {
	hq: [
		{
			match: ["大盘", "全国", "怎么样"],
			text: "今天全国合作门店 5 家，活跃美导 4 人，美导到店率 80%（4/5 店已有到访），1 家门店待改善（芸之美·星光店 44 分）。杭州区域整体平稳，星光店仍需重点跟进。",
			card: {
				type: "metrics",
				title: "全国大盘",
				items: [
					{ value: "5", label: "合作门店" },
					{ value: "4", label: "活跃美导" },
					{ value: "80%", label: "美导到店率" },
					{ value: "1", label: "门店待改善" },
				],
			},
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
		{
			match: ["关注", "门店", "改善"],
			text: "最需要关注的是芸之美·星光店：综合分 44，分档「待改善」，员工扫码数和任务完成率都偏低。",
			card: {
				type: "list",
				title: "待改善门店",
				rows: [
					["芸之美·星光店", "44 分 · 待改善"],
					["清本美业·西湖店", "71 分 · 中"],
				],
			},
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
		{
			match: ["待办", "任务"],
			text: "今天总部有 4 项待办：跨区扫码预警核查、回访积压督办、换季保湿专题派发、礼盒库存关注。",
			card: {
				type: "list",
				rows: [
					["跨区扫码预警", "待核查"],
					["回访积压", "3 个辖区超标"],
					["换季保湿专题", "待派发"],
				],
			},
			actionKey: "go_task_list",
			actionLabel: "看任务",
		},
	],
	dealer: [
		{
			match: ["关注", "哪家店", "改善"],
			text: "芸之美·星光店最需要关注：综合分 44，分档「待改善」，回访积压连续 6 天排第一。拾光美肌·滨江店贡献最高，但屏障修护精华已低于安全库存。",
			card: {
				type: "list",
				title: "辖区门店健康",
				rows: [
					["拾光美肌·滨江店", "90 分 · 优"],
					["润色肌研·城西店", "86 分 · 优"],
					["慕颜护肤·万象城店", "83 分 · 优"],
					["清本美业·西湖店", "71 分 · 中"],
					["芸之美·星光店", "44 分 · 待改善"],
				],
			},
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
		{
			match: ["自动确认", "在途", "流转单"],
			text: "辖区有 2 单货明天 18:00 会被自动确认收货，西湖店和滨江店都还没验货。",
			card: {
				type: "list",
				rows: [
					["清本美业·西湖店", "4 箱 · 明天 18:00"],
					["拾光美肌·滨江店", "2 箱 · 明天 18:00"],
				],
			},
			actionKey: "go_task_list",
			actionLabel: "看任务",
		},
		{
			match: ["卖了多少", "销售", "业绩"],
			text: "辖区 11 月销售 36.6 万，共 5 家门店，比 10 月多 6.2%；11 月分账 ¥54,960。",
			card: {
				type: "metrics",
				title: "辖区数据",
				items: [
					{ value: "36.6 万", label: "11 月辖区销售", delta: "+6.2%" },
					{ value: "5", label: "绑定门店" },
					{ value: "¥54,960", label: "11 月分账" },
				],
			},
			actionKey: "go_guide_list",
			actionLabel: "看美导下辖",
		},
	],
	guide: [
		{
			match: ["卖了多少", "业绩", "登记"],
			text: "本月您登记了 ¥12,860，共 38 笔，在店里排第 2，比上个月多了 18.4%。",
			card: {
				type: "metrics",
				items: [
					{ value: "¥12,860", label: "本月登记业绩", delta: "+18.4%" },
					{ value: "38", label: "登记笔数" },
					{ value: "第 2", label: "门店排名" },
				],
			},
			actionKey: "go_performance",
			actionLabel: "去登记业绩",
		},
		{
			match: ["跟进", "回访谁", "今天"],
			text: "今天有 4 位要跟进。最该先联系李姐：她的精华这周用完，正是提复购的时候。",
			card: {
				type: "list",
				rows: [
					["李姐", "复购提醒 · 今天"],
					["王姐", "回访 · 今天"],
					["张阿姨", "生日关怀 · 今天"],
				],
			},
			actionKey: "go_task_list",
			actionLabel: "看任务",
		},
		{
			match: ["30 天", "没来", "建回访"],
			text: "找到 12 位 30 天没来的老客。体验模式不会真的建任务，可以到任务页查看已有回访安排。",
			card: {
				type: "list",
				rows: [
					["李姐", "45 天未到店"],
					["赵先生", "45 天未到店"],
				],
			},
			actionKey: "go_task_list",
			actionLabel: "看任务",
		},
	],
	manager: [
		{
			match: ["逾期", "任务", "谁"],
			text: "2 位员工手上有 5 条逾期回访，小王最多，有 3 条；她昨天休息，今天明早先提醒她。",
			card: {
				type: "list",
				rows: [
					["王倩（小王）", "逾期 3 条"],
					["李婷（小李）", "逾期 2 条"],
				],
			},
			actionKey: "go_task_list",
			actionLabel: "看任务",
		},
		{
			match: ["改善", "门店健康", "哪一项"],
			text: "清本美业·西湖店综合分 71 分（中）。引流 62 分、到店 68 分是相对薄弱的维度，任务完成率 64%。",
			card: {
				type: "list",
				title: "五维概览",
				rows: [
					["引流", "62 分"],
					["到店", "68 分"],
					["业绩", "74 分"],
					["团队", "70 分"],
					["顾客", "80 分"],
				],
			},
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
		{
			match: ["卖了多少", "销售", "业绩"],
			text: "本店 11 月卖了 ¥68,200，比 10 月多 4.8%，在辖区 5 家门店里排第 3。",
			card: {
				type: "metrics",
				items: [
					{ value: "¥68,200", label: "11 月本店销售", delta: "+4.8%" },
					{ value: "5 家", label: "辖区门店", delta: "排第 3" },
					{ value: "128", label: "本店会员" },
				],
			},
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
	],
	expert: [
		{
			match: ["回访谁", "先回访", "今天"],
			text: "今天有 3 位要回访。先准备王艳：她昨天测肤后领了到店券，今天可能到店，护理位和记录先备好。",
			card: {
				type: "list",
				rows: [
					["王艳", "到店接待 · 今天"],
					["钱初", "复购提醒 · 今天"],
					["许棠", "售后回访 · 今天"],
				],
			},
			actionKey: "go_customer_list",
			actionLabel: "我的顾客",
		},
		{
			match: ["积分"],
			text: "您的销售积分余额是 1,260，累计获得 3,480。每一笔入账在「我的积分」里都能查到来源。",
			card: {
				type: "metrics",
				items: [
					{ value: "1,260", label: "销售积分余额", delta: "累计 3,480" },
					{ value: "+120", label: "最近一笔入账", delta: "一物一码核销" },
					{ value: "-149", label: "最近一笔兑换", delta: "礼品兑换" },
				],
			},
			actionKey: "go_points",
			actionLabel: "去我的积分",
		},
		{
			match: ["王艳", "最近"],
			text: "王艳昨天来店里做了 AI 测肤，偏干、屏障偏弱，当场领了一张到店体验券，还没使用。这个月到店 3 次。",
			card: {
				type: "list",
				rows: [
					["昨天", "AI 测肤 · 偏干、屏障偏弱"],
					["已领", "到店体验券 · 待使用"],
					["本月", "到店 3 次 · 昨天商城下单"],
				],
			},
			actionKey: "go_customer_wyy",
			actionLabel: "打开王艳的档案",
		},
	],
};

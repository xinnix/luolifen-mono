import { demo } from "./store";
import { getExperiencePersona, experience } from "./state";
import * as F from "./fixtures";
import {
	defaultResultOptions,
	inferTaskCategory,
	maskPhone,
	normalizeTaskCategory,
	statusAfterResult,
	type TaskCategory,
} from "/@/utils/task-detail";
import {
	mockSettlementList,
	mockSettlementLedgers,
	mockSettlementDetail,
	mockSettlementSubmitInvoice,
} from "../settlement";

/**
 * 体验模式本地请求分发器（动态 import，仅体验态加载）。
 *
 * 两个入口：
 * - experienceMallRequest：接管 mall.ts 的 mallRequest（返回 meiliclub 同构原始响应）
 * - experienceLegacyRequest：接管 request.ts / staff-guide / staff-bx 旧接口
 * - experienceChatSync / experienceChatStream：接管问小芬
 *
 * 所有函数都是纯本地计算，绝不调用 uni.request / fetch / wx.request。
 */

function ok<T>(data: T) {
	return { success: true, data };
}

function unsupported(message = "体验模式：该功能暂未包含"): never {
	const err: any = new Error(message);
	err.code = "EXPERIENCE_UNSUPPORTED";
	err.statusCode = 0;
	throw err;
}

function currentRole(): string {
	return experience.role || "expert";
}

function currentPersona() {
	return getExperiencePersona(currentRole()) || getExperiencePersona("expert")!;
}

function splitPath(path: string): { pathname: string; query: Record<string, string> } {
	const raw = String(path || "");
	const [pathname, qs = ""] = raw.split("?");
	const query: Record<string, string> = {};
	for (const part of qs.split("&")) {
		if (!part) continue;
		const [k, v = ""] = part.split("=");
		try {
			query[decodeURIComponent(k)] = decodeURIComponent(v);
		} catch (e) {
			query[k] = v;
		}
	}
	return { pathname, query };
}

function taskBaseList(role: string): { pending: F.TaskFixture[]; done: F.TaskFixture[] } {
	const data = F.ROLE_DATA[role] || F.ROLE_DATA.expert;
	return { pending: data.tasks, done: data.doneTasks };
}

function fixtureCategory(t: F.TaskFixture): TaskCategory {
	const explicit = normalizeTaskCategory(t.category);
	if (explicit) return explicit;
	// 体验 fixtures 没有显式 category 时按 kind/taskType/actionKey 推导，
	// 只传结构字段，避免把 manage/material 的演示话术误判成顾客任务
	return inferTaskCategory({
		kind: t.kind,
		taskType: t.taskType,
		actionKey: t.actionKey,
		customerId: t.customerId,
	});
}

/** 体验 fixtures 的货物类任务补一个语义 actionKey，演示「去处理」跳转 */
function fixtureActionKey(t: F.TaskFixture): string {
	if (t.actionKey) return t.actionKey;
	const kind = String(t.kind || "").toLowerCase();
	if (kind === "receive" || kind === "receive_pending" || kind === "receive_auto_soon") {
		return "go_transfer";
	}
	if (kind === "exception" || kind === "receipt_abnormal") return "go_exception";
	if (kind === "stock" || kind === "stock_warning") return "go_stock";
	if (kind === "audit" || kind === "stock_mixed_check") return "go_exception";
	return "";
}

function wireTask(t: F.TaskFixture, baseStatus: "PENDING" | "DONE") {
	const over = demo.tasks[t.id];
	const status = over?.status || baseStatus;
	const outcome = over?.outcome || null;
	const category = fixtureCategory(t);
	const rows = (t.rows || []).map(([label, value]) => ({ label, value }));
	const persona = currentPersona();
	const isSelf = persona?.scope === "SELF";
	const actionKey = fixtureActionKey(t);
	return {
		id: t.id,
		kind: t.kind,
		title: t.title,
		sub: t.sub,
		dueAt: over?.dueAt || t.dueAt,
		dueKind: t.dueKind,
		status,
		outcome,
		actionKey,
		subjectType: "",
		sourceType: "",
		priority: null,
		// 任务详情契约字段（normalizeTaskDetail 读取）
		category,
		points: t.points,
		script: t.script,
		alt: t.alt,
		rows,
		tip: t.tip,
		phone: t.phone,
		phoneMasked: t.phone ? maskPhone(t.phone) : null,
		customerName: category === "CUSTOMER" ? t.title : null,
		next: t.next,
		canUrge: !!t.canUrge,
		allowedActions: {
			complete: true,
			reschedule: !isSelf,
			urge: !isSelf && !!t.canUrge,
			script: category === "CUSTOMER",
			dial: category === "CUSTOMER" && !!t.phone,
			chat: category === "CUSTOMER" && !!t.externalUserId,
		},
		resultOptions: defaultResultOptions(category),
		userId: t.customerId || "",
		taskType: t.taskType || "",
		externalUserId: t.externalUserId || "",
		payload: {
			codeValue: t.codeValue || "",
			expiryDate: t.expiryDate || "",
			// 详情初始话术按 suggestActive 取激活版本（与 meiliclub 契约一致）
			suggestText: t.script || "",
			suggestAlt: t.alt || "",
			suggestActive: demo.scripted[t.id] ? "alt" : "main",
		},
	};
}

function findTask(id: string): { task: F.TaskFixture; baseStatus: "PENDING" | "DONE" } | null {
	const role = currentRole();
	const { pending, done } = taskBaseList(role);
	const p = pending.find((t) => t.id === id);
	if (p) return { task: p, baseStatus: "PENDING" };
	const d = done.find((t) => t.id === id);
	if (d) return { task: d, baseStatus: "DONE" };
	// 跨角色兜底：允许任务详情深链打开任意体验任务
	for (const key of Object.keys(F.ROLE_DATA)) {
		const rd = F.ROLE_DATA[key];
		const rp = rd.tasks.find((t) => t.id === id);
		if (rp) return { task: rp, baseStatus: "PENDING" };
		const rdn = rd.doneTasks.find((t) => t.id === id);
		if (rdn) return { task: rdn, baseStatus: "DONE" };
	}
	return null;
}

// ============================================
// 健康度
// ============================================

function healthPayload(days: number) {
	const persona = currentPersona();
	const scope =
		persona.key === "hq"
			? "HQ"
			: persona.key === "dealer"
				? "DEALER"
				: persona.key === "manager"
					? "STORE"
					: "SELF";
	const items: any[] = [];
	if (scope !== "SELF") {
		const stores =
			scope === "STORE" ? F.STORES.filter((s) => s.id === 3) : F.STORES.slice();
		const span = Math.min(Math.max(days || 1, 1), 30);
		for (let i = 0; i < span; i++) {
			const offset = -i;
			for (const store of stores) {
				items.push(F.buildHealthItem(store, offset));
			}
		}
	}
	return { scope, dataDate: F.TODAY, items };
}

// ============================================
// 美导巡店总览
// ============================================

function guideStoreIds(guideExtId: number): number[] {
	const g = F.GUIDES.find((x) => x.guideExtId === guideExtId);
	if (!g) return [];
	return (demo.guideStores[guideExtId] ?? g.storeIds).slice();
}

function visitTimeOf(guideExtId: number, storeId: number): string | null {
	const added = demo.visits[storeId];
	if (added && guideStoreIds(guideExtId).includes(storeId)) return added;
	const base = F.GUIDE_VISITS_BASE[guideExtId]?.[storeId];
	return base || null;
}

function withinDays(iso: string | null, days: number): boolean {
	if (!iso) return false;
	const t = new Date(iso).getTime();
	if (Number.isNaN(t)) return false;
	return Date.now() - t <= days * 86400 * 1000;
}

function wireGuide(g: (typeof F.GUIDES)[number], days: number) {
	const ids = guideStoreIds(g.guideExtId);
	let visited = 0;
	let last: string | null = null;
	for (const sid of ids) {
		const t = visitTimeOf(g.guideExtId, sid);
		if (withinDays(t, days)) visited += 1;
		if (t && (!last || new Date(t).getTime() > new Date(last).getTime())) last = t;
	}
	return {
		guideExtId: g.guideExtId,
		name: g.name,
		guideCode: g.guideCode,
		phoneTail: g.phoneTail,
		status: g.status,
		ownerType: g.ownerType,
		dealerId: g.dealerId,
		dealerName: g.dealerName,
		storeCount: ids.length,
		visitedStoreCount: visited,
		visitRate: ids.length ? Math.round((visited / ids.length) * 100) / 100 : null,
		lastVisitAt: last,
	};
}

function wireStore(store: F.StoreFixture, days: number, guideFilter?: number[]) {
	const guideIds =
		guideFilter ??
		F.GUIDES.filter((g) => guideStoreIds(g.guideExtId).includes(store.id)).map(
			(g) => g.guideExtId
		);
	const guides = guideIds
		.map((gid) => F.GUIDES.find((g) => g.guideExtId === gid))
		.filter((g): g is (typeof F.GUIDES)[number] => !!g);
	const managingGuides = guides.map((g) => {
		const t = visitTimeOf(g.guideExtId, store.id);
		return {
			guideExtId: g.guideExtId,
			name: g.name,
			ownerType: g.ownerType,
			visited: withinDays(t, days),
			lastVisitAt: t,
		};
	});
	let last: string | null = null;
	const visitCount = managingGuides.filter((m) => {
		if (m.lastVisitAt && (!last || new Date(m.lastVisitAt).getTime() > new Date(last).getTime())) {
			last = m.lastVisitAt;
		}
		return !!m.lastVisitAt;
	}).length;
	return {
		storeExternalId: store.id,
		storeName: store.name,
		dealerId: store.dealerId,
		dealerName: store.dealerName,
		health: { totalScore: store.score, grade: F.gradeOf(store.score) },
		managingGuides,
		visitCount,
		visited: managingGuides.some((m) => m.visited),
		lastVisitAt: last,
	};
}

function buildGuideStores(days: number) {
	const persona = currentPersona();
	if (persona.key !== "hq" && persona.key !== "dealer") {
		unsupported("体验模式：当前角色不含美导看板");
	}
	const span = Math.min(Math.max(days || 30, 1), 90);
	const guides = F.GUIDES.map((g) => wireGuide(g, span));
	const stores = F.STORES.map((s) => wireStore(s, span));
	const visitedStoreCount = stores.filter((s) => s.visited).length;
	const redStoreCount = stores.filter((s) => s.health.grade === "RED").length;
	return {
		scope: persona.key === "hq" ? "HQ" : "DEALER",
		days: span,
		dataDate: F.TODAY,
		healthDate: F.TODAY,
		summary: {
			guideCount: guides.length,
			activeGuideCount: F.GUIDES.filter((g) => g.active).length,
			visitRate: stores.length ? Math.round((visitedStoreCount / stores.length) * 100) / 100 : null,
			visitedStoreCount,
			boundStoreCount: F.STORES.length,
			storeCount: stores.length,
			redStoreCount,
		},
		guides,
		stores,
	};
}

function buildGuideDetail(guideExtId: number, days: number) {
	const guidesPayload = buildGuideStores(days);
	const g = F.GUIDES.find((x) => x.guideExtId === guideExtId);
	if (!g) return null;
	const detail = guidesPayload.guides.find((x) => x.guideExtId === guideExtId);
	if (!detail) return null;
	const ids = guideStoreIds(guideExtId);
	const stores = ids
		.map((sid) => F.storeById(sid))
		.filter((s): s is F.StoreFixture => !!s)
		.map((s) => wireStore(s, days, [guideExtId]));
	return {
		scope: guidesPayload.scope,
		days: guidesPayload.days,
		dataDate: F.TODAY,
		guide: detail,
		stores,
	};
}

// ============================================
// 顾客
// ============================================

function wireCustomer(base: any) {
	return {
		id: base.id,
		nickname: base.nickname,
		phoneMasked: base.phoneMasked,
		levelName: base.levelName,
		pointsBalance: base.pointsBalance,
		boundStoreName: base.boundStoreName,
		boundBeauticianName: base.boundBeauticianName,
		lastOrderAt: base.lastOrderAt,
	};
}

function wireCustomerDetail(base: any, id: string) {
	const added = demo.memoriesAdded[id] || [];
	return {
		profile: { ...wireCustomer(base), boundAt: base.boundAt || null },
		recentOrders: base.recentOrders || [],
		coupons: base.coupons || [],
		skinSummary: base.skinSummary || null,
		memories: [...added, ...(base.memories || [])],
		tasks: base.tasks || [],
		itemcode: base.itemcode || null,
		contactLinked: base.contactLinked !== false,
		externalUserId: base.externalUserId || null,
	};
}

// ============================================
// 营销内容
// ============================================

const CONTENT_BASE_PUBLISHED: Record<string, { platforms: string[]; publishedAt: string }> = {
	c2: { platforms: ["xhs"], publishedAt: F.isoAt(-1, 12, 0) },
	c4: { platforms: ["fx"], publishedAt: F.isoAt(-8, 10, 0) },
};

const WIRE_TO_PLATFORM: Record<string, string> = {
	WECOM_MOMENT: "fx",
	XIAOHONGSHU: "xhs",
	DOUYIN: "dy",
};

function contentPlatforms(id: string): string[] {
	const added = demo.published[id] || [];
	const base = CONTENT_BASE_PUBLISHED[id]?.platforms || [];
	return Array.from(new Set([...base, ...added]));
}

function wireContent(c: F.ContentFixture) {
	const platforms = contentPlatforms(c.id);
	const status = platforms.length
		? "PUBLISHED"
		: Object.keys(demo.remixCache).some((k) => k.startsWith(c.id + ":"))
			? "REMIXED"
			: "ALLOCATED";
	return {
		id: c.id,
		title: c.title,
		brief: c.brief,
		channel: c.channel,
		contentType: c.contentType,
		dispatchedAt: c.dispatchedAt,
		receiptStatus: status,
		publishedPlatforms: platforms,
		publishedAt: platforms.length
			? demo.published[c.id]
				? new Date().toISOString()
				: CONTENT_BASE_PUBLISHED[c.id]?.publishedAt || c.dispatchedAt
			: "",
	};
}

// ============================================
// 资讯
// ============================================

function newsComments(n: F.NewsFixture) {
	const base = n.comments.map((c) => ({
		...c,
		myLiked: !!demo.commentLikes[c.id]?.liked,
		likes: demo.commentLikes[c.id]?.likesCount ?? c.likes,
	}));
	return [...base, ...(demo.commentsAdded[n.id] || [])];
}

function newsUnread(n: F.NewsFixture): boolean {
	if (demo.readAll) return false;
	if (demo.readNews[n.id]) return false;
	return !n.read;
}

function newsHtml(n: F.NewsFixture): string {
	const esc = (s: string) =>
		s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
	return n.body.map((p) => `<p>${esc(p)}</p>`).join("");
}

// ============================================
// 指标详情（体验模式数据速览下钻）
// ============================================

const METRIC_DETAIL_ROLES: Record<string, string[]> = {
	performance: ["guide"],
	visits: ["guide", "manager"],
	"store-sales": ["manager"],
	"low-stock": ["manager"],
	"today-sales": ["expert"],
};

function countVisitStatuses(records: F.VisitRecordFixture[]) {
	const counts = { all: records.length, done: 0, pending: 0, overdue: 0 };
	for (const r of records) counts[r.status] += 1;
	return counts;
}

function visitRateOf(done: number, total: number): number | null {
	return total > 0 ? Math.round((done / total) * 10000) / 10000 : null;
}

function visitMeta(counts: { done: number; all: number; pending: number; overdue: number }) {
	return [
		{ label: "已完成 / 应回访", value: `${counts.done} / ${counts.all}` },
		{ label: "待回访", value: `${counts.pending} 条` },
		{ label: "逾期", value: `${counts.overdue} 条` },
	];
}

function buildPerformanceDetail(period: "month" | "lastMonth") {
	const persona = currentPersona();
	const curFen = F.sumFen(F.PERFORMANCE_RECORDS.month);
	const prevFen = F.sumFen(F.PERFORMANCE_RECORDS.lastMonth);
	const deltaPct = prevFen
		? Math.round(((curFen - prevFen) / prevFen) * 1000) / 10
		: null;
	const deltaText = deltaPct == null ? "" : `${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}%`;
	const rows = F.PERFORMANCE_RECORDS[period];
	const totalAmountFen = F.sumFen(rows);
	const totalCount = rows.length;
	const periodLabel = period === "month" ? "本月" : "上月";
	return {
		type: "performance",
		title: "登记业绩",
		subtitle: `${persona.name} · ${persona.store} · ${periodLabel}口径`,
		period,
		periods: [
			{ key: "month", label: "本月" },
			{ key: "lastMonth", label: "上月" },
		],
		status: "all",
		summary: {
			value: F.formatYuanFen(totalAmountFen),
			label: `${periodLabel}登记业绩`,
			delta: period === "month" ? deltaText : "",
			tone: period === "month" && (deltaPct ?? 0) >= 0 ? "up" : "",
			meta: [{ label: "登记笔数", value: `${totalCount} 笔` }],
			caption:
				"口径：本月已登记并确认的业绩合计（含一物一码登记、口述登记与到店核销），按登记日期归属。",
		},
		performance: {
			records: rows.map((r) => ({ ...r })),
			totalAmountFen,
			totalCount,
		},
		note: "数据来源：体验模式演示世界，仅用于演示登记业绩口径。",
	};
}

function buildVisitsDetail(role: string, query: Record<string, string>) {
	const persona = currentPersona();
	const period = query.period === "week" ? "week" : "month";
	const status = ["done", "pending", "overdue"].includes(query.status) ? query.status : "all";
	const employee = (query.employee || "").trim();
	const periodLabel = period === "week" ? "本周" : "本月";
	const periods = [
		{ key: "week", label: "本周" },
		{ key: "month", label: "本月" },
	];
	const subtitle = `${persona.name} · ${persona.store} · ${periodLabel}口径`;
	const caption = `口径：回访完成率 = 已完成回访 ÷ 应回访（含待回访与逾期）；统计范围：${periodLabel}（周 = 近 7 天，月 = 近 28 天）。`;

	if (role === "manager") {
		if (employee && !F.MANAGER_VISIT_EMPLOYEES.includes(employee)) {
			unsupported("体验模式：没有找到该员工的回访数据");
		}
		const inPeriod = F.MANAGER_VISIT_RECORDS.filter((r) =>
			period === "week" ? r.daysAgo <= 6 : true
		);
		if (employee) {
			const empAll = inPeriod.filter((r) => r.employee === employee);
			const counts = countVisitStatuses(empAll);
			const rate = visitRateOf(counts.done, counts.all);
			const records = (status === "all" ? empAll : empAll.filter((r) => r.status === status)).map(
				(r) => ({ ...r })
			);
			return {
				type: "visits",
				title: `${employee} · 回访明细`,
				subtitle,
				period,
				periods,
				status,
				summary: {
					value: F.formatRatePercent(rate),
					label: `${employee} 回访完成率`,
					delta: counts.overdue > 0 ? `${counts.overdue} 条逾期` : "无逾期",
					tone: counts.overdue > 0 ? "down" : "up",
					meta: visitMeta(counts),
					caption,
				},
				visits: {
					scope: "self",
					employeeName: employee,
					rate,
					done: counts.done,
					total: counts.all,
					pending: counts.pending,
					overdue: counts.overdue,
					statusCounts: counts,
					records,
					employees: [],
				},
				note: "数据来源：体验模式演示世界，仅用于演示回访口径。",
			};
		}
		const counts = countVisitStatuses(inPeriod);
		const rate = visitRateOf(counts.done, counts.all);
		const employees = F.MANAGER_VISIT_EMPLOYEES.map((name) => {
			const empAll = inPeriod.filter((r) => r.employee === name);
			const c = countVisitStatuses(empAll);
			return {
				name,
				sub: "美导",
				total: c.all,
				done: c.done,
				pending: c.pending,
				overdue: c.overdue,
				rate: visitRateOf(c.done, c.all),
				statusCounts: c,
			};
		});
		return {
			type: "visits",
			title: "回访完成率 · 员工",
			subtitle,
			period,
			periods,
			status,
			summary: {
				value: F.formatRatePercent(rate),
				label: "本店回访完成率",
				delta: `${counts.overdue} 条逾期`,
				tone: counts.overdue > 0 ? "down" : "up",
				meta: visitMeta(counts),
				caption,
			},
			visits: {
				scope: "team",
				employeeName: "",
				rate,
				done: counts.done,
				total: counts.all,
				pending: counts.pending,
				overdue: counts.overdue,
				statusCounts: counts,
				records: [],
				employees,
			},
			note: "数据来源：体验模式演示世界，仅用于演示回访口径。",
		};
	}

	// 美导：个人回访记录
	const inPeriod = F.GUIDE_VISIT_RECORDS.filter((r) =>
		period === "week" ? r.daysAgo <= 6 : true
	);
	const counts = countVisitStatuses(inPeriod);
	const rate = visitRateOf(counts.done, counts.all);
	const records = (status === "all" ? inPeriod : inPeriod.filter((r) => r.status === status)).map(
		(r) => ({ ...r })
	);
	return {
		type: "visits",
		title: "回访完成率",
		subtitle,
		period,
		periods,
		status,
		summary: {
			value: F.formatRatePercent(rate),
			label: "回访完成率",
			delta: counts.overdue > 0 ? `${counts.overdue} 条逾期` : `${counts.pending} 条待回访`,
			tone: counts.overdue > 0 ? "down" : "up",
			meta: visitMeta(counts),
			caption,
		},
		visits: {
			scope: "self",
			employeeName: persona.name,
			rate,
			done: counts.done,
			total: counts.all,
			pending: counts.pending,
			overdue: counts.overdue,
			statusCounts: counts,
			records,
			employees: [],
		},
		note: "数据来源：体验模式演示世界，仅用于演示回访口径。",
	};
}

function buildStoreSalesDetail() {
	const persona = currentPersona();
	const totalFen = F.sumFen(F.STORE_SALES_EMPLOYEES);
	const prevFen = F.STORE_SALES_PREV_FEN;
	const deltaPct = prevFen
		? Math.round(((totalFen - prevFen) / prevFen) * 1000) / 10
		: 0;
	const employees = [...F.STORE_SALES_EMPLOYEES]
		.sort((a, b) => b.amountFen - a.amountFen)
		.map((e) => ({
			...e,
			sharePct: totalFen ? Math.round((e.amountFen / totalFen) * 1000) / 10 : 0,
		}));
	const products = [...F.STORE_SALES_PRODUCTS].sort((a, b) => b.amountFen - a.amountFen);
	const trend = F.buildStoreSalesTrend();
	return {
		type: "store-sales",
		title: "本店销售",
		subtitle: `${persona.name} · ${persona.store} · 11 月口径`,
		period: "month",
		periods: [],
		status: "all",
		summary: {
			value: F.formatYuanFen(totalFen),
			label: "11 月本店销售",
			delta: `+${deltaPct.toFixed(1)}%`,
			tone: "up",
			meta: [
				{
					label: "辖区排名",
					value: `第 ${F.STORE_SALES_RANK} 名 / ${F.STORE_SALES_STORE_COUNT} 家`,
				},
				{ label: "本店会员", value: "128 位" },
			],
			caption:
				"口径：11 月 1 日—11 月 30 日已支付订单金额（含到店核销），不含退款；排名按辖区 5 家门店同口径。",
		},
		storeSales: {
			storeName: persona.store,
			amountFen: totalFen,
			prevAmountFen: prevFen,
			deltaPct,
			rank: F.STORE_SALES_RANK,
			storeCount: F.STORE_SALES_STORE_COUNT,
			employees,
			products,
			trend,
			recent: F.STORE_SALES_RECENT.map((r) => ({ ...r })),
		},
		note: "数据来源：体验模式演示世界，仅用于演示门店销售口径。",
	};
}

function buildLowStockDetail() {
	const persona = currentPersona();
	const products = F.LOW_STOCK_PRODUCTS.map((p) => ({
		...p,
		daysLeft: Math.max(1, Math.round(p.stock / (p.sales30 / 30))),
	}));
	const first = products[0];
	return {
		type: "low-stock",
		title: "低库存品种",
		subtitle: `${persona.name} · ${persona.store} · 本店口径`,
		period: "now",
		periods: [],
		status: "all",
		summary: {
			value: String(products.length),
			label: "低库存品种",
			delta: first ? `${first.name} 剩 ${first.stock} ${first.unit}` : "",
			tone: "down",
			meta: [
				{
					label: "最紧急",
					value: first ? `${first.name} · 剩 ${first.stock} ${first.unit}` : "—",
				},
				{ label: "安全线", value: `低于安全线 ${products.length} 项` },
			],
			caption:
				"口径：当前库存低于安全线的在售品种；剩余可售天数 = 当前库存 ÷ 近 30 天日均销量。",
		},
		lowStock: {
			count: products.length,
			products,
		},
		note: "数据来源：体验模式演示世界，仅用于演示低库存口径。",
	};
}

function buildTodaySalesDetail() {
	const persona = currentPersona();
	const records = F.TODAY_SALES_RECORDS.map((r) => ({ ...r }));
	const totalAmountFen = F.sumFen(records);
	const totalQuantity = records.reduce((sum, r) => sum + r.quantity, 0);
	const avgOrderFen = records.length ? Math.round(totalAmountFen / records.length) : 0;
	return {
		type: "today-sales",
		title: "本店今日售出",
		subtitle: `${persona.name} · ${persona.store} · 今日口径`,
		period: "today",
		periods: [],
		status: "all",
		summary: {
			value: F.formatYuanFen(totalAmountFen),
			label: "本店今日售出",
			delta: `${totalQuantity} 件`,
			tone: "",
			meta: [
				{ label: "售出件数", value: `${totalQuantity} 件` },
				{ label: "客单价", value: F.formatYuanFen(avgOrderFen) },
			],
			caption:
				"口径：本店今日已完成支付的零售订单（含到店核销），客单价 = 今日售出金额 ÷ 订单数。",
		},
		todaySales: {
			records,
			totalAmountFen,
			totalQuantity,
			avgOrderFen,
		},
		note: "数据来源：体验模式演示世界，仅用于演示今日售出口径。",
	};
}

function buildMetricDetail(role: string, query: Record<string, string>) {
	const type = (query.type || "").trim();
	const allowed = METRIC_DETAIL_ROLES[type];
	if (!allowed) unsupported(`体验模式：不支持该指标详情（${type || "空"}）`);
	if (!allowed.includes(role)) unsupported(`体验模式：当前角色不支持查看该指标（${type}）`);
	if (type === "performance") {
		return buildPerformanceDetail(query.period === "lastMonth" ? "lastMonth" : "month");
	}
	if (type === "visits") return buildVisitsDetail(role, query);
	if (type === "store-sales") return buildStoreSalesDetail();
	if (type === "low-stock") return buildLowStockDetail();
	return buildTodaySalesDetail();
}

// ============================================
// 商城接口路由
// ============================================

export async function experienceMallRequest(
	path: string,
	data?: any,
	method = "GET"
): Promise<any> {
	const { pathname, query } = splitPath(path);
	const m = String(method || "GET").toUpperCase();
	const body = data || {};
	const role = currentRole();

	// ---- 今日 ----
	if (pathname === "/api/staff/today") {
		const rd = F.ROLE_DATA[role] || F.ROLE_DATA.expert;
		const pending = rd.tasks.map((t) => wireTask(t, "PENDING")).filter((t) => t.status === "PENDING");
		// 方案 A：总部四张卡改由演示世界 guide-overview summary 同源派生（5 店/4 活跃美导/80%/1 待改善）
		let metrics = rd.metrics;
		if (role === "hq") {
			const payload = buildGuideStores(30);
			const redStores = payload.stores.filter(
				(s) => s.health.grade === "RED" && s.health.totalScore != null
			);
			const redLabel = redStores.length
				? redStores.map((s) => `${s.storeName} ${s.health.totalScore} 分`).join("、")
				: "";
			metrics = F.buildHqMetrics(payload.summary, redLabel);
		}
		return ok({
			brief: {
				headline: rd.brief.headline,
				items: rd.brief.items,
				generatedAt: F.isoAt(0, 8, 0),
				ai: true,
			},
			metrics,
			tasks: pending.slice(0, 5),
		});
	}

	// ---- 任务 ----
	if (pathname === "/api/staff/tasks") {
		const { pending, done } = taskBaseList(role);
		const all = [
			...pending.map((t) => wireTask(t, "PENDING")),
			...done.map((t) => wireTask(t, "DONE")),
		];
		const status = (query.status || "").toUpperCase();
		let list = all;
		if (status === "PENDING") list = list.filter((t) => t.status === "PENDING");
		else if (status === "DONE") list = list.filter((t) => t.status === "DONE");
		else if (status) list = list.filter((t) => t.status === status);
		const limit = Number(query.limit) || 0;
		if (limit > 0) list = list.slice(0, limit);
		return ok(list);
	}

	const taskMatch = pathname.match(/^\/api\/staff\/tasks\/([^/]+)(?:\/(complete|reschedule|script|urge))?$/);
	if (taskMatch) {
		const id = decodeURIComponent(taskMatch[1]);
		const action = taskMatch[2];
		const hit = findTask(id);
		if (!hit) unsupported("体验模式：没有找到这条任务");
		if (!action && m === "GET") {
			return ok(wireTask(hit.task, hit.baseStatus));
		}
		if (action === "complete") {
			const category = fixtureCategory(hit.task);
			const outcome = String(
				body.outcome || (category === "CUSTOMER" ? "CONTACTED" : "COMPLETED")
			);
			const next = statusAfterResult(category, outcome);
			demo.tasks[id] = {
				...demo.tasks[id],
				status: next.status,
				outcome: next.outcome,
			};
			return ok({ ok: true, status: next.status, outcome: next.outcome });
		}
		if (action === "reschedule") {
			demo.tasks[id] = {
				...demo.tasks[id],
				status: demo.tasks[id]?.status || hit.baseStatus,
				dueAt: String(body.triggerAt || new Date().toISOString()),
			};
			return ok({ ok: true });
		}
		if (action === "script") {
			const category = fixtureCategory(hit.task);
			if (category !== "CUSTOMER") {
				unsupported("非顾客任务不支持生成话术");
			}
			const shift = !!body.shift;
			const wasAlt = !!demo.scripted[id];
			const active = shift ? (wasAlt ? "main" : "alt") : "main";
			demo.scripted[id] = active === "alt";
			return ok({
				// 契约：script 恒主版、alt 恒备版，active 表示当前应展示哪一版
				script: hit.task.script,
				alt: hit.task.alt,
				active,
				cached: false,
				degraded: false,
			});
		}
		if (action === "urge") {
			demo.urged[id] = true;
			return ok({ ok: true });
		}
	}

	// ---- 健康度 ----
	if (pathname === "/api/staff/health") {
		return ok(healthPayload(Number(query.days) || 1));
	}

	// ---- 分账结算批次（员工/店长/经销商端）：按体验角色范围返回 ----
	if (pathname === "/api/staff/settlement/batches" && m === "GET") {
		return ok(mockSettlementList(role, query));
	}
	const batchInvoiceMatch = pathname.match(
		/^\/api\/staff\/settlement\/batches\/([^/]+)\/invoice$/
	);
	if (batchInvoiceMatch && m === "POST") {
		return ok(
			mockSettlementSubmitInvoice(role, decodeURIComponent(batchInvoiceMatch[1]), {
				invoiceNo: String(body.invoiceNo || ""),
				invoiceAmountFen: Number(body.invoiceAmountFen) || 0,
				invoicedAt: String(body.invoicedAt || ""),
				invoiceRemark: body.invoiceRemark ? String(body.invoiceRemark) : undefined,
				invoiceImageUrls: Array.isArray(body.invoiceImageUrls)
					? body.invoiceImageUrls.map((x: any) => String(x))
					: [],
			})
		);
	}
	const batchDetailMatch = pathname.match(/^\/api\/staff\/settlement\/batches\/([^/]+)$/);
	if (batchDetailMatch && m === "GET") {
		return ok(
			mockSettlementDetail(role, decodeURIComponent(batchDetailMatch[1]))
		);
	}

	// ---- 订单级分账明细列表（item 176）：按体验角色范围 + 状态筛选 ----
	if (pathname === "/api/staff/settlement/ledgers" && m === "GET") {
		return ok(mockSettlementLedgers(role, query));
	}

	// ---- 分账详情（item 121）：按体验角色决定 viewerRole ----
	const ledgerMatch = pathname.match(/^\/api\/staff\/settlement\/ledger\/([^/]+)$/);
	if (ledgerMatch && m === "GET") {
		const ledgerId = decodeURIComponent(ledgerMatch[1]);
		const persona = currentPersona();
		const viewerRole =
			persona.key === "hq"
				? "HQ"
				: persona.key === "dealer"
					? "DEALER"
					: persona.key === "expert"
						? "BEAUTICIAN"
						: "STORE";
		const calcBaseFen = 39800;
		const feeRateBps = 60;
		const feeAmountFen = Math.round((calcBaseFen * feeRateBps) / 10000);
		const distributableBaseFen = calcBaseFen - feeAmountFen;
		const dealerRateBps = 2000;
		const storeRateBps = 1000;
		const beauticianRateBps = 500;
		const dealerAmountFen = Math.round((distributableBaseFen * dealerRateBps) / 10000);
		const storeAmountFen = Math.round((distributableBaseFen * storeRateBps) / 10000);
		const beauticianAmountFen = Math.round(
			(distributableBaseFen * beauticianRateBps) / 10000
		);
		const beauticianExternalId = 1001;
		const brandAmountFen =
			distributableBaseFen - dealerAmountFen - storeAmountFen - beauticianAmountFen;
		return ok({
			id: ledgerId,
			orderNo: "ML202612230001",
			source: "MINIAPP",
			status: "SETTLED_OFFLINE",
			calcBaseFen,
			feeRateBps,
			feeAmountFen,
			dealerRateBps,
			dealerAmountFen,
			storeRateBps,
			storeAmountFen,
			beauticianRateBps,
			beauticianAmountFen,
			beauticianExternalId,
			brandAmountFen,
			dealerName: "罗丽芬经销商（体验）",
			storeName: "体验门店",
			recordedAt: "2026-12-23T02:00:00.000Z",
			settledAt: "2026-12-23T03:30:00.000Z",
			settleNote: "线下对账后已结算",
			viewerRole,
			viewerAmountFen:
				viewerRole === "DEALER"
					? dealerAmountFen
					: viewerRole === "STORE"
						? storeAmountFen
						: viewerRole === "BEAUTICIAN"
							? beauticianAmountFen
							: null,
		});
	}

	// ---- 口述业绩草稿 ----
	if (pathname === "/api/staff/performance/draft" && m === "POST") {
		const draft = JSON.parse(JSON.stringify(F.PERF_DRAFT));
		if (body.code && !draft.draft.codeValue) draft.draft.codeValue = String(body.code);
		demo.perfDraft = draft;
		return ok(draft);
	}

	// ---- 到店核销 ----
	const byCode = pathname.match(/^\/api\/staff\/orders\/by-code\/(.+)$/);
	if (byCode) {
		const token = decodeURIComponent(byCode[1]);
		const base: any = { ...F.VISIT_ORDER };
		if (demo.fulfilled[base.orderId]) {
			base.orderStatus = "COMPLETED";
			base.couponStatus = "REDEEMED";
			base.canFulfill = false;
		}
		return ok(base);
	}
	const fulfill = pathname.match(/^\/api\/staff\/orders\/([^/]+)\/fulfill$/);
	if (fulfill && m === "POST") {
		const orderId = decodeURIComponent(fulfill[1]);
		const idem = !!demo.fulfilled[orderId];
		const result = {
			...F.VISIT_ORDER,
			orderId,
			orderStatus: "COMPLETED",
			couponStatus: "REDEEMED",
			canFulfill: false,
			settlement: { id: "settle-" + orderId, amountFen: 3980, status: "SETTLED" },
			idempotent: idem,
		};
		demo.fulfilled[orderId] = result;
		return ok(result);
	}

	// ---- 统计 ----
	if (pathname === "/api/staff/stats") {
		const { pending, done } = taskBaseList(role);
		const pendingCount = pending.filter((t) => (demo.tasks[t.id]?.status || "PENDING") === "PENDING").length;
		const doneCount = pending.filter((t) => demo.tasks[t.id]?.status === "DONE").length + done.length;
		return ok({
			summary: F.ROLE_SUMMARY[role] || F.ROLE_SUMMARY.expert,
			monthly: {
				todayTasks: pendingCount,
				completedTasks: doneCount,
				pendingTasks: pendingCount,
				monthlyTasks: pendingCount + doneCount,
			},
		});
	}

	// ---- 资讯 ----
	if (pathname === "/api/staff/info/unread-count") {
		const count = F.NEWS.filter((n) => newsUnread(n)).length;
		return ok({ count });
	}
	if (pathname === "/api/staff/info/read-all" && m === "POST") {
		demo.readAll = true;
		return ok({ ok: true });
	}
	if (pathname === "/api/staff/info") {
		const cat = query.category || "";
		const page = Math.max(Number(query.page) || 1, 1);
		const pageSize = Math.max(Number(query.pageSize) || 20, 1);
		const filtered = F.NEWS.filter((n) => !cat || n.categoryName === cat).sort((a, b) => {
			if (!!a.top !== !!b.top) return a.top ? -1 : 1;
			return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
		});
		const items = filtered.slice((page - 1) * pageSize, page * pageSize).map((n) => ({
			id: n.id,
			title: n.title,
			summary: n.summary,
			coverImage: "",
			category: n.categoryName,
			isPinned: !!n.top,
			viewCount: n.reads,
			publishedAt: n.publishedAt,
			unread: newsUnread(n),
			commentsCount: newsComments(n).length,
			aiOneLine: n.aiOneLine,
		}));
		return {
			success: true,
			data: items,
			total: filtered.length,
			categories: Object.values(F.NEWS_CATEGORIES),
		};
	}
	const infoRead = pathname.match(/^\/api\/staff\/info\/([^/]+)\/read$/);
	if (infoRead && m === "POST") {
		demo.readNews[decodeURIComponent(infoRead[1])] = true;
		return ok({ ok: true });
	}
	const infoSummary = pathname.match(/^\/api\/staff\/info\/([^/]+)\/summary$/);
	if (infoSummary && m === "POST") {
		const n = F.newsById(decodeURIComponent(infoSummary[1]));
		if (!n) unsupported("体验模式：资讯不存在");
		return ok({
			aiSummary: {
				points: n.points,
				takeaway: n.takeaway,
				generatedAt: new Date().toISOString(),
			},
			cached: false,
		});
	}
	const infoComments = pathname.match(/^\/api\/staff\/info\/([^/]+)\/comments$/);
	if (infoComments && m === "POST") {
		const id = decodeURIComponent(infoComments[1]);
		const n = F.newsById(id);
		if (!n) unsupported("体验模式：资讯不存在");
		const text = String(body.content || "").trim();
		if (!text) {
			const err: any = new Error("请先输入留言内容");
			err.code = "VALIDATION_ERROR";
			throw err;
		}
		const persona = currentPersona();
		const comment = {
			id: `local-c-${Date.now()}`,
			name: persona.name,
			role: persona.roleLabel,
			store: persona.store,
			time: new Date().toISOString(),
			text,
			likes: 0,
			official: false,
			myLiked: false,
		};
		demo.commentsAdded[id] = [...(demo.commentsAdded[id] || []), comment];
		return ok({ comment });
	}
	const commentLike = pathname.match(/^\/api\/staff\/comments\/([^/]+)\/like$/);
	if (commentLike && m === "POST") {
		const cid = decodeURIComponent(commentLike[1]);
		let baseLikes = 0;
		let found = false;
		for (const n of F.NEWS) {
			const c = n.comments.find((x) => x.id === cid);
			if (c) {
				baseLikes = c.likes;
				found = true;
				break;
			}
		}
		if (!found) {
			for (const list of Object.values(demo.commentsAdded)) {
				const c = list.find((x) => x.id === cid);
				if (c) {
					baseLikes = c.likes;
					found = true;
					break;
				}
			}
		}
		if (!found) unsupported("体验模式：评论不存在");
		const prev = demo.commentLikes[cid];
		const liked = prev ? !prev.liked : true;
		const likesCount = prev ? baseLikes + (liked ? 1 : 0) : baseLikes + 1;
		// 新增评论自身 likes 同步（列表刷新用）
		for (const list of Object.values(demo.commentsAdded)) {
			const c = list.find((x) => x.id === cid);
			if (c) {
				c.likes = likesCount;
				c.myLiked = liked;
			}
		}
		demo.commentLikes[cid] = { liked, likesCount };
		return ok({ liked, likesCount });
	}
	const infoDetail = pathname.match(/^\/api\/staff\/info\/([^/]+)$/);
	if (infoDetail && m === "GET") {
		const n = F.newsById(decodeURIComponent(infoDetail[1]));
		if (!n) unsupported("体验模式：资讯不存在");
		const items = [
			{
				id: n.id,
				title: n.title,
				summary: n.summary,
				coverImage: "",
				category: n.categoryName,
				source: n.source,
				content: newsHtml(n),
				viewCount: n.reads,
				publishedAt: n.publishedAt,
				comments: newsComments(n),
				aiSummary: {
					points: n.points,
					takeaway: n.takeaway,
					generatedAt: F.isoAt(0, 8, 30),
				},
			},
		];
		return ok(items[0]);
	}

	// ---- 营销内容 ----
	if (pathname === "/api/staff/content") {
		const filter = query.filter || "all";
		const page = Math.max(Number(query.page) || 1, 1);
		const pageSize = Math.max(Number(query.pageSize) || 20, 1);
		const all = F.CONTENTS.map(wireContent);
		const pendingItems = all.filter((c) => !c.publishedPlatforms.length);
		const publishedItems = all.filter((c) => c.publishedPlatforms.length > 0);
		const list = filter === "pending" ? pendingItems : filter === "published" ? publishedItems : all;
		return ok({
			items: list.slice((page - 1) * pageSize, page * pageSize),
			total: list.length,
			meta: {
				dispatched: all.length,
				pending: pendingItems.length,
				published: publishedItems.length,
			},
		});
	}
	const contentRemix = pathname.match(/^\/api\/staff\/content\/([^/]+)\/remix$/);
	if (contentRemix && m === "POST") {
		const id = decodeURIComponent(contentRemix[1]);
		const c = F.contentById(id);
		if (!c) unsupported("体验模式：内容不存在");
		const platform = String(body.platform || "fx");
		const key = `${id}:${platform}`;
		const refresh = body.refresh === true;
		const cached = !refresh && !!demo.remixCache[key];
		const payload = (platform === "fx" ? c.fx : platform === "xhs" ? c.xhs : c.dy) || {};
		demo.remixCache[key] = payload;
		return ok({
			platform,
			cached,
			fixed: c.fixed || null,
			content: { [platform]: payload },
		});
	}
	const contentPublish = pathname.match(/^\/api\/staff\/content\/([^/]+)\/publish$/);
	if (contentPublish && m === "POST") {
		const id = decodeURIComponent(contentPublish[1]);
		const c = F.contentById(id);
		if (!c) unsupported("体验模式：内容不存在");
		const wire = String(body.platform || "");
		const platform = WIRE_TO_PLATFORM[wire] || wire.toLowerCase();
		const prev = contentPlatforms(id);
		const isNew = !prev.includes(platform);
		const next = isNew ? [...prev, platform] : prev;
		demo.published[id] = next;
		return ok({
			status: "PUBLISHED",
			publishedPlatforms: next,
			publishedAt: new Date().toISOString(),
			taskCreated: isNew,
		});
	}
	const contentDetail = pathname.match(/^\/api\/staff\/content\/([^/]+)$/);
	if (contentDetail && m === "GET") {
		const c = F.contentById(decodeURIComponent(contentDetail[1]));
		if (!c) unsupported("体验模式：内容不存在");
		const wire = wireContent(c);
		return ok({
			id: wire.id,
			title: wire.title,
			brief: wire.brief,
			channel: wire.channel,
			contentType: wire.contentType,
			status: wire.receiptStatus,
			compliance: c.compliance,
			assets: c.assets,
			dispatchedAt: c.dispatchedAt,
			receipt: {
				status: wire.receiptStatus,
				publishedPlatforms: wire.publishedPlatforms,
				publishedAt: wire.publishedAt,
			},
		});
	}

	// ---- 顾客 ----
	if (pathname === "/api/staff/customers") {
		const search = (query.search || "").trim().toLowerCase();
		const page = Math.max(Number(query.page) || 1, 1);
		const pageSize = Math.max(Number(query.pageSize) || 20, 1);
		const ids = F.customerIdsForRole(role);
		const rows = ids
			.map((id) => F.customerBase(id))
			.filter(Boolean)
			.map((b: any) => wireCustomer(b))
			.filter((c: any) => {
				if (!search) return true;
				return (
					c.nickname.toLowerCase().includes(search) ||
					c.phoneMasked.replace(/\s/g, "").includes(search.replace(/\s/g, ""))
				);
			});
		return {
			success: true,
			data: rows.slice((page - 1) * pageSize, page * pageSize),
			total: rows.length,
		};
	}
	const customerPhone = pathname.match(/^\/api\/staff\/customers\/([^/]+)\/phone$/);
	if (customerPhone) {
		const base = F.customerBase(decodeURIComponent(customerPhone[1]));
		if (!base) unsupported("体验模式：顾客不存在");
		return ok({ phone: base.phone });
	}
	const customerMemories = pathname.match(/^\/api\/staff\/customers\/([^/]+)\/memories$/);
	if (customerMemories && m === "POST") {
		const id = decodeURIComponent(customerMemories[1]);
		const base = F.customerBase(id);
		if (!base) unsupported("体验模式：顾客不存在");
		const memory = {
			id: `local-m-${Date.now()}`,
			type: String(body.type || "CONTEXT"),
			subject: String(body.subject || ""),
			content: String(body.content || ""),
			sourceType: "STAFFAPP",
			status: "ACTIVE",
			createdAt: new Date().toISOString(),
		};
		demo.memoriesAdded[id] = [memory, ...(demo.memoriesAdded[id] || [])];
		const sensitive =
			memory.type === "TABOO" || /过敏|健康|疾病|用药|忌口|孕妇|妊娠/.test(memory.content);
		return ok({
			memory,
			cautionHint: sensitive ? "已记录敏感信息，回访和护理前请提醒同事留意。" : "",
		});
	}
	const customerDetail = pathname.match(/^\/api\/staff\/customers\/([^/]+)$/);
	if (customerDetail && m === "GET") {
		const id = decodeURIComponent(customerDetail[1]);
		const base = F.customerBase(id);
		if (!base) unsupported("体验模式：顾客不存在");
		return ok(wireCustomerDetail(base, id));
	}

	// ---- 积分 ----
	if (pathname === "/api/staff/points") {
		return ok({
			...F.POINTS_BASE,
			balance: F.POINTS_BASE.balance,
			totalEarned: F.POINTS_BASE.totalEarned,
			accounts: F.POINTS_BASE.accounts.map((a) => ({ ...a })),
		});
	}
	if (pathname === "/api/staff/points/ledger") {
		const page = Math.max(Number(query.page) || 1, 1);
		const pageSize = Math.max(Number(query.pageSize) || 20, 1);
		return ok({
			items: F.POINTS_LEDGER.slice((page - 1) * pageSize, page * pageSize),
			total: F.POINTS_LEDGER.length,
			page,
			pageSize,
		});
	}

	// ---- 指标详情（体验模式数据速览下钻） ----
	if (pathname === "/api/staff/metric-detail" && m === "GET") {
		return ok(buildMetricDetail(role, query));
	}

	// ---- 美导看板 ----
	if (pathname === "/api/staff/guide-overview") {
		const days = Math.max(Number(query.days) || 30, 1);
		const payload = buildGuideStores(days);
		return ok({
			scope: payload.scope,
			days: payload.days,
			dataDate: payload.dataDate,
			summary: payload.summary,
			guides: payload.guides,
			stores: payload.stores,
		});
	}
	if (pathname === "/api/staff/guide-overview/stores") {
		return ok(buildGuideStores(Number(query.days) || 30));
	}
	const guideStoresSave = pathname.match(/^\/api\/staff\/guide-overview\/guides\/([^/]+)\/stores$/);
	if (guideStoresSave && m === "PUT") {
		const gid = Number(guideStoresSave[1]);
		const ids = Array.isArray(body.storeExternalIds)
			? body.storeExternalIds.map(Number).filter((n: number) => n > 0)
			: [];
		demo.guideStores[gid] = Array.from(new Set(ids));
		const detail = buildGuideDetail(gid, 30);
		if (!detail) unsupported("体验模式：美导不存在");
		return ok(detail);
	}
	const storeGuidesSave = pathname.match(/^\/api\/staff\/guide-overview\/stores\/([^/]+)\/guides$/);
	if (storeGuidesSave && m === "PUT") {
		const sid = Number(storeGuidesSave[1]);
		const ids: number[] = Array.isArray(body.guideExtIds)
			? body.guideExtIds.map(Number).filter((n: number) => n > 0)
			: [];
		for (const g of F.GUIDES) {
			const current = guideStoreIds(g.guideExtId).filter((x) => x !== sid);
			if (ids.includes(g.guideExtId)) current.push(sid);
			demo.guideStores[g.guideExtId] = current;
		}
		return ok({ ok: true, storeExternalId: sid, guideExtIds: ids });
	}
	const guideDetail = pathname.match(/^\/api\/staff\/guide-overview\/guides\/([^/]+)$/);
	if (guideDetail && m === "GET") {
		const detail = buildGuideDetail(Number(guideDetail[1]), Number(query.days) || 30);
		if (!detail) unsupported("体验模式：美导不存在");
		return ok(detail);
	}

	// ---- 对话（兜底：mallRequest 直接请求 chat 时也走同步回复） ----
	if (pathname === "/api/staff/chat" && m === "POST") {
		const result = experienceChatSync(path, body);
		return ok(result);
	}

	// 未覆盖接口：明确抛错，绝不落回真实网络
	unsupported(`体验模式：暂未覆盖该功能（${pathname}）`);
}

// ============================================
// 旧接口（员工 token 路由）：staff-guide / staff-bx / user.expert
// ============================================

export async function experienceLegacyRequest(
	url: string,
	input?: any,
	method = "POST"
): Promise<any> {
	const path = String(url || "");
	const body = input || {};
	const persona = currentPersona();

	// 美导巡店签到
	if (path.includes("/staff/guide/stores")) {
		if (!persona.identities.includes("guide")) unsupported("体验模式：当前角色不是美导");
		const ids = guideStoreIds(101);
		return {
			guide: { id: 101, name: persona.name, guideCode: "G101" },
			stores: ids
				.map((sid) => F.storeById(sid))
				.filter((s): s is F.StoreFixture => !!s)
				.map((s) => {
					const t = visitTimeOf(101, s.id);
					return {
						storeId: s.id,
						name: s.name,
						address: "杭州市西湖区文三路 88 号",
						dealerId: s.dealerId,
						dealerName: s.dealerName,
						checkedToday: !!t && t.slice(0, 10) === F.TODAY,
						lastVisitAt: t,
					};
				}),
		};
	}
	if (path.includes("/staff/guide/checkin")) {
		if (!persona.identities.includes("guide")) unsupported("体验模式：当前角色不是美导");
		const storeId = Number(body.storeId);
		const store = F.storeById(storeId);
		if (!store) unsupported("体验模式：门店不存在");
		const existing = demo.visits[storeId];
		const already = !!existing && existing.slice(0, 10) === F.TODAY;
		const visitedAt = existing || new Date().toISOString();
		if (!already) demo.visits[storeId] = visitedAt;
		return {
			id: Date.now(),
			guideId: 101,
			storeId,
			storeName: store.name,
			visitDate: F.TODAY,
			visitedAt,
			distanceMeters: 68,
			idempotent: already,
		};
	}
	if (path.includes("/staff/guide/visits")) {
		if (!persona.identities.includes("guide")) unsupported("体验模式：当前角色不是美导");
		const days = Math.max(Number(body.days) || 30, 1);
		const items: any[] = [];
		for (const sid of guideStoreIds(101)) {
			const store = F.storeById(sid);
			if (!store) continue;
			const t = visitTimeOf(101, sid);
			if (t && withinDays(t, days)) {
				items.push({
					storeId: sid,
					storeName: store.name,
					visitDate: t.slice(0, 10),
					visitedAt: t,
				});
			}
		}
		items.sort(
			(a, b) => new Date(b.visitedAt).getTime() - new Date(a.visitedAt).getTime()
		);
		return { days, items };
	}

	// 业绩登记 / 激活积分 / 存量券核销 / 美容师注册 / 产品手册
	if (path.includes("/staff/bx/performance/add")) {
		const code = String(body.code || "").trim();
		if (!code) {
			const err: any = new Error("请先扫码或输入产品码");
			err.code = "VALIDATION_ERROR";
			throw err;
		}
		const row = {
			id: demo.perfAdded.length + 1,
			code,
			productName: F.PERF_DRAFT.draft.productName,
			guideId: 101,
			createdAt: new Date().toISOString(),
		};
		demo.perfAdded.unshift(row);
		return row;
	}
	if (path.includes("/staff/bx/sale-points/activate")) {
		const code = String(body.code || "").trim();
		if (!code) {
			const err: any = new Error("请先输入积分码");
			err.code = "VALIDATION_ERROR";
			throw err;
		}
		demo.pointsActivated[code] = { code, amount: 120, at: new Date().toISOString() };
		return { code, amount: 120, balance: F.POINTS_BASE.balance + 120 };
	}
	if (path.includes("/staff/bx/coupon/verify")) {
		if (!body.userCouponId || !body.verifyCode) {
			const err: any = new Error("请填写券码与核销码");
			err.code = "VALIDATION_ERROR";
			throw err;
		}
		demo.couponsVerified[String(body.verifyCode)] = { at: new Date().toISOString() };
		return {
			id: Number(body.userCouponId) || Date.now(),
			status: 1,
			usedAt: new Date().toISOString(),
			verifyStaffId: 1,
			verifyDealerId: 3,
		};
	}
	if (path.includes("/staff/bx/expert/register")) {
		if (!body.name || !body.phone) {
			const err: any = new Error("请填写美容师姓名与手机号");
			err.code = "VALIDATION_ERROR";
			throw err;
		}
		const expert = {
			id: demo.experts.length + 1,
			name: String(body.name),
			phone: String(body.phone),
			salerCode: "S" + String(Date.now()).slice(-6),
			storeName: persona.store,
			status: 1,
		};
		demo.experts.unshift(expert);
		return expert;
	}
	if (path.includes("/staff/bx/product/manual")) {
		const id = Number(body.productId) || 1;
		const manuals: Record<number, any> = {
			1: {
				id: 1,
				name: "菁萃面霜",
				brandId: 1,
				brandName: "罗丽芬",
				mainImage: "",
				manual:
					"【核心卖点】\n锁水封层，适合换季偏干、屏障偏弱肌肤。\n\n【使用方法】\n早晚洁面、精华后，取黄豆大小掌心搓热，按压上脸。\n\n【搭配建议】\n搭配屏障修护精华，功效产品一次只加一种。",
			},
			2: {
				id: 2,
				name: "屏障修护精华",
				brandId: 1,
				brandName: "罗丽芬",
				mainImage: "",
				manual:
					"【核心卖点】\n屏障修护，换季维稳。\n\n【使用方法】\n每天 2 泵，掌心搓热后按压上脸。\n\n【搭配建议】\n敏感肌先在耳后试用，逐步建立耐受。",
			},
			3: {
				id: 3,
				name: "焕亮精华",
				brandId: 1,
				brandName: "罗丽芬",
				mainImage: "",
				manual:
					"【核心卖点】\n提亮肤色，改善暗沉。\n\n【使用方法】\n换季泛红肌肤建议隔天晚上使用一次。\n\n【搭配建议】\n白天做好防晒。",
			},
		};
		return manuals[id] || manuals[1];
	}

	// 美容师管理（旧 /user/expert/*）
	if (path.includes("/expert/page")) {
		const kw = String(body.keyWord || "").trim();
		const list = demo.experts.filter(
			(e) => !kw || e.name.includes(kw) || e.phone.includes(kw)
		);
		return { list, total: list.length };
	}
	if (path.includes("/expert/list")) {
		return demo.experts.slice();
	}
	if (path.includes("/expert/add")) {
		if (!body.name || !body.phone) {
			const err: any = new Error("请填写美容师姓名与手机号");
			err.code = "VALIDATION_ERROR";
			throw err;
		}
		const expert = {
			id: demo.experts.reduce((max, e) => Math.max(max, Number(e.id) || 0), 0) + 1,
			name: String(body.name),
			phone: String(body.phone),
			salerCode: "",
			dealerId: 3,
			dealerName: persona.store,
			status: 1,
			createTime: new Date().toISOString(),
		};
		demo.experts.unshift(expert);
		return expert;
	}
	if (path.includes("/expert/update")) {
		const id = Number(body.id);
		const idx = demo.experts.findIndex((e) => Number(e.id) === id);
		if (idx < 0) unsupported("体验模式：美容师不存在");
		demo.experts[idx] = {
			...demo.experts[idx],
			...(body.name ? { name: String(body.name) } : {}),
			...(body.phone ? { phone: String(body.phone) } : {}),
			...(body.status !== undefined ? { status: Number(body.status) } : {}),
		};
		return demo.experts[idx];
	}
	if (path.includes("/expert/delete")) {
		const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number) : [];
		for (const id of ids) {
			const idx = demo.experts.findIndex((e) => Number(e.id) === id);
			if (idx >= 0) demo.experts.splice(idx, 1);
		}
		return { ok: true };
	}
	if (path.includes("/expert/dealer")) {
		return { name: persona.store, registerCode: "DEMO001" };
	}
	if (path.includes("/expert/register")) {
		return experienceLegacyRequest("/staff/bx/expert/register", body, method);
	}

	unsupported(`体验模式：暂未覆盖该功能（${path}）`);
}

// ============================================
// 问小芬（体验模式：贴合角色的业务工具 + Markdown 回答 + 智能兜底 + 轮播语音口述）
// ============================================

interface ExperienceFlowMeta {
	tools: Array<{ name: string; label: string; ms: number }>;
	markdownText?: string;
}

/** 按角色与命中关键词下标补充更真实的业务工具名与 Markdown 重点排版 */
function resolveExperienceFlowMeta(role: string, flowIndex: number): ExperienceFlowMeta {
	const table: Record<string, Array<ExperienceFlowMeta>> = {
		hq: [
			{
				tools: [
					{ name: "hq_dashboard", label: "查全国大盘指标", ms: 260 },
					{ name: "store_health_rank", label: "查待改善门店清单", ms: 210 },
				],
				markdownText:
					"### 今日全国经营大盘\n- 合作门店 `5 家`，活跃美导 `4 人`，美导到店率 **80%**（4/5 店已有到访）\n- 当前共 **1 家门店** 处于 `待改善` 分档（芸之美·星光店 44 分）\n- **杭州区域** 整体平稳，但 **芸之美·星光店** 仍需重点跟进",
			},
			{
				tools: [{ name: "store_health_rank", label: "查门店健康度排行", ms: 280 }],
				markdownText:
					"### 重点待改善门店\n1. **芸之美·星光店**：综合分 `44 分`（`待改善`），员工扫码数与任务完成率均偏低\n2. **清本美业·西湖店**：综合分 `71 分`（`中`），引流与到店维度有提升空间",
			},
			{
				tools: [{ name: "hq_todos", label: "查总部待办事项", ms: 240 }],
				markdownText:
					"### 总部今日 4 项待办\n- **跨区扫码预警核查**（待处理）\n- **回访积压督办**（3 个辖区超标）\n- **换季保湿专题派发**（待下发门店）\n- **礼盒安全库存关注**",
			},
		],
		dealer: [
			{
				tools: [{ name: "dealer_store_health", label: "查辖区门店健康度", ms: 290 }],
				markdownText:
					"### 辖区门店关注清单\n- 最需重点关注：**芸之美·星光店**（综合分 `44 分`，`待改善`，回访积压连续 6 天排第一）\n- 业绩贡献最高：**拾光美肌·滨江店**（**90 分 · 优**），但 **屏障修护精华** 已低于安全库存",
			},
			{
				tools: [{ name: "transfer_in_transit", label: "查辖区在途流转单", ms: 250 }],
				markdownText:
					"### 即将自动确认的在途单\n辖区有 **2 单货** 将在 **明天 18:00** 自动确认收货，门店尚未验货：\n- **清本美业·西湖店**：`4 箱` 待验货\n- **拾光美肌·滨江店**：`2 箱` 待验货",
			},
			{
				tools: [
					{ name: "dealer_sales", label: "查辖区月度销售", ms: 240 },
					{ name: "dealer_settlement", label: "查月度分账汇总", ms: 190 },
				],
				markdownText:
					"### 11 月辖区经营速览\n- 辖区总销售 `36.6 万`（共 5 家门店，环比 **+6.2%**）\n- 11 月记账分账 `¥54,960`",
			},
		],
		guide: [
			{
				tools: [{ name: "guide_performance", label: "查本月登记业绩", ms: 260 }],
				markdownText:
					"### 本月个人业绩汇总\n- 已登记业绩 `¥12,860`，共 **38 笔**\n- 门店排名 **第 2 名**，环比上月增长 `+18.4%`",
			},
			{
				tools: [{ name: "guide_tasks", label: "查今日待跟进顾客", ms: 240 }],
				markdownText:
					"### 今日优先跟进名单（共 4 位）\n1. **李姐**（`复购提醒`）：精华预计本周用完，最适合今天沟通复购\n2. **王姐**（`常规回访`）：建议下午确认使用反馈\n3. **张阿姨**（`生日关怀`）：可附赠护理体验提醒",
			},
			{
				tools: [{ name: "dormant_customers", label: "筛 30 天未到店老客", ms: 310 }],
				markdownText:
					"### 30 天未到店老客筛查\n共找到 **12 位** 沉睡老客（如 **李姐**、**赵先生** 已 45 天未到店）。\n体验模式不会写入真实任务，可点下方直接查看现有回访安排。",
			},
		],
		manager: [
			{
				tools: [{ name: "store_tasks_overdue", label: "查门店逾期任务", ms: 270 }],
				markdownText:
					"### 本店逾期回访汇总\n当前有 **2 位员工** 共 **5 条逾期回访**：\n- **王倩（小王）**：逾期 `3 条`（昨天休息，建议明早优先提醒）\n- **李婷（小李）**：逾期 `2 条`",
			},
			{
				tools: [{ name: "store_health_detail", label: "查本店五维健康度", ms: 290 }],
				markdownText:
					"### 清本美业·西湖店健康诊断\n- 综合分 `71 分`（分档：`中`），当前任务完成率 **64%**\n- 相对薄弱维度：**引流** `62 分`、**到店** `68 分`，建议优先跟进到店体验券核销",
			},
			{
				tools: [{ name: "store_sales", label: "查本店月度业绩", ms: 230 }],
				markdownText:
					"### 11 月本店销售表现\n- 本月销售 `¥68,200`，环比上月 `+4.8%`\n- 在辖区 5 家门店中排 **第 3 名**，现有会员 **128 位**",
			},
		],
		expert: [
			{
				tools: [{ name: "expert_followups", label: "查今日待回访顾客", ms: 250 }],
				markdownText:
					"### 今日优先回访建议（共 3 位）\n1. **王艳**（`到店接待`）：昨天 AI 测肤后领了到店券，今天可能到店，建议先备好护理位\n2. **钱初**（`复购提醒`）：核心单品周期将至\n3. **许棠**（`售后回访`）：确认上次护理后的舒缓效果",
			},
			{
				tools: [{ name: "expert_points", label: "查个人销售积分", ms: 220 }],
				markdownText:
					"### 我的销售积分账户\n- 当前可用余额 `1,260 分`（累计获得 **3,480 分**）\n- 最近入账 `+120 分`（一物一码核销），最近兑换 `-149 分`",
			},
			{
				tools: [{ name: "customer_profile", label: "搜顾客档案与测肤记录", ms: 280 }],
				markdownText:
					"### 顾客档案 · 王艳\n- **昨天到店**：完成 AI 测肤，结果为 **偏干、屏障偏弱**\n- **领券状态**：已领 `到店体验券`（待使用）\n- **近 30 天**：累计到店 **3 次**，昨天商城刚下单",
			},
		],
	};

	const roleTable = table[role] || table.expert;
	return roleTable[flowIndex] || { tools: [{ name: "experience", label: "查询门店业务数据", ms: 240 }] };
}

/** 未命中预设关键词时的自然角色化兜底回复（不生硬重复第 0 条） */
function buildExperienceFallbackReply(role: string, question: string) {
	const persona = currentPersona();
	const shortQ = question.length > 16 ? `${question.slice(0, 16)}…` : question;
	const hintsByRole: Record<
		string,
		{ bullets: string[]; actionKey: string; actionLabel: string }
	> = {
		hq: {
			bullets: ["**全国大盘指标** 与活跃美导到店率", "**待改善门店清单** 与重点督办项", "**总部待办** 进展"],
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
		dealer: {
			bullets: ["**辖区 5 家门店** 健康度排名", "**即将自动确认** 的在途流转单", "**11 月辖区销售** 与分账汇总"],
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
		guide: {
			bullets: ["**本月登记业绩** 与门店排名", "**今日优先跟进顾客** 清单", "**30 天未到店** 老客筛查"],
			actionKey: "go_task_list",
			actionLabel: "看任务",
		},
		manager: {
			bullets: ["**员工逾期任务** 与提醒建议", "**本店五维健康度** 薄弱项诊断", "**本月门店销售** 与辖区排名"],
			actionKey: "go_store_health",
			actionLabel: "看门店健康",
		},
		expert: {
			bullets: ["**今日优先回访** 顾客与到店准备", "**个人销售积分** 余额与明细", "**王艳** 等顾客的测肤与领券记录"],
			actionKey: "go_customer_list",
			actionLabel: "我的顾客",
		},
	};
	const cfg = hintsByRole[role] || hintsByRole.expert;
	const reply = [
		`收到你问的「**${shortQ || "业务情况"}**」。`,
		`当前处于演示数据环境，你可以继续直接语音或打字问我这些真实场景：`,
		...cfg.bullets.map((b) => `- ${b}`),
		`（${persona.roleLabel}·${persona.name} 体验视角）`,
	].join("\n");

	return {
		reply,
		attachments: [],
		actions: [{ key: cfg.actionKey, label: cfg.actionLabel }],
		tools: [{ name: "experience_context", label: "检索角色业务上下文", ms: 220 }],
	};
}

function resolveExperienceChatResult(data: any) {
	const role = currentRole();
	demo.chatCount += 1;
	const messages: Array<{ role: string; content: string }> = Array.isArray(data?.messages)
		? data.messages
		: [];
	const last = [...messages].reverse().find((m) => m.role === "user");
	const question = String(last?.content || "").trim();
	const flows = F.CHAT_FLOWS[role] || F.CHAT_FLOWS.expert;
	const hitIndex = flows.findIndex((f) => f.match.some((k) => question.includes(k)));

	if (hitIndex < 0) {
		return buildExperienceFallbackReply(role, question);
	}

	const hit = flows[hitIndex];
	const meta = resolveExperienceFlowMeta(role, hitIndex);
	const persona = currentPersona();
	const attachments = hit.card
		? [
				{
					type: hit.card.type || "list",
					title: hit.card.title,
					items: hit.card.items,
					rows: hit.card.rows,
				},
			]
		: [];
	const actions = hit.actionKey
		? [{ key: hit.actionKey, label: hit.actionLabel || "去看看" }]
		: [];
	const bodyText = meta.markdownText || hit.text;
	return {
		reply: `${bodyText}\n（${persona.roleLabel}·${persona.name} 体验视角）`,
		attachments,
		actions,
		tools: meta.tools,
	};
}

export function experienceChatSync(_path: string, data: any) {
	const { reply, attachments, actions } = resolveExperienceChatResult(data);
	return { reply, attachments, actions };
}

export function experienceChatStream(
	_path: string,
	data: any,
	onEvent: (e: any) => void,
	onAbortRegister?: (abortFn: () => void) => void
) {
	return new Promise<void>((resolve, reject) => {
		const result = resolveExperienceChatResult(data);
		const timers: ReturnType<typeof setTimeout>[] = [];
		let aborted = false;
		let settled = false;

		const clearAll = () => {
			while (timers.length) {
				const t = timers.pop();
				if (t != null) clearTimeout(t);
			}
		};

		const abortFn = () => {
			if (settled) return;
			aborted = true;
			settled = true;
			clearAll();
			const err: any = new Error("请求已中止");
			err.aborted = true;
			err.name = "MallAbortError";
			reject(err);
		};
		onAbortRegister?.(abortFn);

		const schedule = (ms: number, fn: () => void) => {
			const id = setTimeout(() => {
				if (aborted || settled) return;
				fn();
			}, ms);
			timers.push(id);
		};

		// 模拟真实流式节奏：stage → 逐项 tool_start/tool_end（真实业务工具名+耗时）→ 逐段 Markdown delta → done
		onEvent({ type: "stage", text: "正在理解问题并查询业务数据…" });
		let cursor = 100;
		for (const tool of result.tools) {
			const startAt = cursor;
			const endAt = startAt + Math.min(260, Math.max(140, Math.round(tool.ms * 0.75)));
			schedule(startAt, () => {
				onEvent({ type: "tool_start", name: tool.name, label: tool.label });
			});
			schedule(endAt, () => {
				onEvent({ type: "tool_end", name: tool.name, ms: tool.ms, ok: true });
			});
			cursor = endAt + 40;
		}

		const text = result.reply || "";
		const chunkSize = 5;
		let offset = 0;
		let delay = cursor + 30;
		while (offset < text.length) {
			const piece = text.slice(offset, offset + chunkSize);
			offset += chunkSize;
			const at = delay;
			delay += 24;
			schedule(at, () => {
				onEvent({ type: "delta", text: piece });
			});
		}

		schedule(delay + 30, () => {
			if (aborted || settled) return;
			settled = true;
			onEvent({ type: "done", attachments: result.attachments, actions: result.actions });
			resolve();
		});
	});
}

/** 体验模式五角色口语化模拟口述库（每角色 4 句，均自然命中对应 CHAT_FLOWS 关键词） */
const EXPERIENCE_VOICE_SCRIPTS: Record<
	string,
	Array<{ text: string; routeHint?: string }>
> = {
	hq: [
		{ text: "小芬，帮我看看今天全国大盘怎么样？", routeHint: "today" },
		{ text: "哪家门店最需要重点关注改善？", routeHint: "health" },
		{ text: "今天总部有哪些待办任务要先处理？", routeHint: "tasks" },
		{ text: "帮我汇总一下今天的整体大盘情况怎么样" },
	],
	dealer: [
		{ text: "帮我看看辖区里哪家店最需要重点关注？", routeHint: "health" },
		{ text: "最近哪几单在途流转单快被自动确认了？", routeHint: "tasks" },
		{ text: "查一下我们辖区 11 月一共卖了多少业绩？", routeHint: "today" },
		{ text: "辖区门店健康分偏低需要改善的是哪家店？" },
	],
	guide: [
		{ text: "小芬，我今天该先跟进回访谁？", routeHint: "tasks" },
		{ text: "帮我查一下我这个月登记了多少业绩？", routeHint: "performance" },
		{ text: "帮我筛一下 30 天没来的老顾客建回访", routeHint: "customer" },
		{ text: "看看今天有哪些重点顾客要跟进联系" },
	],
	manager: [
		{ text: "小芬，看看今天店里谁的任务逾期了？", routeHint: "tasks" },
		{ text: "我们门店健康度里哪一项最需要改善？", routeHint: "health" },
		{ text: "帮我查一下本店 11 月卖了多少业绩？", routeHint: "today" },
		{ text: "店里现在还有谁的回访任务逾期没做完？" },
	],
	expert: [
		{ text: "小芬，我今天最该先回访谁？", routeHint: "tasks" },
		{ text: "帮我查一下王艳最近来过店里吗？", routeHint: "customer" },
		{ text: "我现在账户里的销售积分有多少？", routeHint: "points" },
		{ text: "今天要回访的顾客里谁最有可能到店？" },
	],
};

function currentPageRouteHint(): string {
	try {
		if (typeof getCurrentPages === "function") {
			const pages = getCurrentPages();
			const last: any = pages[pages.length - 1];
			return String(last?.route || "").toLowerCase();
		}
	} catch {
		// ignore
	}
	return "";
}

/** 体验模式模拟语音转写：450ms 轻反馈 + 按角色轮播 4 句口语化业务口述（首次优先贴合当前页面上下文） */
export function experienceAsrUpload(_path: string, _filePath: string) {
	const role = currentRole();
	const scripts = EXPERIENCE_VOICE_SCRIPTS[role] || EXPERIENCE_VOICE_SCRIPTS.expert;
	const usedCount = demo.asrCursorByRole[role] || 0;

	let pickedIndex = usedCount % scripts.length;
	// 该角色首次语音时，若当前所在页面匹配某条上下文口述，优先选用该句
	if (usedCount === 0) {
		const route = currentPageRouteHint();
		if (route) {
			const ctxIdx = scripts.findIndex((s) => s.routeHint && route.includes(s.routeHint));
			if (ctxIdx >= 0) {
				pickedIndex = ctxIdx;
			}
		}
	}

	const text = scripts[pickedIndex].text;
	demo.asrCursorByRole[role] = usedCount === 0 ? pickedIndex + 1 : usedCount + 1;

	return new Promise<{ data: { text: string } }>((resolve) => {
		setTimeout(() => {
			resolve({ data: { text } });
		}, 450);
	});
}

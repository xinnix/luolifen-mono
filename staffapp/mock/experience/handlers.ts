import { demo } from "./store";
import { getExperiencePersona, experience } from "./state";
import * as F from "./fixtures";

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

function wireTask(t: F.TaskFixture, baseStatus: "PENDING" | "DONE") {
	const over = demo.tasks[t.id];
	const status = over?.status || baseStatus;
	return {
		id: t.id,
		kind: t.kind,
		title: t.title,
		sub: t.sub,
		dueAt: over?.dueAt || t.dueAt,
		dueKind: t.dueKind,
		status,
		outcome: over?.outcome || null,
		actionKey: "",
		subjectType: "",
		sourceType: "",
		priority: null,
		// 详情字段（normalizeTask 忽略，normalizeTaskDetail 读取）
		points: t.points,
		script: t.script,
		alt: t.alt,
		rows: t.rows,
		tip: t.tip,
		phone: t.phone,
		next: t.next,
		canUrge: !!t.canUrge,
		userId: t.customerId || "",
		taskType: t.taskType || "",
		payload: {
			codeValue: t.codeValue || "",
			expiryDate: t.expiryDate || "",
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
		return ok({
			brief: {
				headline: rd.brief.headline,
				items: rd.brief.items,
				generatedAt: F.isoAt(0, 8, 0),
				ai: true,
			},
			metrics: rd.metrics,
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
			demo.tasks[id] = {
				...demo.tasks[id],
				status: "DONE",
				outcome: String(body.outcome || "CONTACTED"),
			};
			return ok({ ok: true, status: "DONE" });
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
			demo.scripted[id] = true;
			return ok({ script: hit.task.script, alt: hit.task.alt });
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
		const dealerRateBps = 2000;
		const storeRateBps = 1000;
		const beauticianRateBps = 500;
		const dealerAmountFen = 7960;
		const storeAmountFen = 3980;
		const beauticianAmountFen = 1990;
		const beauticianExternalId = 1001;
		const brandAmountFen =
			calcBaseFen - dealerAmountFen - storeAmountFen - beauticianAmountFen;
		return ok({
			id: ledgerId,
			orderNo: "ML202612230001",
			source: "MINIAPP",
			status: "SETTLED_OFFLINE",
			calcBaseFen,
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
// 问小芬
// ============================================

export function experienceChatSync(_path: string, data: any) {
	const role = currentRole();
	demo.chatCount += 1;
	const messages: Array<{ role: string; content: string }> = Array.isArray(data?.messages)
		? data.messages
		: [];
	const last = [...messages].reverse().find((m) => m.role === "user");
	const question = String(last?.content || "").trim();
	const flows = F.CHAT_FLOWS[role] || F.CHAT_FLOWS.expert;
	const hit =
		flows.find((f) => f.match.some((k) => question.includes(k))) || flows[0];
	if (!hit) {
		return { reply: "体验模式：可以问我今天的任务、顾客、门店和积分。", attachments: [], actions: [] };
	}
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
	return {
		reply: `${hit.text}（${persona.roleLabel}·${persona.name} 体验视角）`,
		attachments,
		actions,
	};
}

export function experienceChatStream(
	path: string,
	data: any,
	onEvent: (e: any) => void,
	onAbortRegister?: (abortFn: () => void) => void
) {
	return new Promise<void>((resolve, reject) => {
		const result = experienceChatSync(path, data);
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

		// 模拟真实流式节奏：阶段 → 工具调用 → 逐段输出 → 卡片/动作收尾
		onEvent({ type: "stage", text: "正在查询业务数据…" });
		schedule(120, () => {
			onEvent({ type: "tool_start", name: "experience", label: "读取门店与经营数据" });
		});
		schedule(360, () => {
			onEvent({ type: "tool_end", name: "experience", ms: 240, ok: true });
		});

		const text = result.reply || "";
		const chunkSize = 4;
		let offset = 0;
		let delay = 420;
		while (offset < text.length) {
			const piece = text.slice(offset, offset + chunkSize);
			offset += chunkSize;
			const at = delay;
			delay += 28;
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

let asrSeq = 0;

/** 体验模式模拟语音转写：返回贴合当前角色的高频问题，不再因无上传服务报错 */
export function experienceAsrUpload(_path: string, _filePath: string) {
	const role = currentRole();
	const rolePrompts: Record<string, string[]> = {
		hq: ["今天全国大盘怎么样？", "哪家门店需要重点关注？", "总部待办有哪些？"],
		dealer: ["辖区哪家店最需要关注？", "哪几单快被自动确认了？", "11 月辖区卖了多少？"],
		guide: ["我今天该跟进谁？", "我这个月卖了多少？", "给 30 天没来的顾客建回访"],
		manager: ["今天谁的任务逾期了？", "店里哪一项要改善？", "我这个月卖了多少？"],
		expert: ["我今天先回访谁？", "我的销售积分有多少？", "王艳最近来过吗？"],
	};
	const list = rolePrompts[role] || rolePrompts.expert;
	const text = list[asrSeq % list.length];
	asrSeq += 1;
	return { data: { text } };
}

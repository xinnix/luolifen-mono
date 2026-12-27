import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// 记录所有 storage 读写，验证体验态隔离
const storageMap = new Map<string, any>();
const touchedKeys: string[] = [];
const requestSpy = vi.fn(() => {
	throw new Error("体验模式不应发起任何真实网络请求");
});

(globalThis as any).uni = {
	getStorageSync: (k: string) => {
		touchedKeys.push("get:" + k);
		return storageMap.has(k) ? storageMap.get(k) : "";
	},
	setStorageSync: (k: string, v: any) => {
		touchedKeys.push("set:" + k);
		storageMap.set(k, v);
	},
	removeStorageSync: (k: string) => {
		touchedKeys.push("remove:" + k);
		storageMap.delete(k);
	},
	request: requestSpy,
	getSystemInfoSync: () => ({ platform: "devtools", system: "iOS", model: "", brand: "" }),
	showToast: () => undefined,
};

let state: typeof import("/@/mock/experience/state");
let handlers: typeof import("/@/mock/experience/handlers");

beforeAll(async () => {
	state = await import("/@/mock/experience/state");
	handlers = await import("/@/mock/experience/handlers");
});

beforeEach(() => {
	state.__resetExperienceStateForTest();
	storageMap.clear();
	touchedKeys.length = 0;
});

describe("体验角色人设与 scope 映射", () => {
	it("五角色齐备且 scope / identities 正确", () => {
		expect(state.EXPERIENCE_ROLE_ORDER).toEqual(["hq", "dealer", "guide", "manager", "expert"]);
		expect(state.EXPERIENCE_PERSONAS.hq.scope).toBe("HQ");
		expect(state.EXPERIENCE_PERSONAS.dealer.scope).toBe("DEALER");
		expect(state.EXPERIENCE_PERSONAS.manager.scope).toBe("STORE");
		expect(state.EXPERIENCE_PERSONAS.guide.scope).toBe("SELF");
		expect(state.EXPERIENCE_PERSONAS.guide.identities).toEqual(["guide"]);
		expect(state.EXPERIENCE_PERSONAS.expert.scope).toBe("SELF");
		expect(state.EXPERIENCE_PERSONAS.expert.identities).toEqual(["expert"]);
	});

	it("getExperienceStaff 与 MallSession.staff 同构", () => {
		state.startExperience("manager");
		const staff = state.getExperienceStaff() as any;
		expect(staff.name).toBe("陈立");
		expect(staff.scope).toBe("STORE");
		expect(staff.roleLabel).toBe("店长");
		expect(staff.store).toBe("清本美业·西湖店");
		expect(Array.isArray(staff.identities)).toBe(true);

		const session = state.getExperienceMallSession();
		expect(session.mallToken).toBe("experience-local");
		expect((session as any).staff.name).toBe("陈立");
	});
});

describe("体验态存储隔离", () => {
	it("进入体验只写 experience_session，退出只清该 key", () => {
		// 预置真实登录态，体验全程不得触碰
		storageMap.set("token", "real-token");
		storageMap.set("mall_session", { mallToken: "real" });
		storageMap.set("userInfo", { id: 9 });
		touchedKeys.length = 0;

		state.startExperience("guide");
		expect(state.isExperienceActive()).toBe(true);
		const writes = touchedKeys.filter((k) => k.startsWith("set:") || k.startsWith("remove:"));
		expect(writes).toEqual(["set:" + state.EXPERIENCE_STORAGE_KEY]);
		expect(storageMap.get("token")).toBe("real-token");
		expect(storageMap.get("mall_session")).toEqual({ mallToken: "real" });
		expect(storageMap.get("userInfo")).toEqual({ id: 9 });

		touchedKeys.length = 0;
		state.exitExperience();
		expect(state.isExperienceActive()).toBe(false);
		const after = touchedKeys.filter((k) => k.startsWith("set:") || k.startsWith("remove:"));
		expect(after).toEqual(["remove:" + state.EXPERIENCE_STORAGE_KEY]);
		expect(storageMap.get("token")).toBe("real-token");
		expect(storageMap.get(state.EXPERIENCE_STORAGE_KEY)).toBeUndefined();
	});
});

describe("体验模式本地 handlers", () => {
	it("today / tasks / health 按角色返回演示数据且不发真实请求", async () => {
		state.startExperience("dealer");
		const today: any = await handlers.experienceMallRequest("/api/staff/today", undefined, "GET");
		expect(today.success).toBe(true);
		expect(today.data.tasks.length).toBeGreaterThan(0);

		const tasks: any = await handlers.experienceMallRequest("/api/staff/tasks?status=PENDING", undefined, "GET");
		expect(Array.isArray(tasks.data)).toBe(true);

		const health: any = await handlers.experienceMallRequest("/api/staff/health?days=1", undefined, "GET");
		expect(health.data.scope).toBe("DEALER");
		expect(health.data.items.length).toBe(5);

		const overview: any = await handlers.experienceMallRequest("/api/staff/guide-overview/stores?days=30", undefined, "GET");
		expect(overview.data.summary.storeCount).toBe(5);

		// 总部视角有全量大盘指标
		state.startExperience("hq");
		const hqToday: any = await handlers.experienceMallRequest("/api/staff/today", undefined, "GET");
		expect(hqToday.data.metrics.length).toBe(4);
		const hqHealth: any = await handlers.experienceMallRequest("/api/staff/health?days=1", undefined, "GET");
		expect(hqHealth.data.scope).toBe("HQ");
		expect(hqHealth.data.items.length).toBe(5);

		// 店长只看本店健康
		state.startExperience("manager");
		const mgrHealth: any = await handlers.experienceMallRequest("/api/staff/health?days=1", undefined, "GET");
		expect(mgrHealth.data.scope).toBe("STORE");
		expect(mgrHealth.data.items.length).toBe(1);
		expect(mgrHealth.data.items[0].storeName).toBe("清本美业·西湖店");

		expect(requestSpy).not.toHaveBeenCalled();
	});

	it("美容师体验角色：数据速览追加我的顾客卡，数量与顾客列表 total 一致", async () => {
		const { resolveStaffForma } = await import("/@/utils/staff-roles");
		const { withMyCustomersMetric } = await import("/@/utils/today-metrics");

		state.startExperience("expert");
		const forma = resolveStaffForma(state.getExperienceStaff());
		expect(forma).toBe("beautician");

		const today: any = await handlers.experienceMallRequest("/api/staff/today", undefined, "GET");
		expect(today.data.metrics).toHaveLength(3);

		const list: any = await handlers.experienceMallRequest(
			"/api/staff/customers?page=1&pageSize=1",
			undefined,
			"GET"
		);
		expect(list.total).toBe(3);

		const shown = withMyCustomersMetric(today.data.metrics, forma, list.total);
		expect(shown).toHaveLength(4);
		expect(shown[3]).toEqual({ v: "3", l: "我的顾客" });

		// 美导同为 SELF 但形态是 trainer，不展示「我的顾客」
		state.startExperience("guide");
		const guideForma = resolveStaffForma(state.getExperienceStaff());
		expect(guideForma).toBe("trainer");
		expect(withMyCustomersMetric(today.data.metrics, guideForma, list.total)).toHaveLength(3);
		expect(requestSpy).not.toHaveBeenCalled();
	});

	it("未命中接口抛 EXPERIENCE_UNSUPPORTED，绝不外发", async () => {
		state.startExperience("expert");
		await expect(
			handlers.experienceMallRequest("/api/unknown/path", undefined, "GET")
		).rejects.toMatchObject({ code: "EXPERIENCE_UNSUPPORTED" });
		await expect(
			handlers.experienceLegacyRequest("/app/unknown/api", {}, "POST")
		).rejects.toMatchObject({ code: "EXPERIENCE_UNSUPPORTED" });
		expect(requestSpy).not.toHaveBeenCalled();
	});

	it("美导巡店签到写入本地 demo 状态且幂等", async () => {
		state.startExperience("guide");
		const stores: any = await handlers.experienceLegacyRequest("/app/staff/guide/stores", {}, "POST");
		expect(stores.stores.length).toBeGreaterThan(0);
		const first = stores.stores[0];

		const r1: any = await handlers.experienceLegacyRequest("/app/staff/guide/checkin", { storeId: first.storeId }, "POST");
		expect(r1.idempotent).toBe(false);
		const r2: any = await handlers.experienceLegacyRequest("/app/staff/guide/checkin", { storeId: first.storeId }, "POST");
		expect(r2.idempotent).toBe(true);
		expect(requestSpy).not.toHaveBeenCalled();
	});

	it("问小芬返回演示回复与跳转动作", async () => {
		state.startExperience("expert");
		const res: any = handlers.experienceChatSync("/api/staff/chat", {
			messages: [{ role: "user", content: "今天有哪些任务" }],
		});
		expect(res.reply).toContain("体验视角");
		expect(Array.isArray(res.actions)).toBe(true);
		expect(requestSpy).not.toHaveBeenCalled();
	});
});

describe("退出体验后的落点（B08 多人轮换）", () => {
	it("退出态回角色选择页、清空体验角色与 experience_session", () => {
		expect(state.EXPERIENCE_ROLES_URL).toBe("/pages/experience/index");
		expect(state.STAFF_LOGIN_URL).toBe("/pages/user/login");

		state.startExperience("expert");
		expect(state.experience.active).toBe(true);
		expect(state.getExperiencePersona()?.key).toBe("expert");

		state.exitExperience();
		expect(state.experience.active).toBe(false);
		expect(state.experience.role).toBe("");
		expect(state.getExperiencePersona()).toBeNull();
		expect(state.isExperienceActive()).toBe(false);
		expect(storageMap.has(state.EXPERIENCE_STORAGE_KEY)).toBe(false);
	});
});

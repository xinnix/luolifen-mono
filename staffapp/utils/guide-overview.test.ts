import { beforeAll, describe, expect, it, vi } from "vitest";

// 屏蔽 service 入口（其依赖链上有 vite 虚拟模块/uni 运行时），只测 normalize 纯函数。
vi.mock("/@/cool/service/index", () => ({ service: {} }));

// mall.ts 经 cool/utils 在模块顶层访问 uni（getSystemInfoSync），vitest 无 uni 运行时：
// 先挂最小 stub 再动态 import，只测 normalize 纯函数，不发请求。
(globalThis as any).uni = {
	getSystemInfoSync: () => ({ platform: "devtools", system: "iOS", model: "", brand: "" }),
	getStorageSync: () => "",
	setStorageSync: () => undefined,
	removeStorageSync: () => undefined,
};

let normalizeGuideOverview!: typeof import("/@/cool/service/mall").normalizeGuideOverview;
let normalizeGuideDetail!: typeof import("/@/cool/service/mall").normalizeGuideDetail;
let normalizeGuideStores!: typeof import("/@/cool/service/mall").normalizeGuideStores;
let normalizeGuideIdList!: typeof import("/@/cool/service/mall").normalizeGuideIdList;
let normalizeGuideStoreGuidesResult!: typeof import("/@/cool/service/mall").normalizeGuideStoreGuidesResult;

beforeAll(async () => {
	({
		normalizeGuideOverview,
		normalizeGuideDetail,
		normalizeGuideStores,
		normalizeGuideIdList,
		normalizeGuideStoreGuidesResult,
	} = await import("/@/cool/service/mall"));
});

describe("normalizeGuideOverview 美导巡店总览归一", () => {
	it("剥 TransformInterceptor 外壳并解析契约字段", () => {
		const res = normalizeGuideOverview({
			success: true,
			data: {
				scope: "DEALER",
				days: 30,
				dataDate: "2026-12-19",
				summary: {
					guideCount: 2,
					activeGuideCount: 1,
					storeCount: 5,
					visitedStoreCount: 3,
					visitRate: 0.6,
					redStoreCount: 1,
				},
				guides: [
					{
						guideExtId: 11,
						name: "张敏",
						guideCode: "G011",
						phoneTail: "8888",
						status: 1,
						ownerType: "DEALER",
						dealerId: 3,
						dealerName: "华东经销商",
						storeCount: 3,
						visitedStoreCount: 2,
						visitRate: 0.6667,
						lastVisitAt: "2026-12-19T09:00:00.000Z",
					},
				],
				stores: [
					{
						storeExternalId: 101,
						storeName: "西湖店",
						dealerId: 3,
						dealerName: "华东经销商",
						health: { totalScore: 86, grade: "GREEN" },
						managingGuides: [
							{
								guideExtId: 11,
								name: "张敏",
								ownerType: "DEALER",
								visited: true,
								lastVisitAt: "2026-12-19T09:00:00.000Z",
							},
							{
								guideExtId: 12,
								name: "李华",
								ownerType: "HQ",
								visited: false,
								lastVisitAt: null,
							},
						],
						visitCount: 2,
						visited: true,
						lastVisitAt: "2026-12-19T09:00:00.000Z",
					},
				],
			},
		});
		expect(res.scope).toBe("DEALER");
		expect(res.dataDate).toBe("2026-12-19");
		expect(res.summary).toEqual({
			guideCount: 2,
			activeGuideCount: 1,
			storeCount: 5,
			visitedStoreCount: 3,
			visitRate: 0.6,
			redStoreCount: 1,
		});
		expect(res.guides).toHaveLength(1);
		expect(res.guides[0]).toMatchObject({
			guideExtId: 11,
			name: "张敏",
			ownerType: "DEALER",
			visitRate: 0.6667,
		});
		expect(res.stores).toHaveLength(1);
		expect(res.stores[0].health).toEqual({ totalScore: 86, grade: "GREEN" });
		expect(res.stores[0].managingGuides.map((g) => g.ownerType)).toEqual(["DEALER", "HQ"]);
		expect(res.stores[0].visitCount).toBe(2);
	});

	it("空响应/坏数据给安全默认，不抛", () => {
		const res = normalizeGuideOverview(null, 7);
		expect(res.scope).toBe("DEALER");
		expect(res.days).toBe(7);
		expect(res.dataDate).toBe("");
		expect(res.summary).toEqual({
			guideCount: 0,
			activeGuideCount: 0,
			storeCount: 0,
			visitedStoreCount: 0,
			visitRate: null,
			redStoreCount: 0,
		});
		expect(res.guides).toEqual([]);
		expect(res.stores).toEqual([]);
	});

	it("缺关键 id 的行丢弃；健康两字段皆空归一为 null；HQ 形态保留", () => {
		const res = normalizeGuideOverview({
			scope: "hq",
			guides: [{ name: "无 id 美导" }, null, { guideExtId: "22", name: "王芳" }],
			stores: [
				null,
				{ storeName: "无 id 门店", health: {}, managingGuides: [] },
				{ storeExternalId: 9, storeName: "城西店", health: { totalScore: null, grade: "" } },
			],
		});
		expect(res.scope).toBe("HQ");
		expect(res.guides).toEqual([
			{
				guideExtId: 22,
				name: "王芳",
				guideCode: null,
				phoneTail: null,
				status: null,
				ownerType: "DEALER",
				dealerId: null,
				dealerName: null,
				storeCount: 0,
				visitedStoreCount: 0,
				visitRate: null,
				lastVisitAt: null,
			},
		]);
		expect(res.stores).toHaveLength(2);
		expect(res.stores[0].health).toBeNull();
		expect(res.stores[1].health).toBeNull();
		expect(res.stores[1].managingGuides).toEqual([]);
	});
});

describe("normalizeGuideDetail 单美导详情归一", () => {
	it("响应缺 guideExtId 时用请求 id 兜底", () => {
		const res = normalizeGuideDetail(
			{
				scope: "DEALER",
				days: 7,
				dataDate: "2026-12-19",
				guide: { name: "张敏", ownerType: "DEALER", storeCount: 2 },
				stores: [{ storeExternalId: 1, storeName: "A 店" }],
			},
			11,
			30
		);
		expect(res).not.toBeNull();
		expect(res!.guide.guideExtId).toBe(11);
		expect(res!.days).toBe(7);
		expect(res!.stores).toHaveLength(1);
	});

	it("缺 guide 对象返回 null（页面进错误态）", () => {
		expect(normalizeGuideDetail({ scope: "DEALER", stores: [] }, 11)).toBeNull();
		expect(normalizeGuideDetail(null, 0)).toBeNull();
	});
});

describe("normalizeGuideStores 下辖门店归一（item 113）", () => {
	it("剥壳并解析 healthDate/summary/guides/stores", () => {
		const res = normalizeGuideStores({
			success: true,
			data: {
				scope: "HQ",
				days: 7,
				dataDate: "2026-12-19",
				healthDate: "2026-12-18",
				summary: {
					guideCount: 3,
					activeGuideCount: 2,
					visitRate: 0.5,
					visitedStoreCount: 4,
					boundStoreCount: 6,
					storeCount: 8,
					redStoreCount: 1,
				},
				guides: [{ guideExtId: 7, name: "张敏", ownerType: "HQ", storeCount: 2 }],
				stores: [
					{
						storeExternalId: 101,
						storeName: "西湖店",
						dealerId: 3,
						dealerName: "华东经销商",
						health: { totalScore: 45, grade: "RED" },
						managingGuides: [{ guideExtId: 7, name: "张敏", ownerType: "HQ" }],
						visitCount: 1,
						visited: true,
						lastVisitAt: "2026-12-19T09:00:00.000Z",
					},
				],
			},
		});
		expect(res.scope).toBe("HQ");
		expect(res.days).toBe(7);
		expect(res.dataDate).toBe("2026-12-19");
		expect(res.healthDate).toBe("2026-12-18");
		expect(res.summary).toEqual({
			guideCount: 3,
			activeGuideCount: 2,
			visitRate: 0.5,
			visitedStoreCount: 4,
			boundStoreCount: 6,
			storeCount: 8,
			redStoreCount: 1,
		});
		expect(res.guides).toHaveLength(1);
		expect(res.stores).toHaveLength(1);
		expect(res.stores[0].health).toEqual({ totalScore: 45, grade: "RED" });
		expect(res.stores[0].managingGuides[0].name).toBe("张敏");
	});

	it("空响应/坏数据给安全默认，不抛", () => {
		const res = normalizeGuideStores(null, 7);
		expect(res.scope).toBe("DEALER");
		expect(res.days).toBe(7);
		expect(res.dataDate).toBe("");
		expect(res.healthDate).toBe("");
		expect(res.summary).toEqual({
			guideCount: 0,
			activeGuideCount: 0,
			visitRate: null,
			visitedStoreCount: 0,
			boundStoreCount: 0,
			storeCount: 0,
			redStoreCount: 0,
		});
		expect(res.guides).toEqual([]);
		expect(res.stores).toEqual([]);
	});
});

describe("normalizeGuideIdList / normalizeGuideStoreGuidesResult 写接口归一", () => {
	it("id 列表去空去重只留正整数", () => {
		expect(normalizeGuideIdList([3, "5", 3, 0, -1, null, 2.5, "abc", 8])).toEqual([3, 5, 8]);
		expect(normalizeGuideIdList(undefined)).toEqual([]);
		expect(normalizeGuideIdList({ items: [1, 2] })).toEqual([1, 2]);
	});

	it("指定美导响应缺字段时用请求值兜底", () => {
		expect(normalizeGuideStoreGuidesResult({ ok: true }, 101, [7, 8])).toEqual({
			ok: true,
			storeExternalId: 101,
			guideExtIds: [7, 8],
		});
		expect(
			normalizeGuideStoreGuidesResult(
				{ success: true, data: { ok: true, storeExternalId: 102, guideExtIds: [9] } },
				101,
				[7]
			)
		).toEqual({ ok: true, storeExternalId: 102, guideExtIds: [9] });
		expect(normalizeGuideStoreGuidesResult({ ok: false }, 101, [7]).ok).toBe(false);
	});
});

import { describe, expect, it, vi } from "vitest";
import { runGuardedRequest, shouldLoadGuideStores, shouldLoadStoreHealth } from "./today-requests";

describe("shouldLoadStoreHealth 首页本店健康请求门控", () => {
	it("店长与美导形态允许请求", () => {
		expect(shouldLoadStoreHealth("manager")).toBe(true);
		expect(shouldLoadStoreHealth("trainer")).toBe(true);
	});

	it("美容师、经销商负责人与其他未知形态不请求（避免 403）", () => {
		expect(shouldLoadStoreHealth("beautician")).toBe(false);
		expect(shouldLoadStoreHealth("owner")).toBe(false);
		expect(shouldLoadStoreHealth(null)).toBe(false);
	});
});

describe("shouldLoadGuideStores 首页经销商看板请求门控", () => {
	it("仅经销商负责人形态允许请求", () => {
		expect(shouldLoadGuideStores("owner")).toBe(true);
	});

	it("其他形态不请求（避免 403）", () => {
		expect(shouldLoadGuideStores("manager")).toBe(false);
		expect(shouldLoadGuideStores("trainer")).toBe(false);
		expect(shouldLoadGuideStores("beautician")).toBe(false);
		expect(shouldLoadGuideStores(null)).toBe(false);
	});
});

describe("runGuardedRequest 静默请求与防串号", () => {
	it("成功时在序号仍为最新时回调 onSuccess", async () => {
		const onSuccess = vi.fn();
		const onFailure = vi.fn();
		await runGuardedRequest({
			seq: 1,
			getCurrentSeq: () => 1,
			request: async () => ({ value: 42 }),
			onSuccess,
			onFailure,
		});
		expect(onSuccess).toHaveBeenCalledWith({ value: 42 });
		expect(onFailure).not.toHaveBeenCalled();
	});

	it("请求拒绝时不外抛，回调 onFailure 供调用方置空状态", async () => {
		const onSuccess = vi.fn();
		const onFailure = vi.fn();
		const rejected = Promise.reject(new Error("403 forbidden"));
		const run = runGuardedRequest({
			seq: 1,
			getCurrentSeq: () => 1,
			request: () => rejected,
			onSuccess,
			onFailure,
		});
		await expect(run).resolves.toBeUndefined();
		expect(onSuccess).not.toHaveBeenCalled();
		expect(onFailure).toHaveBeenCalledTimes(1);
	});

	it("请求同步抛错也按失败静默处理", async () => {
		const onSuccess = vi.fn();
		const onFailure = vi.fn();
		const run = runGuardedRequest({
			seq: 1,
			getCurrentSeq: () => 1,
			request: () => {
				throw new Error("sync boom");
			},
			onSuccess,
			onFailure,
		});
		await expect(run).resolves.toBeUndefined();
		expect(onSuccess).not.toHaveBeenCalled();
		expect(onFailure).toHaveBeenCalledTimes(1);
	});

	it("序号已过期时成功与失败回调都不触发（防切换串号）", async () => {
		let currentSeq = 1;
		const onSuccess = vi.fn();
		const onFailure = vi.fn();
		const pending = runGuardedRequest({
			seq: 1,
			getCurrentSeq: () => currentSeq,
			request: async () => "stale-data",
			onSuccess,
			onFailure,
		});
		currentSeq = 2;
		await pending;
		expect(onSuccess).not.toHaveBeenCalled();
		expect(onFailure).not.toHaveBeenCalled();

		const pendingFail = runGuardedRequest({
			seq: 1,
			getCurrentSeq: () => currentSeq,
			request: () => Promise.reject(new Error("stale-fail")),
			onSuccess,
			onFailure,
		});
		await expect(pendingFail).resolves.toBeUndefined();
		expect(onSuccess).not.toHaveBeenCalled();
		expect(onFailure).not.toHaveBeenCalled();
	});
});

import { describe, expect, it } from "vitest";
import {
	mockSettlementLedgers,
	mockSettlementLedgerSummary,
	mockSettlementList,
} from "/@/mock/settlement";

/**
 * 分账明细本地 mock 数据契约测试：
 * 四个角色都有不同状态的流水，summary 与列表同源，筛选/分页行为符合接口口径。
 */

const ROLE_EXPECT: Array<{ roleKey: string; viewerRole: string }> = [
	{ roleKey: "dealer", viewerRole: "DEALER" },
	{ roleKey: "manager", viewerRole: "STORE" },
	{ roleKey: "guide", viewerRole: "BEAUTICIAN" },
	{ roleKey: "expert", viewerRole: "BEAUTICIAN" },
	{ roleKey: "hq", viewerRole: "HQ" },
];

describe("mockSettlementLedgers 四角色流水", () => {
	it.each(ROLE_EXPECT)("$roleKey 覆盖三种状态且 viewerRole 正确", ({ roleKey, viewerRole }) => {
		const res = mockSettlementLedgers(roleKey, { status: "ALL", page: 1, pageSize: 50 });
		expect(res.list.length).toBeGreaterThanOrEqual(3);
		expect(res.total).toBe(res.list.length);
		expect(res.page).toBe(1);
		expect(res.pageSize).toBe(50);
		const statuses = new Set(res.list.map((it) => it.status));
		expect(statuses.has("PENDING")).toBe(true);
		expect(statuses.has("IN_BATCH")).toBe(true);
		expect(statuses.has("SETTLED")).toBe(true);
		for (const it of res.list) {
			expect(it.viewerRole).toBe(viewerRole);
			expect(it.id).toBeTruthy();
			expect(it.orderNo).toBeTruthy();
			expect(Number.isFinite(it.calcBaseFen)).toBe(true);
			expect(Number.isFinite(it.feeRateBps)).toBe(true);
			expect(Number.isFinite(it.feeAmountFen)).toBe(true);
			if (it.status === "PENDING") {
				expect(it.shareBatchId).toBeNull();
			} else {
				expect(it.shareBatchId).toBeTruthy();
				expect(it.shareBatchNo).toBeTruthy();
			}
		}
	});

	it("含手续费示例流水，份额按扣除手续费后的可分配基数计算", () => {
		for (const { roleKey } of ROLE_EXPECT) {
			const res = mockSettlementLedgers(roleKey, { status: "ALL", page: 1, pageSize: 50 });
			const withFee = res.list.filter((it) => (it.feeRateBps ?? 0) > 0);
			expect(withFee.length).toBeGreaterThan(0);
			for (const it of withFee) {
				expect(it.feeRateBps).toBe(60);
				expect(it.feeAmountFen).toBe(Math.round((it.calcBaseFen * 60) / 10000));
				expect(it.brandAmountFen).toBe(
					it.calcBaseFen -
						(it.feeAmountFen ?? 0) -
						it.dealerAmountFen -
						it.storeAmountFen -
						(it.beauticianAmountFen ?? 0)
				);
			}
		}
	});

	it("HQ 视角 viewerAmountFen 为 null（按分账总览）", () => {
		const res = mockSettlementLedgers("hq", { status: "ALL", page: 1, pageSize: 50 });
		for (const it of res.list) {
			expect(it.viewerAmountFen).toBeNull();
		}
	});

	it("非 HQ 角色均带本人分得金额", () => {
		for (const roleKey of ["dealer", "manager", "guide", "expert"]) {
			const res = mockSettlementLedgers(roleKey, { status: "ALL", page: 1, pageSize: 50 });
			for (const it of res.list) {
				expect(typeof it.viewerAmountFen).toBe("number");
				expect(it.viewerAmountFen).toBeGreaterThan(0);
			}
		}
	});
});

describe("mockSettlementLedgers 筛选与分页", () => {
	it("按状态筛选只返回对应状态，summary 保持全量", () => {
		const all = mockSettlementLedgers("dealer", { status: "ALL", page: 1, pageSize: 50 });
		const pending = mockSettlementLedgers("dealer", { status: "PENDING", page: 1, pageSize: 50 });
		expect(pending.list.length).toBeGreaterThan(0);
		expect(pending.list.every((it) => it.status === "PENDING")).toBe(true);
		expect(pending.total).toBe(pending.list.length);
		expect(pending.summary).toEqual(all.summary);

		const inBatch = mockSettlementLedgers("dealer", { status: "IN_BATCH", page: 1, pageSize: 50 });
		expect(inBatch.list.every((it) => it.status === "IN_BATCH")).toBe(true);
		const settled = mockSettlementLedgers("dealer", { status: "SETTLED", page: 1, pageSize: 50 });
		expect(settled.list.every((it) => it.status === "SETTLED")).toBe(true);
	});

	it("分页切片正确，total 为筛选后总数", () => {
		const page1 = mockSettlementLedgers("manager", { status: "ALL", page: 1, pageSize: 2 });
		const page2 = mockSettlementLedgers("manager", { status: "ALL", page: 2, pageSize: 2 });
		expect(page1.list).toHaveLength(2);
		expect(page1.total).toBeGreaterThan(2);
		expect(page2.page).toBe(2);
		expect(page2.list.length).toBeGreaterThan(0);
		expect(page2.list[0].id).not.toBe(page1.list[0].id);
		expect(page2.total).toBe(page1.total);
	});

	it("未知状态按全部处理（或返回空）且不抛错", () => {
		const res = mockSettlementLedgers("guide", { status: "WHATEVER", page: 1, pageSize: 20 });
		expect(res.list).toEqual([]);
		expect(res.total).toBe(0);
		const noStatus = mockSettlementLedgers("guide", {});
		expect(noStatus.list.length).toBeGreaterThan(0);
	});
});

describe("mockSettlementLedgers summary", () => {
	it("summary 与批次列表 summary 同源（契约：同批次列表 summary）", () => {
		for (const { roleKey } of ROLE_EXPECT) {
			const res = mockSettlementLedgers(roleKey, { status: "ALL", page: 1, pageSize: 50 });
			expect(res.summary).toEqual(mockSettlementList(roleKey, { page: 1, pageSize: 1 }).summary);
		}
	});

	it("mockSettlementLedgerSummary 与列表 summary 同源", () => {
		for (const { roleKey } of ROLE_EXPECT) {
			const res = mockSettlementLedgers(roleKey, { status: "ALL", page: 1, pageSize: 20 });
			expect(mockSettlementLedgerSummary(roleKey)).toEqual(res.summary);
		}
	});

	it("空角色兜底不抛错", () => {
		expect(mockSettlementLedgerSummary(null).pendingAmountFen).toBeGreaterThanOrEqual(0);
		const res = mockSettlementLedgers(null, { status: "ALL", page: 1, pageSize: 20 });
		expect(res.list.length).toBeGreaterThan(0);
	});
});

import { reactive } from "vue";
import {
	normalizeSettlementBatch,
	normalizeSettlementLedger,
	normalizeSettlementSummary,
	type SettlementBatchDetail,
	type SettlementBatchItemView,
	type SettlementBatchListResult,
	type SettlementBatchView,
	type SettlementLedgerItemView,
	type SettlementLedgerListResult,
} from "/@/utils/settlement";

/**
 * 分账结算批次本地 mock 数据。
 *
 * 两个入口共用：
 * - VITE_STAFF_MOCK=1 演示页（pages/settlement/batches、batch-detail）动态 import；
 * - 体验模式（mock/experience/handlers.ts 的 experienceMallRequest 分发）。
 * 只做内存态，不读写任何真实登录态 / 不访问网络。
 */

export type MockSettlementRoleKind = "dealer" | "manager" | "employee" | "hq";

/** 演示角色键（guide/manager/dealer/hq/expert）→ 结算角色 */
export function mockSettlementRoleKind(roleKey: string | null | undefined): MockSettlementRoleKind {
	const key = String(roleKey || "").toLowerCase();
	if (key === "dealer") return "dealer";
	if (key === "manager") return "manager";
	if (key === "hq") return "hq";
	return "employee";
}

interface MockSeedBatch {
	batch: any;
	items: any[];
}

function makeItems(
	batchId: string,
	list: Array<{
		orderNo: string;
		source: string;
		calcBaseFen: number;
		amountFen: number;
		recordedAt: string;
	}>
): any[] {
	return list.map((it, idx) => ({
		id: `${batchId}-i${idx + 1}`,
		ledgerId: `${batchId}-l${idx + 1}`,
		orderNo: it.orderNo,
		orderSource: it.source,
		calcBaseFen: it.calcBaseFen,
		amountFen: it.amountFen,
		recordedAt: it.recordedAt,
		ledgerStatus: "PENDING",
	}));
}

function seeds(): MockSeedBatch[] {
	return [
		// ---- 经销商 ----
		{
			batch: {
				id: "mock-batch-dealer-draft",
				batchNo: "PB20261227-0001",
				beneficiaryType: "DEALER",
				beneficiaryKey: "2",
				beneficiaryName: "杭州区域经销商（体验）",
				periodStart: "2026-12-01T00:00:00.000Z",
				periodEnd: "2026-12-27T00:00:00.000Z",
				orderCount: 3,
				totalAmountFen: 23660,
				status: "DRAFT",
				createdAt: "2026-12-27T02:00:00.000Z",
				updatedAt: "2026-12-27T02:00:00.000Z",
			},
			items: makeItems("mock-batch-dealer-draft", [
				{
					orderNo: "ML202612230001",
					source: "MINIAPP",
					calcBaseFen: 39800,
					amountFen: 7960,
					recordedAt: "2026-12-23T02:00:00.000Z",
				},
				{
					orderNo: "ML202612240012",
					source: "STORE",
					calcBaseFen: 39600,
					amountFen: 7920,
					recordedAt: "2026-12-24T05:20:00.000Z",
				},
				{
					orderNo: "ML202612250007",
					source: "KF_SESSION",
					calcBaseFen: 38900,
					amountFen: 7780,
					recordedAt: "2026-12-25T08:10:00.000Z",
				},
			]),
		},
		{
			batch: {
				id: "mock-batch-dealer-settled",
				batchNo: "PB20261220-0003",
				beneficiaryType: "DEALER",
				beneficiaryKey: "2",
				beneficiaryName: "杭州区域经销商（体验）",
				periodStart: "2026-11-21T00:00:00.000Z",
				periodEnd: "2026-12-01T00:00:00.000Z",
				orderCount: 2,
				totalAmountFen: 15840,
				status: "SETTLED",
				invoiceNo: "FP20261220001",
				invoiceAmountFen: 15840,
				invoicedAt: "2026-12-20T03:00:00.000Z",
				invoiceRemark: "电子发票",
				invoiceImageUrls: ["https://mock.local/settlement/invoice-1.png"],
				settlementMethod: "OFFLINE",
				settledAt: "2026-12-21T06:00:00.000Z",
				settleNote: "已线下打款",
				createdAt: "2026-12-20T01:00:00.000Z",
				updatedAt: "2026-12-21T06:00:00.000Z",
			},
			items: makeItems("mock-batch-dealer-settled", [
				{
					orderNo: "ML202612180003",
					source: "MINIAPP",
					calcBaseFen: 39800,
					amountFen: 7960,
					recordedAt: "2026-12-18T02:00:00.000Z",
				},
				{
					orderNo: "ML202612190021",
					source: "STORE",
					calcBaseFen: 39400,
					amountFen: 7880,
					recordedAt: "2026-12-19T07:30:00.000Z",
				},
			]),
		},
		// ---- 店长 / 门店 ----
		{
			batch: {
				id: "mock-batch-store-draft",
				batchNo: "PB20261227-0002",
				beneficiaryType: "STORE",
				beneficiaryKey: "3",
				beneficiaryName: "清本美业·西湖店",
				periodStart: "2026-12-01T00:00:00.000Z",
				periodEnd: "2026-12-27T00:00:00.000Z",
				orderCount: 3,
				totalAmountFen: 11880,
				status: "DRAFT",
				createdAt: "2026-12-27T02:10:00.000Z",
				updatedAt: "2026-12-27T02:10:00.000Z",
			},
			items: makeItems("mock-batch-store-draft", [
				{
					orderNo: "ML202612230001",
					source: "MINIAPP",
					calcBaseFen: 39800,
					amountFen: 3980,
					recordedAt: "2026-12-23T02:00:00.000Z",
				},
				{
					orderNo: "ML202612240012",
					source: "STORE",
					calcBaseFen: 39600,
					amountFen: 3960,
					recordedAt: "2026-12-24T05:20:00.000Z",
				},
				{
					orderNo: "ML202612260005",
					source: "STORE_COUPON",
					calcBaseFen: 39400,
					amountFen: 3940,
					recordedAt: "2026-12-26T03:05:00.000Z",
				},
			]),
		},
		{
			batch: {
				id: "mock-batch-store-invoiced",
				batchNo: "PB20261222-0002",
				beneficiaryType: "STORE",
				beneficiaryKey: "3",
				beneficiaryName: "清本美业·西湖店",
				orderCount: 2,
				totalAmountFen: 7920,
				status: "INVOICED",
				invoiceNo: "FP20261222001",
				invoiceAmountFen: 7920,
				invoicedAt: "2026-12-22T04:00:00.000Z",
				invoiceRemark: "已提交，等待总部放行",
				invoiceImageUrls: ["https://mock.local/settlement/invoice-2.png"],
				createdAt: "2026-12-22T01:00:00.000Z",
				updatedAt: "2026-12-22T04:00:00.000Z",
			},
			items: makeItems("mock-batch-store-invoiced", [
				{
					orderNo: "ML202612200011",
					source: "MINIAPP",
					calcBaseFen: 39800,
					amountFen: 3980,
					recordedAt: "2026-12-20T02:00:00.000Z",
				},
				{
					orderNo: "ML202612210008",
					source: "STORE",
					calcBaseFen: 39400,
					amountFen: 3940,
					recordedAt: "2026-12-21T06:00:00.000Z",
				},
			]),
		},
		{
			batch: {
				id: "mock-batch-store-settled",
				batchNo: "PB20261210-0004",
				beneficiaryType: "STORE",
				beneficiaryKey: "3",
				beneficiaryName: "清本美业·西湖店",
				orderCount: 2,
				totalAmountFen: 7960,
				status: "SETTLED",
				invoiceNo: "FP20261210001",
				invoiceAmountFen: 7960,
				invoicedAt: "2026-12-10T03:00:00.000Z",
				invoiceImageUrls: ["https://mock.local/settlement/invoice-3.png"],
				settlementMethod: "OFFLINE",
				settledAt: "2026-12-11T05:00:00.000Z",
				settleNote: "总部线下放行",
				createdAt: "2026-12-10T01:00:00.000Z",
				updatedAt: "2026-12-11T05:00:00.000Z",
			},
			items: makeItems("mock-batch-store-settled", [
				{
					orderNo: "ML202612080002",
					source: "MINIAPP",
					calcBaseFen: 39800,
					amountFen: 3980,
					recordedAt: "2026-12-08T02:00:00.000Z",
				},
				{
					orderNo: "ML202612090015",
					source: "STORE_COUPON",
					calcBaseFen: 39800,
					amountFen: 3980,
					recordedAt: "2026-12-09T05:00:00.000Z",
				},
			]),
		},
		// ---- 美容师 / 美导（只读本人） ----
		{
			batch: {
				id: "mock-batch-beauty-draft",
				batchNo: "PB20261227-0003",
				beneficiaryType: "BEAUTICIAN",
				beneficiaryKey: "1001",
				beneficiaryName: "陈静",
				periodStart: "2026-12-01T00:00:00.000Z",
				periodEnd: "2026-12-27T00:00:00.000Z",
				orderCount: 2,
				totalAmountFen: 3980,
				status: "DRAFT",
				createdAt: "2026-12-27T02:20:00.000Z",
				updatedAt: "2026-12-27T02:20:00.000Z",
			},
			items: makeItems("mock-batch-beauty-draft", [
				{
					orderNo: "ML202612230001",
					source: "MINIAPP",
					calcBaseFen: 39800,
					amountFen: 1990,
					recordedAt: "2026-12-23T02:00:00.000Z",
				},
				{
					orderNo: "ML202612250007",
					source: "KF_SESSION",
					calcBaseFen: 39800,
					amountFen: 1990,
					recordedAt: "2026-12-25T08:10:00.000Z",
				},
			]),
		},
		{
			batch: {
				id: "mock-batch-beauty-settled",
				batchNo: "PB20261215-0005",
				beneficiaryType: "BEAUTICIAN",
				beneficiaryKey: "1001",
				beneficiaryName: "陈静",
				orderCount: 1,
				totalAmountFen: 1990,
				status: "SETTLED",
				settlementMethod: "OFFLINE",
				settledAt: "2026-12-16T03:00:00.000Z",
				settleNote: "门店代发",
				createdAt: "2026-12-15T01:00:00.000Z",
				updatedAt: "2026-12-16T03:00:00.000Z",
			},
			items: makeItems("mock-batch-beauty-settled", [
				{
					orderNo: "ML202612140006",
					source: "MINIAPP",
					calcBaseFen: 39800,
					amountFen: 1990,
					recordedAt: "2026-12-14T02:00:00.000Z",
				},
			]),
		},
	];
}

const seedData = seeds();

/** 体验/演示模式下提交的发票覆盖态（内存） */
const invoiceOverrides = reactive<Record<string, any>>({});

function roleBatches(kind: MockSettlementRoleKind): MockSeedBatch[] {
	if (kind === "hq") return seedData;
	if (kind === "dealer") return seedData.filter((s) => s.batch.beneficiaryType === "DEALER");
	if (kind === "manager") return seedData.filter((s) => s.batch.beneficiaryType === "STORE");
	return seedData.filter((s) => s.batch.beneficiaryType === "BEAUTICIAN");
}

function withOverride(batch: any): SettlementBatchView {
	const over = invoiceOverrides[batch.id];
	return normalizeSettlementBatch(over ? { ...batch, ...over } : batch);
}

function summaryOf(batches: SettlementBatchView[]) {
	let pendingAmountFen = 0;
	let inBatchAmountFen = 0;
	let settledAmountFen = 0;
	let pendingOrderCount = 0;
	for (const b of batches) {
		const status = String(b.status || "").toUpperCase();
		if (status === "DRAFT") {
			pendingAmountFen += b.totalAmountFen;
			pendingOrderCount += b.orderCount;
		}
		if (status === "DRAFT" || status === "INVOICED" || status === "EXECUTING" || status === "PARTIAL_FAILED") {
			inBatchAmountFen += b.totalAmountFen;
		}
		if (status === "SETTLED") {
			settledAmountFen += b.totalAmountFen;
		}
	}
	return normalizeSettlementSummary({
		pendingAmountFen,
		settledAmountFen,
		pendingOrderCount,
		inBatchAmountFen,
	});
}

/** 列表（按角色范围 + 状态筛选 + 分页） */
export function mockSettlementList(
	roleKey: string | null | undefined,
	params: { status?: string; page?: number; pageSize?: number } = {}
): SettlementBatchListResult {
	const kind = mockSettlementRoleKind(roleKey);
	const all = roleBatches(kind);
	const status = String(params.status || "").toUpperCase();
	const filtered = status
		? all.filter((s) => String(withOverride(s.batch).status).toUpperCase() === status)
		: all;
	const page = Math.max(1, Number(params.page) || 1);
	const pageSize = Math.max(1, Number(params.pageSize) || 20);
	const start = (page - 1) * pageSize;
	const list = filtered.slice(start, start + pageSize).map((s) => withOverride(s.batch));
	return {
		list,
		total: filtered.length,
		summary: summaryOf(all.map((s) => withOverride(s.batch))),
	};
}

/** 详情（含明细） */
export function mockSettlementDetail(
	roleKey: string | null | undefined,
	id: string
): SettlementBatchDetail {
	const kind = mockSettlementRoleKind(roleKey);
	const hit = roleBatches(kind).find(
		(s) => s.batch.id === id || s.batch.batchNo === id
	);
	if (!hit) {
		const err: any = new Error("结算批次不存在或无权查看");
		err.statusCode = 404;
		throw err;
	}
	return {
		batch: withOverride(hit.batch),
		items: hit.items.map((it: any) => ({ ...it })) as SettlementBatchItemView[],
	};
}

/** 提交发票（演示态）：仅 DEALER/STORE + 本人范围 + DRAFT */
export function mockSettlementSubmitInvoice(
	roleKey: string | null | undefined,
	id: string,
	input: {
		invoiceNo: string;
		invoiceAmountFen: number;
		invoicedAt: string;
		invoiceRemark?: string;
		invoiceImageUrls: string[];
	}
): SettlementBatchView {
	const kind = mockSettlementRoleKind(roleKey);
	const hit = roleBatches(kind).find((s) => s.batch.id === id);
	if (!hit) {
		const err: any = new Error("结算批次不存在或无权查看");
		err.statusCode = 404;
		throw err;
	}
	const current = withOverride(hit.batch);
	if (kind !== "dealer" && kind !== "manager") {
		const err: any = new Error("当前角色不可提交发票");
		err.statusCode = 403;
		throw err;
	}
	if (String(current.status).toUpperCase() !== "DRAFT") {
		const err: any = new Error("仅待开票批次可提交发票");
		err.statusCode = 400;
		throw err;
	}
	const next = {
		status: "INVOICED",
		invoiceNo: String(input.invoiceNo || "").trim(),
		invoiceAmountFen: Number(input.invoiceAmountFen) || 0,
		invoicedAt: input.invoicedAt || new Date().toISOString(),
		invoiceRemark: input.invoiceRemark || null,
		invoiceImageUrls: Array.isArray(input.invoiceImageUrls) ? input.invoiceImageUrls : [],
		updatedAt: new Date().toISOString(),
	};
	invoiceOverrides[hit.batch.id] = next;
	return withOverride(hit.batch);
}

/** 测试/重新进入体验时清空内存覆盖态 */
export function resetMockSettlement() {
	for (const key of Object.keys(invoiceOverrides)) delete invoiceOverrides[key];
}

// ============================================
// 订单级分账明细（item 176，B 方案）本地 mock
// 契约：GET /api/staff/settlement/ledgers?status=ALL|PENDING|IN_BATCH|SETTLED&page=&pageSize=
//   → { list, total, page, pageSize, summary }
// 四个角色（dealer/manager/employee=guide·expert/hq）各有不同状态的流水，
// 在批/已结流水挂上现有 mock 批次 id，便于下钻 batch-detail。
// ============================================

interface MockLedgerSeed {
	orderNo: string;
	source: string;
	status: "PENDING" | "IN_BATCH" | "SETTLED";
	/** 分账基数（分）：订单金额 */
	calcBaseFen: number;
	/** 手续费率（bps），缺省 = 无手续费老数据 */
	feeRateBps?: number;
	recordedAt: string;
	shareBatchId?: string | null;
	shareBatchNo?: string | null;
	shareSettleState?: string | null;
	settledAt?: string | null;
	settleNote?: string | null;
}

const LEDGER_SEEDS: Record<MockSettlementRoleKind, MockLedgerSeed[]> = {
	dealer: [
		{
			orderNo: "ML202612260031",
			source: "MINIAPP",
			status: "PENDING",
			calcBaseFen: 39800,
			feeRateBps: 60,
			recordedAt: "2026-12-26T04:00:00.000Z",
		},
		{
			orderNo: "ML202612260018",
			source: "STORE",
			status: "PENDING",
			calcBaseFen: 39600,
			recordedAt: "2026-12-26T02:30:00.000Z",
		},
		{
			orderNo: "ML202612230001",
			source: "MINIAPP",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			recordedAt: "2026-12-23T02:00:00.000Z",
			shareBatchId: "mock-batch-dealer-draft",
			shareBatchNo: "PB20261227-0001",
			shareSettleState: "DRAFT",
		},
		{
			orderNo: "ML202612240012",
			source: "STORE",
			status: "IN_BATCH",
			calcBaseFen: 39600,
			recordedAt: "2026-12-24T05:20:00.000Z",
			shareBatchId: "mock-batch-dealer-draft",
			shareBatchNo: "PB20261227-0001",
			shareSettleState: "DRAFT",
		},
		{
			orderNo: "ML202612180003",
			source: "MINIAPP",
			status: "SETTLED",
			calcBaseFen: 39800,
			recordedAt: "2026-12-18T02:00:00.000Z",
			shareBatchId: "mock-batch-dealer-settled",
			shareBatchNo: "PB20261220-0003",
			shareSettleState: "SETTLED",
			settledAt: "2026-12-21T06:00:00.000Z",
			settleNote: "已线下打款",
		},
		{
			orderNo: "ML202612190021",
			source: "STORE",
			status: "SETTLED",
			calcBaseFen: 39400,
			recordedAt: "2026-12-19T07:30:00.000Z",
			shareBatchId: "mock-batch-dealer-settled",
			shareBatchNo: "PB20261220-0003",
			shareSettleState: "SETTLED",
			settledAt: "2026-12-21T06:00:00.000Z",
			settleNote: "已线下打款",
		},
	],
	manager: [
		{
			orderNo: "ML202612260005",
			source: "STORE_COUPON",
			status: "PENDING",
			calcBaseFen: 39400,
			feeRateBps: 60,
			recordedAt: "2026-12-26T03:05:00.000Z",
		},
		{
			orderNo: "ML202612230001",
			source: "MINIAPP",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			recordedAt: "2026-12-23T02:00:00.000Z",
			shareBatchId: "mock-batch-store-draft",
			shareBatchNo: "PB20261227-0002",
			shareSettleState: "DRAFT",
		},
		{
			orderNo: "ML202612240012",
			source: "STORE",
			status: "IN_BATCH",
			calcBaseFen: 39600,
			recordedAt: "2026-12-24T05:20:00.000Z",
			shareBatchId: "mock-batch-store-draft",
			shareBatchNo: "PB20261227-0002",
			shareSettleState: "DRAFT",
		},
		{
			orderNo: "ML202612200011",
			source: "MINIAPP",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			recordedAt: "2026-12-20T02:00:00.000Z",
			shareBatchId: "mock-batch-store-invoiced",
			shareBatchNo: "PB20261222-0002",
			shareSettleState: "INVOICED",
		},
		{
			orderNo: "ML202612080002",
			source: "MINIAPP",
			status: "SETTLED",
			calcBaseFen: 39800,
			recordedAt: "2026-12-08T02:00:00.000Z",
			shareBatchId: "mock-batch-store-settled",
			shareBatchNo: "PB20261210-0004",
			shareSettleState: "SETTLED",
			settledAt: "2026-12-11T05:00:00.000Z",
			settleNote: "总部线下放行",
		},
	],
	employee: [
		{
			orderNo: "ML202612260021",
			source: "MINIAPP",
			status: "PENDING",
			calcBaseFen: 39800,
			feeRateBps: 60,
			recordedAt: "2026-12-26T05:00:00.000Z",
		},
		{
			orderNo: "ML202612260009",
			source: "KF_SESSION",
			status: "PENDING",
			calcBaseFen: 39800,
			recordedAt: "2026-12-26T01:10:00.000Z",
		},
		{
			orderNo: "ML202612230001",
			source: "MINIAPP",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			recordedAt: "2026-12-23T02:00:00.000Z",
			shareBatchId: "mock-batch-beauty-draft",
			shareBatchNo: "PB20261227-0003",
			shareSettleState: "DRAFT",
		},
		{
			orderNo: "ML202612250007",
			source: "KF_SESSION",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			recordedAt: "2026-12-25T08:10:00.000Z",
			shareBatchId: "mock-batch-beauty-draft",
			shareBatchNo: "PB20261227-0003",
			shareSettleState: "DRAFT",
		},
		{
			orderNo: "ML202612140006",
			source: "MINIAPP",
			status: "SETTLED",
			calcBaseFen: 39800,
			recordedAt: "2026-12-14T02:00:00.000Z",
			shareBatchId: "mock-batch-beauty-settled",
			shareBatchNo: "PB20261215-0005",
			shareSettleState: "SETTLED",
			settledAt: "2026-12-16T03:00:00.000Z",
			settleNote: "门店代发",
		},
	],
	hq: [
		{
			orderNo: "ML202612260031",
			source: "MINIAPP",
			status: "PENDING",
			calcBaseFen: 39800,
			feeRateBps: 60,
			recordedAt: "2026-12-26T04:00:00.000Z",
		},
		{
			orderNo: "ML202612230001",
			source: "MINIAPP",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			recordedAt: "2026-12-23T02:00:00.000Z",
			shareBatchId: "mock-batch-dealer-draft",
			shareBatchNo: "PB20261227-0001",
			shareSettleState: "DRAFT",
		},
		{
			orderNo: "ML202612200011",
			source: "MINIAPP",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			recordedAt: "2026-12-20T02:00:00.000Z",
			shareBatchId: "mock-batch-store-invoiced",
			shareBatchNo: "PB20261222-0002",
			shareSettleState: "INVOICED",
		},
		{
			orderNo: "ML202612180003",
			source: "MINIAPP",
			status: "SETTLED",
			calcBaseFen: 39800,
			recordedAt: "2026-12-18T02:00:00.000Z",
			shareBatchId: "mock-batch-dealer-settled",
			shareBatchNo: "PB20261220-0003",
			shareSettleState: "SETTLED",
			settledAt: "2026-12-21T06:00:00.000Z",
			settleNote: "已线下打款",
		},
		{
			orderNo: "ML202612080002",
			source: "MINIAPP",
			status: "SETTLED",
			calcBaseFen: 39800,
			recordedAt: "2026-12-08T02:00:00.000Z",
			shareBatchId: "mock-batch-store-settled",
			shareBatchNo: "PB20261210-0004",
			shareSettleState: "SETTLED",
			settledAt: "2026-12-11T05:00:00.000Z",
			settleNote: "总部线下放行",
		},
	],
};

const LEDGER_VIEWER_ROLE: Record<MockSettlementRoleKind, string> = {
	dealer: "DEALER",
	manager: "STORE",
	employee: "BEAUTICIAN",
	hq: "HQ",
};

function buildLedgerItem(kind: MockSettlementRoleKind, seed: MockLedgerSeed, idx: number): any {
	const calcBaseFen = seed.calcBaseFen;
	const feeRateBps = seed.feeRateBps ?? 0;
	const feeAmountFen =
		feeRateBps > 0 ? Math.round((calcBaseFen * feeRateBps) / 10000) : 0;
	const distributableBaseFen = calcBaseFen - feeAmountFen;
	const dealerAmountFen = Math.round((distributableBaseFen * 2000) / 10000);
	const storeAmountFen = Math.round((distributableBaseFen * 1000) / 10000);
	const beauticianAmountFen = Math.round((distributableBaseFen * 500) / 10000);
	const brandAmountFen =
		distributableBaseFen - dealerAmountFen - storeAmountFen - beauticianAmountFen;
	const viewerRole = LEDGER_VIEWER_ROLE[kind];
	const viewerAmountFen =
		kind === "dealer"
			? dealerAmountFen
			: kind === "manager"
				? storeAmountFen
				: kind === "employee"
					? beauticianAmountFen
					: null;
	return {
		id: `mock-ledger-${kind}-${idx + 1}`,
		orderNo: seed.orderNo,
		source: seed.source,
		status: seed.status,
		calcBaseFen,
		feeRateBps,
		feeAmountFen,
		dealerRateBps: 2000,
		dealerAmountFen,
		storeRateBps: 1000,
		storeAmountFen,
		beauticianRateBps: 500,
		beauticianAmountFen,
		beauticianExternalId: 1001,
		brandAmountFen,
		dealerName: kind === "dealer" ? "杭州区域经销商（体验）" : "罗丽芬经销商（体验）",
		storeName: kind === "manager" || kind === "employee" ? "清本美业·西湖店" : "体验门店",
		recordedAt: seed.recordedAt,
		settledAt: seed.settledAt ?? null,
		settleNote: seed.settleNote ?? null,
		viewerRole,
		viewerAmountFen,
		shareBatchId: seed.shareBatchId ?? null,
		shareBatchNo: seed.shareBatchNo ?? null,
		shareSettleState: seed.shareSettleState ?? null,
	};
}

function ledgerSeeds(kind: MockSettlementRoleKind): any[] {
	return LEDGER_SEEDS[kind].map((seed, idx) => buildLedgerItem(kind, seed, idx));
}

/**
 * 流水列表的 summary 与批次列表同源（契约：summary 同批次列表 summary），
 * 保证入口金额卡（取批次 summary）与分账明细页汇总卡数字一致。
 */
function ledgerSummaryOf(kind: MockSettlementRoleKind) {
	return summaryOf(roleBatches(kind).map((s) => withOverride(s.batch)));
}

/** 订单级分账明细列表（按角色范围 + 状态筛选 + 分页；summary 始终为全量汇总） */
export function mockSettlementLedgers(
	roleKey: string | null | undefined,
	params: { status?: string; page?: number; pageSize?: number } = {}
): SettlementLedgerListResult {
	const kind = mockSettlementRoleKind(roleKey);
	const all = ledgerSeeds(kind);
	const status = String(params.status || "ALL").toUpperCase();
	const filtered =
		status && status !== "ALL"
			? all.filter((it) => String(it.status || "").toUpperCase() === status)
			: all;
	const page = Math.max(1, Number(params.page) || 1);
	const pageSize = Math.max(1, Number(params.pageSize) || 20);
	const start = (page - 1) * pageSize;
	const list = filtered
		.slice(start, start + pageSize)
		.map((it) => normalizeSettlementLedger(it)) as SettlementLedgerItemView[];
	return {
		list,
		total: filtered.length,
		page,
		pageSize,
		summary: ledgerSummaryOf(kind),
	};
}

/** 入口金额卡用：按角色返回分账明细汇总（与 mockSettlementLedgers 的 summary 同源） */
export function mockSettlementLedgerSummary(
	roleKey: string | null | undefined
): ReturnType<typeof normalizeSettlementSummary> {
	const kind = mockSettlementRoleKind(roleKey);
	return ledgerSummaryOf(kind);
}

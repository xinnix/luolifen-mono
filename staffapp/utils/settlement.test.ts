import { describe, expect, it } from "vitest";
import {
	batchInvoiceSummary,
	batchStatusLabel,
	batchStatusTone,
	beneficiaryTypeLabel,
	canSubmitInvoice,
	dateInputToIso,
	fenToYuanInput,
	formatFen,
	formatRateBps,
	formatSettlementDate,
	formatSettlementTime,
	hasBatchInvoiceInfo,
	hasBeauticianShare,
	normalizeSettlementBatch,
	normalizeSettlementBatchDetail,
	normalizeSettlementBatchItem,
	normalizeSettlementBatchList,
	normalizeSettlementSummary,
	resolveSettlementRole,
	resolveSettlementRoleFromUserInfo,
	resolveViewerAmountFen,
	settlementEntrySubtitle,
	settlementMethodLabel,
	settlementSourceLabel,
	settlementStatusLabel,
	settlementStatusTone,
	sumInBatchFen,
	todayDateInput,
	validateInvoiceForm,
	viewerRoleLabel,
	yuanToFen,
} from "./settlement";

describe("formatFen 分 → 元", () => {
	it("统一两位小数", () => {
		expect(formatFen(0)).toBe("¥0.00");
		expect(formatFen(5)).toBe("¥0.05");
		expect(formatFen(3980)).toBe("¥39.80");
		expect(formatFen(7960)).toBe("¥79.60");
		expect(formatFen(123456)).toBe("¥1234.56");
	});

	it("非法/空值按 0 兜底", () => {
		expect(formatFen(null)).toBe("¥0.00");
		expect(formatFen(undefined)).toBe("¥0.00");
		expect(formatFen(NaN)).toBe("¥0.00");
	});
});

describe("formatRateBps bps → 百分比", () => {
	it("整数比例不显示小数", () => {
		expect(formatRateBps(2000)).toBe("20%");
		expect(formatRateBps(1000)).toBe("10%");
		expect(formatRateBps(0)).toBe("0%");
	});

	it("非整数比例保留最多 1 位小数", () => {
		expect(formatRateBps(1250)).toBe("12.5%");
		expect(formatRateBps(333)).toBe("3.3%");
		expect(formatRateBps(50)).toBe("0.5%");
	});

	it("非法/空值按 0% 兜底", () => {
		expect(formatRateBps(null)).toBe("0%");
		expect(formatRateBps(undefined)).toBe("0%");
	});
});

describe("结算状态映射", () => {
	it("已知状态译中文", () => {
		expect(settlementStatusLabel("PENDING")).toBe("待结算");
		expect(settlementStatusLabel("SETTLED_OFFLINE")).toBe("已线下结算");
		expect(settlementStatusLabel("VOID")).toBe("已作废");
	});

	it("未知状态原样返回，空值占位", () => {
		expect(settlementStatusLabel("OTHER")).toBe("OTHER");
		expect(settlementStatusLabel("")).toBe("—");
		expect(settlementStatusLabel(null)).toBe("—");
	});

	it("状态配色按状态区分", () => {
		expect(settlementStatusTone("PENDING").color).not.toBe(
			settlementStatusTone("SETTLED_OFFLINE").color
		);
		expect(settlementStatusTone("VOID").color).not.toBe(
			settlementStatusTone("SETTLED_OFFLINE").color
		);
	});
});

describe("订单来源映射", () => {
	it("已知来源译中文", () => {
		expect(settlementSourceLabel("MINIAPP")).toBe("小程序");
		expect(settlementSourceLabel("STORE")).toBe("门店开单");
		expect(settlementSourceLabel("STORE_COUPON")).toBe("到店券");
		expect(settlementSourceLabel("KF_SESSION")).toBe("企微客服");
	});

	it("未知来源原样显示", () => {
		expect(settlementSourceLabel("POS")).toBe("POS");
		expect(settlementSourceLabel("")).toBe("—");
		expect(settlementSourceLabel(null)).toBe("—");
	});
});

describe("查看人角色标签", () => {
	it("四类角色映射", () => {
		expect(viewerRoleLabel("DEALER")).toBe("经销商分账");
		expect(viewerRoleLabel("STORE")).toBe("门店分账");
		expect(viewerRoleLabel("BEAUTICIAN")).toBe("美容师");
		expect(viewerRoleLabel("HQ")).toBe("分账总览");
	});

	it("大小写不敏感，未知/空值兜底", () => {
		expect(viewerRoleLabel("beautician")).toBe("美容师");
		expect(viewerRoleLabel("")).toBe("分账详情");
		expect(viewerRoleLabel(null)).toBe("分账详情");
	});
});

describe("hasBeauticianShare 美容师分账行展示判定", () => {
	it("比例 > 0 时展示（金额为 0 也展示）", () => {
		expect(
			hasBeauticianShare({ beauticianRateBps: 500, beauticianAmountFen: 0 })
		).toBe(true);
	});

	it("无比例但金额 > 0 / 有外部 id 时展示", () => {
		expect(hasBeauticianShare({ beauticianRateBps: 0, beauticianAmountFen: 1990 })).toBe(true);
		expect(hasBeauticianShare({ beauticianExternalId: 1001 })).toBe(true);
	});

	it("老数据（字段缺省）或全 0 不展示", () => {
		expect(hasBeauticianShare({})).toBe(false);
		expect(hasBeauticianShare({ beauticianRateBps: 0, beauticianAmountFen: 0 })).toBe(false);
		expect(hasBeauticianShare(null)).toBe(false);
		expect(hasBeauticianShare(undefined)).toBe(false);
	});
});

describe("resolveViewerAmountFen 查看人分得金额", () => {
	it("优先使用 viewerAmountFen", () => {
		expect(resolveViewerAmountFen({ viewerRole: "DEALER", viewerAmountFen: 7960 })).toBe(7960);
		expect(
			resolveViewerAmountFen({
				viewerRole: "BEAUTICIAN",
				viewerAmountFen: 1990,
				beauticianAmountFen: 888,
			})
		).toBe(1990);
	});

	it("美容师视角缺省 viewerAmountFen 时回退 beauticianAmountFen", () => {
		expect(
			resolveViewerAmountFen({
				viewerRole: "BEAUTICIAN",
				viewerAmountFen: null,
				beauticianAmountFen: 1990,
			})
		).toBe(1990);
	});

	it("HQ / 非美容师且无金额返回 null", () => {
		expect(resolveViewerAmountFen({ viewerRole: "HQ", viewerAmountFen: null })).toBeNull();
		expect(
			resolveViewerAmountFen({ viewerRole: "STORE", viewerAmountFen: null, beauticianAmountFen: 1990 })
		).toBeNull();
		expect(resolveViewerAmountFen(null)).toBeNull();
	});
});

describe("formatSettlementTime 时间格式化", () => {
	it("格式化为 YYYY-MM-DD HH:mm", () => {
		expect(formatSettlementTime("2026-12-23 09:05:00")).toBe("2026-12-23 09:05");
		expect(formatSettlementTime("2026-01-02 13:40:00")).toBe("2026-01-02 13:40");
	});

	it("空值/非法返回占位符", () => {
		expect(formatSettlementTime(null)).toBe("—");
		expect(formatSettlementTime("")).toBe("—");
		expect(formatSettlementTime("not-a-date")).toBe("—");
	});
});

describe("批次状态 / 受益方 / 结算方式映射", () => {
	it("批次状态译中文，未知原样、空值占位", () => {
		expect(batchStatusLabel("DRAFT")).toBe("待开票");
		expect(batchStatusLabel("INVOICED")).toBe("待放行");
		expect(batchStatusLabel("EXECUTING")).toBe("执行中");
		expect(batchStatusLabel("SETTLED")).toBe("已结算");
		expect(batchStatusLabel("PARTIAL_FAILED")).toBe("部分失败");
		expect(batchStatusLabel("CANCELLED")).toBe("已取消");
		expect(batchStatusLabel("draft")).toBe("待开票");
		expect(batchStatusLabel("OTHER")).toBe("OTHER");
		expect(batchStatusLabel(null)).toBe("—");
	});

	it("批次状态配色互不相同", () => {
		const colors = ["DRAFT", "INVOICED", "EXECUTING", "SETTLED", "PARTIAL_FAILED"].map(
			(s) => batchStatusTone(s).color
		);
		expect(new Set(colors).size).toBe(colors.length);
		expect(batchStatusTone("UNKNOWN")).toEqual({ color: "#8A8A92", bg: "#F4F4F6" });
	});

	it("受益方类型与结算方式", () => {
		expect(beneficiaryTypeLabel("DEALER")).toBe("经销商");
		expect(beneficiaryTypeLabel("store")).toBe("门店");
		expect(beneficiaryTypeLabel("BEAUTICIAN")).toBe("美容师");
		expect(beneficiaryTypeLabel(null)).toBe("—");
		expect(settlementMethodLabel("OFFLINE")).toBe("线下打款");
		expect(settlementMethodLabel("WX_PROFIT_SHARING")).toBe("微信分账");
		expect(settlementMethodLabel(null)).toBe("—");
	});
});

describe("批次视图防御性归一", () => {
	it("缺省/脏数据按默认值兜底", () => {
		const b = normalizeSettlementBatch(null);
		expect(b.id).toBe("");
		expect(b.totalAmountFen).toBe(0);
		expect(b.orderCount).toBe(0);
		expect(b.invoiceImageUrls).toEqual([]);
		expect(b.invoiceAmountFen).toBeNull();

		const dirty = normalizeSettlementBatch({
			id: "b1",
			batchNo: "PB20261227-0001",
			beneficiaryType: "dealer",
			beneficiaryName: null,
			orderCount: "3",
			totalAmountFen: "12345",
			status: "draft",
			invoiceImageUrls: '["https://a/1.jpg",""]',
		});
		expect(dirty.beneficiaryType).toBe("DEALER");
		expect(dirty.status).toBe("DRAFT");
		expect(dirty.beneficiaryName).toBe("");
		expect(dirty.orderCount).toBe(3);
		expect(dirty.totalAmountFen).toBe(12345);
		expect(dirty.invoiceImageUrls).toEqual(["https://a/1.jpg"]);
	});

	it("明细 orderSource 兼容 source 字段", () => {
		const it = normalizeSettlementBatchItem({
			id: "i1",
			ledgerId: "l1",
			orderNo: "ML001",
			source: "miniapp",
			calcBaseFen: "39800",
			amountFen: "7960",
		});
		expect(it.orderSource).toBe("MINIAPP");
		expect(it.calcBaseFen).toBe(39800);
		expect(it.amountFen).toBe(7960);
	});

	it("列表响应兼容裸数组与 {list,total,summary}", () => {
		const bare = normalizeSettlementBatchList([{ id: "b1" }, { id: "b2" }]);
		expect(bare.list).toHaveLength(2);
		expect(bare.total).toBe(2);
		expect(bare.summary.pendingAmountFen).toBe(0);

		const wrapped = normalizeSettlementBatchList({
			list: [{ id: "b1", status: "DRAFT", totalAmountFen: 1000 }],
			total: 9,
			summary: { pendingAmountFen: 500, settledAmountFen: 2000, pendingOrderCount: 4 },
		});
		expect(wrapped.total).toBe(9);
		expect(wrapped.summary.pendingAmountFen).toBe(500);
		expect(wrapped.summary.settledAmountFen).toBe(2000);
		expect(wrapped.summary.pendingOrderCount).toBe(4);
		expect(wrapped.summary.inBatchAmountFen).toBeNull();
	});

	it("详情响应兼容 {batch,items} 与内嵌 items", () => {
		const d = normalizeSettlementBatchDetail({
			batch: { id: "b1", status: "DRAFT" },
			items: [{ id: "i1", orderNo: "ML001" }],
		});
		expect(d.batch.id).toBe("b1");
		expect(d.items).toHaveLength(1);

		const embedded = normalizeSettlementBatchDetail({
			id: "b2",
			status: "INVOICED",
			items: [{ id: "i2" }],
		});
		expect(embedded.batch.id).toBe("b2");
		expect(embedded.items).toHaveLength(1);
	});

	it("汇总非法值兜底 0", () => {
		const s = normalizeSettlementSummary({ pendingAmountFen: "x", inBatchAmountFen: "300" });
		expect(s.pendingAmountFen).toBe(0);
		expect(s.inBatchAmountFen).toBe(300);
	});
});

describe("批次发票摘要与在批汇总", () => {
	const base = normalizeSettlementBatch({ id: "b1", status: "DRAFT" });

	it("发票状态文案", () => {
		expect(batchInvoiceSummary({ ...base, status: "DRAFT" })).toBe("尚未提交发票");
		expect(
			batchInvoiceSummary({ ...base, status: "INVOICED", invoiceNo: "FP001", invoiceAmountFen: 1000 })
		).toBe("已开票 FP001 · ¥10.00");
		expect(batchInvoiceSummary({ ...base, status: "INVOICED" })).toBe("未登记发票");
		expect(batchInvoiceSummary({ ...base, status: "CANCELLED" })).toBe("批次已取消");
		expect(batchInvoiceSummary(null)).toBe("");
	});

	it("hasBatchInvoiceInfo 判定", () => {
		expect(hasBatchInvoiceInfo(base)).toBe(false);
		expect(hasBatchInvoiceInfo({ ...base, invoiceNo: "FP001" })).toBe(true);
		expect(hasBatchInvoiceInfo({ ...base, invoiceImageUrls: ["u"] })).toBe(true);
		expect(hasBatchInvoiceInfo({ ...base, invoiceAmountFen: 0 })).toBe(true);
	});

	it("sumInBatchFen 只累加在批状态", () => {
		const list = [
			{ ...base, status: "DRAFT", totalAmountFen: 100 },
			{ ...base, status: "INVOICED", totalAmountFen: 200 },
			{ ...base, status: "EXECUTING", totalAmountFen: 300 },
			{ ...base, status: "PARTIAL_FAILED", totalAmountFen: 50 },
			{ ...base, status: "SETTLED", totalAmountFen: 999 },
			{ ...base, status: "CANCELLED", totalAmountFen: 888 },
		];
		expect(sumInBatchFen(list)).toBe(650);
		expect(sumInBatchFen(null)).toBe(0);
	});
});

describe("结算角色推导与发票提交能力", () => {
	it("resolveSettlementRole 按 scope × identities", () => {
		expect(resolveSettlementRole({ scope: "HQ", identities: [] })).toBe("hq");
		expect(resolveSettlementRole({ scope: "DEALER", identities: [] })).toBe("dealer");
		expect(resolveSettlementRole({ scope: "STORE", identities: [] })).toBe("manager");
		expect(resolveSettlementRole({ scope: "SELF", identities: ["expert"] })).toBe("employee");
		expect(resolveSettlementRole({ scope: "SELF", identities: ["guide"] })).toBe("employee");
		expect(resolveSettlementRole({ scope: "SELF", identities: [] })).toBeNull();
		expect(resolveSettlementRole(null)).toBeNull();
		expect(resolveSettlementRole({ scope: "", identities: [] })).toBeNull();
	});

	it("resolveSettlementRoleFromUserInfo 兜底推导", () => {
		expect(resolveSettlementRoleFromUserInfo(null)).toBeNull();
		expect(
			resolveSettlementRoleFromUserInfo({ admin: { roleName: "store_manager" } })
		).toBe("manager");
		expect(
			resolveSettlementRoleFromUserInfo({ admin: { roleName: "self_expert" } })
		).toBe("employee");
		expect(
			resolveSettlementRoleFromUserInfo({ admin: { roleName: "美导" } })
		).toBe("employee");
		expect(
			resolveSettlementRoleFromUserInfo({ admin: { dealer: { isStore: 1 } } })
		).toBe("employee");
		expect(resolveSettlementRoleFromUserInfo({ admin: { dealerId: 2 } })).toBe("dealer");
	});

	it("canSubmitInvoice 仅经销商/店长 + DRAFT + 类型匹配", () => {
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "DEALER" }, "dealer")).toBe(true);
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "STORE" }, "manager")).toBe(true);
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "STORE" }, "dealer")).toBe(false);
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "DEALER" }, "manager")).toBe(false);
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "BEAUTICIAN" }, "employee")).toBe(false);
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "DEALER" }, "employee")).toBe(false);
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "DEALER" }, "hq")).toBe(false);
		expect(canSubmitInvoice({ status: "DRAFT", beneficiaryType: "DEALER" }, null)).toBe(false);
		expect(canSubmitInvoice({ status: "INVOICED", beneficiaryType: "DEALER" }, "dealer")).toBe(false);
		expect(canSubmitInvoice({ status: "SETTLED", beneficiaryType: "STORE" }, "manager")).toBe(false);
		expect(canSubmitInvoice(null, "dealer")).toBe(false);
	});

	it("入口副标题按角色区分", () => {
		expect(settlementEntrySubtitle("dealer")).toContain("提交发票");
		expect(settlementEntrySubtitle("manager")).toContain("提交发票");
		expect(settlementEntrySubtitle("employee")).toContain("本人");
		expect(settlementEntrySubtitle("hq")).toContain("全部");
		expect(settlementEntrySubtitle(null)).toBe("");
	});
});

describe("金额/日期转换与发票表单校验", () => {
	it("yuanToFen 元转分", () => {
		expect(yuanToFen("100")).toBe(10000);
		expect(yuanToFen("12.5")).toBe(1250);
		expect(yuanToFen("0.01")).toBe(1);
		expect(yuanToFen("19.99")).toBe(1999);
		expect(yuanToFen(0)).toBe(0);
		expect(yuanToFen("")).toBeNull();
		expect(yuanToFen("1.234")).toBeNull();
		expect(yuanToFen("-5")).toBeNull();
		expect(yuanToFen("abc")).toBeNull();
		expect(yuanToFen(null)).toBeNull();
	});

	it("fenToYuanInput", () => {
		expect(fenToYuanInput(12345)).toBe("123.45");
		expect(fenToYuanInput(0)).toBe("0.00");
		expect(fenToYuanInput(null)).toBe("");
	});

	it("todayDateInput / dateInputToIso / formatSettlementDate", () => {
		expect(todayDateInput(new Date(2026, 11, 27))).toBe("2026-12-27");
		expect(dateInputToIso("2026-12-27")).toBe("2026-12-26T16:00:00.000Z");
		expect(dateInputToIso("2026-02-30")).toBeNull();
		expect(dateInputToIso("bad")).toBeNull();
		expect(formatSettlementDate("2026-12-26T16:00:00.000Z")).toBe("2026-12-27");
		expect(formatSettlementDate(null)).toBe("—");
	});

	it("validateInvoiceForm 必填与图片 1–5 张", () => {
		const ok = validateInvoiceForm({
			invoiceNo: "FP20260001",
			invoicedAt: "2026-12-27",
			amountYuan: "398.00",
			imageUrls: ["https://a/1.jpg"],
		});
		expect(ok.ok).toBe(true);
		expect(ok.invoiceAmountFen).toBe(39800);
		expect(ok.invoicedAtIso).toBe("2026-12-26T16:00:00.000Z");

		expect(
			validateInvoiceForm({ invoiceNo: " ", invoicedAt: "2026-12-27", amountYuan: "1", imageUrls: ["u"] })
				.message
		).toContain("发票号码");
		expect(
			validateInvoiceForm({ invoiceNo: "1", invoicedAt: "", amountYuan: "1", imageUrls: ["u"] }).message
		).toContain("开票日期");
		expect(
			validateInvoiceForm({ invoiceNo: "1", invoicedAt: "2026-12-27", amountYuan: "0", imageUrls: ["u"] })
				.message
		).toContain("大于 0");
		expect(
			validateInvoiceForm({ invoiceNo: "1", invoicedAt: "2026-12-27", amountYuan: "x", imageUrls: ["u"] })
				.message
		).toContain("价税合计");
		expect(
			validateInvoiceForm({ invoiceNo: "1", invoicedAt: "2026-12-27", amountYuan: "1", imageUrls: [] })
				.message
		).toContain("至少上传 1 张");
		expect(
			validateInvoiceForm({
				invoiceNo: "1",
				invoicedAt: "2026-12-27",
				amountYuan: "1",
				imageUrls: ["1", "2", "3", "4", "5", "6"],
			}).message
		).toContain("最多上传 5 张");
		expect(validateInvoiceForm(null).ok).toBe(false);
	});
});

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
	formatFeeRateBps,
	formatFenGrouped,
	formatRateBps,
	formatSettlementDate,
	formatSettlementTime,
	hasBatchInvoiceInfo,
	hasBeauticianShare,
	normalizeSettlementBatch,
	normalizeSettlementBatchDetail,
	normalizeSettlementBatchItem,
	normalizeSettlementBatchList,
	normalizeSettlementLedger,
	normalizeSettlementLedgerList,
	normalizeSettlementSummary,
	hasSettlementFee,
	resolveDistributableBaseFen,
	resolveSettlementRole,
	resolveSettlementRoleFromUserInfo,
	resolveViewerAmountFen,
	settlementEntrySubtitle,
	settlementLedgerEmptyText,
	settlementLedgerStatusLabel,
	settlementLedgerStatusTone,
	settlementMethodLabel,
	settlementMetricAmount,
	settlementMetricAmountSize,
	settlementScopeLabel,
	settlementSourceLabel,
	settlementStatusLabel,
	settlementStatusTone,
	settlementSummaryLine,
	sumInBatchFen,
	sumUnsettledFen,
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

describe("formatFeeRateBps 手续费率 bps → 百分比", () => {
	it("60 → 0.6%，去掉多余 0", () => {
		expect(formatFeeRateBps(60)).toBe("0.6%");
		expect(formatFeeRateBps(100)).toBe("1%");
		expect(formatFeeRateBps(50)).toBe("0.5%");
		expect(formatFeeRateBps(200)).toBe("2%");
	});

	it("保留最多两位小数", () => {
		expect(formatFeeRateBps(25)).toBe("0.25%");
		expect(formatFeeRateBps(333)).toBe("3.33%");
		expect(formatFeeRateBps(5)).toBe("0.05%");
	});

	it("0 / 非法 / 空值兜底 0%", () => {
		expect(formatFeeRateBps(0)).toBe("0%");
		expect(formatFeeRateBps(null)).toBe("0%");
		expect(formatFeeRateBps(undefined)).toBe("0%");
		expect(formatFeeRateBps(NaN)).toBe("0%");
	});
});

describe("hasSettlementFee / resolveDistributableBaseFen 手续费与可分配基数", () => {
	it("手续费金额或费率 > 0 时展示", () => {
		expect(hasSettlementFee({ feeRateBps: 60, feeAmountFen: 239 })).toBe(true);
		expect(hasSettlementFee({ feeRateBps: 60, feeAmountFen: 0 })).toBe(true);
		expect(hasSettlementFee({ feeRateBps: 0, feeAmountFen: 100 })).toBe(true);
	});

	it("老数据（0/缺失/null）不展示手续费行", () => {
		expect(hasSettlementFee({})).toBe(false);
		expect(hasSettlementFee({ feeRateBps: 0, feeAmountFen: 0 })).toBe(false);
		expect(hasSettlementFee({ feeRateBps: null, feeAmountFen: null })).toBe(false);
		expect(hasSettlementFee(null)).toBe(false);
		expect(hasSettlementFee(undefined)).toBe(false);
	});

	it("可分配基数 = 分账基数 - 手续费；缺省按 0 兼容", () => {
		expect(
			resolveDistributableBaseFen({ calcBaseFen: 39800, feeRateBps: 60, feeAmountFen: 239 })
		).toBe(39561);
		expect(resolveDistributableBaseFen({ calcBaseFen: 39800 })).toBe(39800);
		expect(resolveDistributableBaseFen({ calcBaseFen: 39800, feeAmountFen: null })).toBe(39800);
		expect(resolveDistributableBaseFen({ calcBaseFen: NaN, feeAmountFen: NaN })).toBe(0);
		expect(resolveDistributableBaseFen(null)).toBe(0);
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


describe("入口金额卡：未结金额与格式化", () => {
	it("未结金额 = 待结 + 在批", () => {
		expect(sumUnsettledFen({ pendingAmountFen: 7960, inBatchAmountFen: 15880 })).toBe(23840);
		expect(sumUnsettledFen({ pendingAmountFen: 0, inBatchAmountFen: 0 })).toBe(0);
	});

	it("inBatch 缺省/null/非法值按 0 兜底", () => {
		expect(sumUnsettledFen({ pendingAmountFen: 3980, inBatchAmountFen: null })).toBe(3980);
		expect(sumUnsettledFen({ pendingAmountFen: 3980 })).toBe(3980);
		expect(sumUnsettledFen({ pendingAmountFen: NaN, inBatchAmountFen: 100 })).toBe(100);
		expect(sumUnsettledFen(null)).toBe(0);
		expect(sumUnsettledFen(undefined)).toBe(0);
	});

	it("formatFenGrouped 千分位与两位小数", () => {
		expect(formatFenGrouped(0)).toBe("¥0.00");
		expect(formatFenGrouped(5)).toBe("¥0.05");
		expect(formatFenGrouped(3980)).toBe("¥39.80");
		expect(formatFenGrouped(123456)).toBe("¥1,234.56");
		expect(formatFenGrouped(123456789)).toBe("¥1,234,567.89");
		expect(formatFenGrouped(null)).toBe("¥0.00");
		expect(formatFenGrouped(undefined)).toBe("¥0.00");
		expect(formatFenGrouped(NaN)).toBe("¥0.00");
	});

	it("四角色入口标签", () => {
		expect(settlementScopeLabel("dealer")).toBe("本经销商");
		expect(settlementScopeLabel("manager")).toBe("本店");
		expect(settlementScopeLabel("employee")).toBe("本人");
		expect(settlementScopeLabel("hq")).toBe("总部");
		expect(settlementScopeLabel(null)).toBe("");
	});

	it("settlementSummaryLine 第二行文案", () => {
		expect(
			settlementSummaryLine({
				pendingAmountFen: 7960,
				inBatchAmountFen: 15880,
				settledAmountFen: 3980,
				pendingOrderCount: 2,
			})
		).toBe("待结 ¥79.60 · 在批 ¥158.80 · 已结 ¥39.80");
		expect(
			settlementSummaryLine({
				pendingAmountFen: 0,
				inBatchAmountFen: null,
				settledAmountFen: 0,
				pendingOrderCount: 0,
			})
		).toBe("待结 ¥0.00 · 在批 ¥0.00 · 已结 ¥0.00");
		expect(settlementSummaryLine(null)).toBe("");
	});

	it("settlementMetricAmount 指标方格主数字：缺失不造 0", () => {
		expect(settlementMetricAmount(null)).toBe("--");
		expect(settlementMetricAmount(undefined)).toBe("--");
		expect(
			settlementMetricAmount({
				pendingAmountFen: 7960,
				inBatchAmountFen: 15880,
				settledAmountFen: 3980,
				pendingOrderCount: 2,
			})
		).toBe("¥238.40");
		expect(
			settlementMetricAmount({
				pendingAmountFen: 0,
				inBatchAmountFen: 0,
				settledAmountFen: 0,
				pendingOrderCount: 0,
			})
		).toBe("¥0.00");
	});

	it("settlementMetricAmountSize 金额越长字号越小（1/3 宽不溢出）", () => {
		expect(settlementMetricAmountSize("--")).toBe("md");
		expect(settlementMetricAmountSize("¥0.00")).toBe("md");
		expect(settlementMetricAmountSize("¥999.99")).toBe("md");
		expect(settlementMetricAmountSize("¥1,234.56")).toBe("sm");
		expect(settlementMetricAmountSize("¥12,345.67")).toBe("sm");
		expect(settlementMetricAmountSize("¥123,456.78")).toBe("xs");
		expect(settlementMetricAmountSize("¥1,234,567.89")).toBe("xs");
		expect(settlementMetricAmountSize(null)).toBe("md");
	});
});

describe("分账明细：状态映射 / normalize / 空态", () => {
	it("流水状态译中文（大小写不敏感、未知兜底）", () => {
		expect(settlementLedgerStatusLabel("PENDING")).toBe("待结");
		expect(settlementLedgerStatusLabel("IN_BATCH")).toBe("在批");
		expect(settlementLedgerStatusLabel("SETTLED")).toBe("已结");
		expect(settlementLedgerStatusLabel("in_batch")).toBe("在批");
		expect(settlementLedgerStatusLabel("OTHER")).toBe("OTHER");
		expect(settlementLedgerStatusLabel("")).toBe("—");
		expect(settlementLedgerStatusLabel(null)).toBe("—");
	});

	it("流水状态配色按状态区分", () => {
		expect(settlementLedgerStatusTone("PENDING").color).not.toBe(
			settlementLedgerStatusTone("IN_BATCH").color
		);
		expect(settlementLedgerStatusTone("IN_BATCH").color).not.toBe(
			settlementLedgerStatusTone("SETTLED").color
		);
		expect(settlementLedgerStatusTone("UNKNOWN").color).toBe("#8A8A92");
	});

	it("normalizeSettlementLedger 完整字段", () => {
		const view = normalizeSettlementLedger({
			id: "l1",
			orderNo: "ML202612230001",
			source: "miniapp",
			status: "in_batch",
			calcBaseFen: "39800",
			feeRateBps: "60",
			feeAmountFen: "239",
			dealerRateBps: 2000,
			dealerAmountFen: 7960,
			storeRateBps: 1000,
			storeAmountFen: 3980,
			beauticianRateBps: 500,
			beauticianAmountFen: 1990,
			beauticianExternalId: 1001,
			brandAmountFen: 25870,
			dealerName: "杭州经销商",
			storeName: "西湖店",
			recordedAt: "2026-12-23T02:00:00.000Z",
			settledAt: null,
			settleNote: "",
			viewerRole: "dealer",
			viewerAmountFen: 7960,
			shareBatchId: "b1",
			shareBatchNo: "PB20261227-0001",
			shareSettleState: "draft",
		});
		expect(view).toMatchObject({
			id: "l1",
			orderNo: "ML202612230001",
			source: "MINIAPP",
			status: "IN_BATCH",
			calcBaseFen: 39800,
			feeRateBps: 60,
			feeAmountFen: 239,
			dealerAmountFen: 7960,
			storeAmountFen: 3980,
			beauticianRateBps: 500,
			beauticianAmountFen: 1990,
			beauticianExternalId: 1001,
			brandAmountFen: 25870,
			dealerName: "杭州经销商",
			storeName: "西湖店",
			settleNote: null,
			viewerRole: "DEALER",
			viewerAmountFen: 7960,
			shareBatchId: "b1",
			shareBatchNo: "PB20261227-0001",
			shareSettleState: "DRAFT",
		});
	});

	it("normalizeSettlementLedger 缺省/异常兜底，shareBatchId 空串 → null", () => {
		expect(normalizeSettlementLedger(null)).toMatchObject({
			id: "",
			orderNo: "",
			source: "",
			status: "",
			calcBaseFen: 0,
			feeRateBps: null,
			feeAmountFen: null,
			viewerRole: "",
			viewerAmountFen: null,
			shareBatchId: null,
			shareBatchNo: null,
			shareSettleState: null,
			beauticianRateBps: null,
		});
		const view = normalizeSettlementLedger({
			id: 2,
			shareBatchId: "",
			shareBatchNo: "",
			shareSettleState: "",
			viewerAmountFen: "abc",
			calcBaseFen: "bad",
		});
		expect(view.id).toBe("2");
		expect(view.shareBatchId).toBeNull();
		expect(view.shareBatchNo).toBeNull();
		expect(view.shareSettleState).toBeNull();
		expect(view.viewerAmountFen).toBeNull();
		expect(view.calcBaseFen).toBe(0);
	});

	it("normalizeSettlementLedgerList 兼容对象/裸数组", () => {
		const res = normalizeSettlementLedgerList({
			list: [{ id: "l1", shareBatchId: "b1" }],
			total: 3,
			page: 2,
			pageSize: 10,
			summary: {
				pendingAmountFen: 100,
				inBatchAmountFen: 200,
				settledAmountFen: 300,
				pendingOrderCount: 1,
			},
		});
		expect(res.list).toHaveLength(1);
		expect(res.total).toBe(3);
		expect(res.page).toBe(2);
		expect(res.pageSize).toBe(10);
		expect(res.summary).toEqual({
			pendingAmountFen: 100,
			inBatchAmountFen: 200,
			settledAmountFen: 300,
			pendingOrderCount: 1,
		});

		const arr = normalizeSettlementLedgerList([{ id: "a" }, { id: "b" }]);
		expect(arr.list.map((x) => x.id)).toEqual(["a", "b"]);
		expect(arr.total).toBe(2);
		expect(arr.page).toBe(1);
		expect(arr.summary.pendingAmountFen).toBe(0);

		const empty = normalizeSettlementLedgerList(null);
		expect(empty.list).toEqual([]);
		expect(empty.total).toBe(0);
		expect(empty.page).toBe(1);
		expect(empty.pageSize).toBe(20);
	});

	it("空态文案按筛选状态区分", () => {
		expect(settlementLedgerEmptyText("ALL")).toBe("暂无分账明细");
		expect(settlementLedgerEmptyText("")).toBe("暂无分账明细");
		expect(settlementLedgerEmptyText(null)).toBe("暂无分账明细");
		expect(settlementLedgerEmptyText("PENDING")).toBe("暂无待结的分账明细");
		expect(settlementLedgerEmptyText("IN_BATCH")).toBe("暂无在批的分账明细");
		expect(settlementLedgerEmptyText("SETTLED")).toBe("暂无已结的分账明细");
	});
});

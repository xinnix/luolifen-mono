import { describe, expect, it } from "vitest";
import {
	formatFen,
	formatRateBps,
	formatSettlementTime,
	hasBeauticianShare,
	resolveViewerAmountFen,
	settlementSourceLabel,
	settlementStatusLabel,
	settlementStatusTone,
	viewerRoleLabel,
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

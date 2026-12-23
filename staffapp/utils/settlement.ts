import { formatDateTime } from "./datetime";

/**
 * 分账详情展示用的纯函数（金额/比例/枚举/时间）。
 * 数据来自 meiliclub GET /api/staff/settlement/ledger/:id，金额单位为分。
 */

/** 分 → ¥x.xx（两位小数）。非法/空值按 0 处理。 */
export function formatFen(fen: number | null | undefined): string {
	const n = Number(fen);
	const safe = Number.isFinite(n) ? n : 0;
	return `¥${(safe / 100).toFixed(2)}`;
}

/**
 * bps → 百分比：2000 → "20%"，1250 → "12.5%"。
 * 非整数比例保留最多 1 位小数，去掉多余的 .0。
 */
export function formatRateBps(bps: number | null | undefined): string {
	const n = Number(bps);
	if (!Number.isFinite(n)) return "0%";
	const pct = n / 100;
	const rounded = Math.round(pct * 10) / 10;
	return `${Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)}%`;
}

export type ProfitSharingStatus = "PENDING" | "SETTLED_OFFLINE" | "VOID" | string;

/** 分账状态 → 中文文案（未知值原样返回，不显示空）。 */
export function settlementStatusLabel(status: string | null | undefined): string {
	const key = String(status || "").toUpperCase();
	if (key === "PENDING") return "待结算";
	if (key === "SETTLED_OFFLINE") return "已线下结算";
	if (key === "VOID") return "已作废";
	return String(status || "—");
}

/** 分账状态 → 展示配色（前景色/背景色）；未知走灰色。 */
export function settlementStatusTone(status: string | null | undefined): {
	color: string;
	bg: string;
} {
	const key = String(status || "").toUpperCase();
	if (key === "PENDING") return { color: "#D97706", bg: "#FFFBEB" };
	if (key === "SETTLED_OFFLINE") return { color: "#16A34A", bg: "#ECFDF5" };
	if (key === "VOID") return { color: "#8A8A92", bg: "#F4F4F6" };
	return { color: "#8A8A92", bg: "#F4F4F6" };
}

/** 订单来源 → 中文；未知来源原样显示。 */
export function settlementSourceLabel(source: string | null | undefined): string {
	const key = String(source || "").toUpperCase();
	if (key === "MINIAPP") return "小程序";
	if (key === "STORE") return "门店开单";
	if (key === "STORE_COUPON") return "到店券";
	if (key === "KF_SESSION") return "企微客服";
	return String(source || "—");
}

/** 查看人角色 → 顶部标签。 */
export function viewerRoleLabel(role: string | null | undefined): string {
	const key = String(role || "").toUpperCase();
	if (key === "DEALER") return "经销商分账";
	if (key === "STORE") return "门店分账";
	if (key === "HQ") return "分账总览";
	return "分账详情";
}

/** 时间格式化为 YYYY-MM-DD HH:mm（本地时区）；空值返回占位符。 */
export function formatSettlementTime(value: unknown, fallback = "—"): string {
	return formatDateTime(value, fallback);
}

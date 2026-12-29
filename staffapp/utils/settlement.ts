import { formatDateTime } from "./datetime";
import { mapRoleLabel } from "./staff-roles";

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
	if (key === "BEAUTICIAN") return "美容师";
	if (key === "HQ") return "分账总览";
	return "分账详情";
}

/** 分账详情中与角色/美容师行相关的字段子集（便于纯函数与页面共用）。 */
export interface ProfitSharingLedgerShareLike {
	viewerRole?: string | null;
	viewerAmountFen?: number | null;
	beauticianRateBps?: number | null;
	beauticianAmountFen?: number | null;
	beauticianExternalId?: number | null;
}

/**
 * 是否展示「美容师」分账行：规则/字段存在即展示。
 * 老数据（后端未下发 beautician* 字段）一律视为不存在，不展示。
 * 比例 > 0 但金额因基数过小为 0 时仍展示（按比例判定）。
 */
export function hasBeauticianShare(ledger: ProfitSharingLedgerShareLike | null | undefined): boolean {
	if (!ledger) return false;
	const rate = Number(ledger.beauticianRateBps);
	if (Number.isFinite(rate) && rate > 0) return true;
	const amount = Number(ledger.beauticianAmountFen);
	if (Number.isFinite(amount) && amount > 0) return true;
	return ledger.beauticianExternalId != null;
}

/**
 * 查看人本单分得金额（分）：优先 viewerAmountFen；
 * 美容师视角后端未带 viewerAmountFen 时回退 beauticianAmountFen；其余（HQ/缺失）返回 null。
 */
export function resolveViewerAmountFen(
	ledger: ProfitSharingLedgerShareLike | null | undefined
): number | null {
	if (!ledger) return null;
	if (ledger.viewerAmountFen != null) {
		const n = Number(ledger.viewerAmountFen);
		if (Number.isFinite(n)) return n;
	}
	if (String(ledger.viewerRole || "").toUpperCase() === "BEAUTICIAN" && ledger.beauticianAmountFen != null) {
		const n = Number(ledger.beauticianAmountFen);
		if (Number.isFinite(n)) return n;
	}
	return null;
}

/** 分账详情中手续费相关字段子集（老数据可能缺省）。 */
export interface ProfitSharingLedgerFeeLike {
	calcBaseFen?: number | null;
	feeRateBps?: number | null;
	feeAmountFen?: number | null;
}

/**
 * 手续费率 bps → 百分比：60 → "0.6%"，100 → "1%"，25 → "0.25%"。
 * 最多保留 2 位小数并去掉多余的 0；非法/空值按 "0%" 兜底。
 */
export function formatFeeRateBps(bps: number | null | undefined): string {
	const n = Number(bps);
	if (!Number.isFinite(n)) return "0%";
	const pct = n / 100;
	const fixed = pct.toFixed(2).replace(/\.?0+$/, "");
	return `${fixed}%`;
}

/** 是否展示手续费/可分配基数：手续费金额或费率大于 0（老数据缺省视为 0，不展示）。 */
export function hasSettlementFee(
	ledger: ProfitSharingLedgerFeeLike | null | undefined
): boolean {
	if (!ledger) return false;
	const rate = Number(ledger.feeRateBps);
	if (Number.isFinite(rate) && rate > 0) return true;
	const amount = Number(ledger.feeAmountFen);
	if (Number.isFinite(amount) && amount > 0) return true;
	return false;
}

/** 可分配基数（分）= 分账基数（订单金额）- 手续费金额；缺省按 0 兼容。 */
export function resolveDistributableBaseFen(
	ledger: ProfitSharingLedgerFeeLike | null | undefined
): number {
	if (!ledger) return 0;
	const base = Number(ledger.calcBaseFen);
	const fee = Number(ledger.feeAmountFen);
	const safeBase = Number.isFinite(base) ? base : 0;
	const safeFee = Number.isFinite(fee) ? fee : 0;
	return safeBase - safeFee;
}

/** 时间格式化为 YYYY-MM-DD HH:mm（本地时区）；空值返回占位符。 */
export function formatSettlementTime(value: unknown, fallback = "—"): string {
	return formatDateTime(value, fallback);
}

// ============================================
// 结算批次（分账批次）展示/校验纯函数
// 数据来自 meiliclub：
//   GET  /api/staff/settlement/batches?status=&page=&pageSize=
//   GET  /api/staff/settlement/batches/:id
//   POST /api/staff/settlement/batches/:id/invoice
// 金额单位均为分；对后端字段做防御性归一（缺省/类型容错）。
// ============================================

export interface SettlementBatchView {
	id: string;
	batchNo: string;
	beneficiaryType: string;
	beneficiaryKey: string;
	beneficiaryName: string;
	periodStart: string | null;
	periodEnd: string | null;
	orderCount: number;
	totalAmountFen: number;
	status: string;
	invoiceNo: string | null;
	invoiceAmountFen: number | null;
	invoicedAt: string | null;
	invoiceRemark: string | null;
	invoiceImageUrls: string[];
	settlementMethod: string | null;
	settledAt: string | null;
	settleNote: string | null;
	createdAt: string | null;
	updatedAt: string | null;
}

export interface SettlementBatchItemView {
	id: string;
	ledgerId: string;
	orderNo: string;
	orderSource: string;
	calcBaseFen: number;
	amountFen: number;
	recordedAt: string | null;
	ledgerStatus: string;
}

export interface SettlementBatchSummary {
	pendingAmountFen: number;
	settledAmountFen: number;
	pendingOrderCount: number;
	/** 在批金额（分）：后端未下发时由列表在批状态汇总兜底 */
	inBatchAmountFen: number | null;
}

export interface SettlementBatchListResult {
	list: SettlementBatchView[];
	total: number;
	summary: SettlementBatchSummary;
}

export interface SettlementBatchDetail {
	batch: SettlementBatchView;
	items: SettlementBatchItemView[];
}

function rawText(value: unknown, fallback = ""): string {
	if (value === null || value === undefined) return fallback;
	return String(value);
}

function rawTextOrNull(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	const s = String(value);
	return s === "" ? null : s;
}

function rawNumberOrNull(value: unknown): number | null {
	if (value === null || value === undefined || value === "") return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}

function rawNumber(value: unknown, fallback = 0): number {
	const n = rawNumberOrNull(value);
	return n === null ? fallback : n;
}

function rawStringList(value: unknown): string[] {
	if (Array.isArray(value)) {
		return value
			.filter((v) => v !== null && v !== undefined)
			.map((v) => String(v))
			.filter(Boolean);
	}
	if (typeof value === "string" && value.trim()) {
		const text = value.trim();
		if (text.startsWith("[")) {
			try {
				const parsed = JSON.parse(text);
				if (Array.isArray(parsed)) return rawStringList(parsed);
			} catch (e) {
				// 非法 JSON 按单值处理
			}
		}
		return [text];
	}
	return [];
}

/** 批次视图归一：兼容缺省字段/类型偏差，不抛错。 */
export function normalizeSettlementBatch(raw: any): SettlementBatchView {
	const r = raw && typeof raw === "object" ? raw : {};
	return {
		id: rawText(r.id ?? r.batchId),
		batchNo: rawText(r.batchNo ?? r.no),
		beneficiaryType: rawText(r.beneficiaryType).toUpperCase(),
		beneficiaryKey: rawText(r.beneficiaryKey),
		beneficiaryName: rawText(r.beneficiaryName ?? r.name),
		periodStart: rawTextOrNull(r.periodStart),
		periodEnd: rawTextOrNull(r.periodEnd),
		orderCount: rawNumber(r.orderCount ?? r.ordersCount, 0),
		totalAmountFen: rawNumber(
			r.totalAmountFen ?? r.totalFen ?? r.amountFen,
			0
		),
		status: rawText(r.status).toUpperCase(),
		invoiceNo: rawTextOrNull(r.invoiceNo),
		invoiceAmountFen: rawNumberOrNull(r.invoiceAmountFen),
		invoicedAt: rawTextOrNull(r.invoicedAt),
		invoiceRemark: rawTextOrNull(r.invoiceRemark),
		invoiceImageUrls: rawStringList(r.invoiceImageUrls),
		settlementMethod: rawTextOrNull(r.settlementMethod),
		settledAt: rawTextOrNull(r.settledAt),
		settleNote: rawTextOrNull(r.settleNote),
		createdAt: rawTextOrNull(r.createdAt),
		updatedAt: rawTextOrNull(r.updatedAt),
	};
}

/** 批次明细归一：orderSource 兼容 ledger 详情里的 source 字段名。 */
export function normalizeSettlementBatchItem(raw: any): SettlementBatchItemView {
	const r = raw && typeof raw === "object" ? raw : {};
	return {
		id: rawText(r.id ?? r.itemId),
		ledgerId: rawText(r.ledgerId),
		orderNo: rawText(r.orderNo),
		orderSource: rawText(r.orderSource ?? r.source).toUpperCase(),
		calcBaseFen: rawNumber(r.calcBaseFen, 0),
		amountFen: rawNumber(r.amountFen ?? r.shareAmountFen, 0),
		recordedAt: rawTextOrNull(r.recordedAt),
		ledgerStatus: rawText(r.ledgerStatus ?? r.status).toUpperCase(),
	};
}

export function normalizeSettlementSummary(raw: any): SettlementBatchSummary {
	const r = raw && typeof raw === "object" ? raw : {};
	return {
		pendingAmountFen: rawNumber(
			r.pendingAmountFen ?? r.pendingFen ?? r.pendingAmount,
			0
		),
		settledAmountFen: rawNumber(
			r.settledAmountFen ?? r.settledFen ?? r.settledAmount,
			0
		),
		pendingOrderCount: rawNumber(
			r.pendingOrderCount ?? r.pendingOrders ?? r.pendingCount,
			0
		),
		inBatchAmountFen: rawNumberOrNull(
			r.inBatchAmountFen ?? r.inBatchFen ?? r.inBatchAmount
		),
	};
}

/** 批次列表响应归一：兼容 {list,total,summary} / 裸数组 / {items}。 */
export function normalizeSettlementBatchList(raw: any): SettlementBatchListResult {
	if (Array.isArray(raw)) {
		const list = raw.map(normalizeSettlementBatch);
		return {
			list,
			total: list.length,
			summary: normalizeSettlementSummary(null),
		};
	}
	const r = raw && typeof raw === "object" ? raw : {};
	const rawList = Array.isArray(r.list)
		? r.list
		: Array.isArray(r.items)
			? r.items
			: [];
	const list = rawList.map(normalizeSettlementBatch);
	return {
		list,
		total: rawNumber(r.total, list.length),
		summary: normalizeSettlementSummary(r.summary),
	};
}

/** 批次详情响应归一：兼容 {batch, items} / 批次对象内嵌 items。 */
export function normalizeSettlementBatchDetail(raw: any): SettlementBatchDetail {
	const r = raw && typeof raw === "object" ? raw : {};
	const batchRaw = r.batch && typeof r.batch === "object" ? r.batch : r;
	const itemsRaw = Array.isArray(r.items)
		? r.items
		: Array.isArray(batchRaw.items)
			? batchRaw.items
			: [];
	return {
		batch: normalizeSettlementBatch(batchRaw),
		items: itemsRaw.map(normalizeSettlementBatchItem),
	};
}

export type SettlementBatchStatus =
	| "DRAFT"
	| "INVOICED"
	| "EXECUTING"
	| "SETTLED"
	| "PARTIAL_FAILED"
	| "CANCELLED";

/** 批次状态 → 中文文案（未知值原样返回，空值占位）。 */
export function batchStatusLabel(status: string | null | undefined): string {
	const key = String(status || "").toUpperCase();
	if (key === "DRAFT") return "待开票";
	if (key === "INVOICED") return "待放行";
	if (key === "EXECUTING") return "执行中";
	if (key === "SETTLED") return "已结算";
	if (key === "PARTIAL_FAILED") return "部分失败";
	if (key === "CANCELLED") return "已取消";
	return String(status || "—");
}

/** 批次状态 → 展示配色（前景色/背景色）；未知走灰色。 */
export function batchStatusTone(status: string | null | undefined): {
	color: string;
	bg: string;
} {
	const key = String(status || "").toUpperCase();
	if (key === "DRAFT") return { color: "#D97706", bg: "#FFFBEB" };
	if (key === "INVOICED") return { color: "#2563EB", bg: "#EFF6FF" };
	if (key === "EXECUTING") return { color: "#6E47B0", bg: "#F1EAF9" };
	if (key === "SETTLED") return { color: "#16A34A", bg: "#ECFDF5" };
	if (key === "PARTIAL_FAILED") return { color: "#DC2626", bg: "#FEF2F2" };
	if (key === "CANCELLED") return { color: "#8A8A92", bg: "#F4F4F6" };
	return { color: "#8A8A92", bg: "#F4F4F6" };
}

/** 受益方类型 → 中文；未知原样显示。 */
export function beneficiaryTypeLabel(type: string | null | undefined): string {
	const key = String(type || "").toUpperCase();
	if (key === "DEALER") return "经销商";
	if (key === "STORE") return "门店";
	if (key === "BEAUTICIAN") return "美容师";
	if (key === "BRAND") return "品牌";
	return String(type || "—");
}

/** 结算方式 → 中文；未知原样显示。 */
export function settlementMethodLabel(method: string | null | undefined): string {
	const key = String(method || "").toUpperCase();
	if (key === "OFFLINE") return "线下打款";
	if (key === "WX_PROFIT_SHARING") return "微信分账";
	return String(method || "—");
}

/** 批次卡底部发票状态文案。 */
export function batchInvoiceSummary(batch: SettlementBatchView | null | undefined): string {
	if (!batch) return "";
	if (batch.invoiceNo) {
		const amount =
			batch.invoiceAmountFen != null ? ` · ${formatFen(batch.invoiceAmountFen)}` : "";
		return `已开票 ${batch.invoiceNo}${amount}`;
	}
	const status = String(batch.status || "").toUpperCase();
	if (status === "DRAFT") return "尚未提交发票";
	if (status === "CANCELLED") return "批次已取消";
	return "未登记发票";
}

/** 在批状态：占用资金但尚未到达终态。 */
export const IN_BATCH_STATUSES = ["DRAFT", "INVOICED", "EXECUTING", "PARTIAL_FAILED"];

/** 汇总在批金额（分）：列表内处于在批状态的批次合计。 */
export function sumInBatchFen(list: SettlementBatchView[] | null | undefined): number {
	if (!Array.isArray(list)) return 0;
	return list.reduce((sum, b) => {
		const status = String(b?.status || "").toUpperCase();
		if (!IN_BATCH_STATUSES.includes(status)) return sum;
		const n = Number(b?.totalAmountFen);
		return sum + (Number.isFinite(n) ? n : 0);
	}, 0);
}

/** 批次是否已有可展示的发票信息。 */
export function hasBatchInvoiceInfo(batch: SettlementBatchView | null | undefined): boolean {
	if (!batch) return false;
	return !!(
		batch.invoiceNo ||
		batch.invoicedAt ||
		batch.invoiceAmountFen != null ||
		batch.invoiceRemark ||
		(batch.invoiceImageUrls && batch.invoiceImageUrls.length)
	);
}

/** 结算角色能力：dealer 经销商 / manager 店长 / employee 美容师·美导 / hq 总部 / null 未知。 */
export type SettlementRoleKind = "dealer" | "manager" | "employee" | "hq" | null;

/** 由会话 staff（scope × identities）推导结算角色；推导不出返回 null。 */
export function resolveSettlementRole(
	staff?: { scope?: string | null; identities?: unknown } | null
): SettlementRoleKind {
	if (!staff || !staff.scope) return null;
	const scope = String(staff.scope).toUpperCase();
	if (scope === "HQ") return "hq";
	if (scope === "DEALER") return "dealer";
	if (scope === "STORE") return "manager";
	if (scope === "SELF") {
		const identities = Array.isArray(staff.identities)
			? staff.identities.map((x) => String(x))
			: [];
		if (identities.includes("guide") || identities.includes("expert")) return "employee";
		return null;
	}
	return null;
}

/** 商城会话不可用时的角色兜底：从本仓 user.info 推一个近似角色（拿不准返回 null）。 */
export function resolveSettlementRoleFromUserInfo(info: any): SettlementRoleKind {
	if (!info || typeof info !== "object") return null;
	const admin = info.admin && typeof info.admin === "object" ? info.admin : {};
	const dealer = admin.dealer && typeof admin.dealer === "object" ? admin.dealer : {};
	const roleName = mapRoleLabel(admin.roleName || info.roleName || "");
	if (roleName.includes("店长")) return "manager";
	if (roleName.includes("美导") || roleName.includes("美容师")) return "employee";
	if (dealer.isStore === 1 || info.isStore === 1) return "employee";
	if (admin.dealerId || info.dealerId || info.dealerName) return "dealer";
	return null;
}

/**
 * 是否展示「提交发票」表单：仅经销商/店长 + 批次 DRAFT + 受益方类型与角色匹配。
 * 批次范围（是否本人）由服务端 list/detail 权限保证。
 */
export function canSubmitInvoice(
	batch: { status?: string | null; beneficiaryType?: string | null } | null | undefined,
	role: SettlementRoleKind
): boolean {
	if (!batch) return false;
	if (String(batch.status || "").toUpperCase() !== "DRAFT") return false;
	const type = String(batch.beneficiaryType || "").toUpperCase();
	if (role === "dealer") return type === "DEALER";
	if (role === "manager") return type === "STORE";
	return false;
}

/** 入口副标题（按角色）：分账结算入口卡用。 */
export function settlementEntrySubtitle(role: SettlementRoleKind): string {
	if (role === "dealer") return "查看本经销商结算批次并提交发票";
	if (role === "manager") return "查看本店结算批次并提交发票";
	if (role === "employee") return "查看本人分账结算批次";
	if (role === "hq") return "查看全部结算批次";
	return "";
}

/** 元 → 分：仅接受最多两位小数的非负数；非法返回 null。 */
export function yuanToFen(input: string | number | null | undefined): number | null {
	if (input === null || input === undefined) return null;
	const text = String(input).trim();
	if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
	const n = Number(text);
	if (!Number.isFinite(n) || n < 0) return null;
	return Math.round(n * 100);
}

/** 分 → 输入框用的元字符串（无 ¥ 符号）：12345 → "123.45"；空值返回 ""。 */
export function fenToYuanInput(fen: number | null | undefined): string {
	if (fen === null || fen === undefined) return "";
	const n = Number(fen);
	if (!Number.isFinite(n)) return "";
	return (n / 100).toFixed(2);
}

/** 本地日期 → YYYY-MM-DD（默认今天）。 */
export function todayDateInput(now: Date = new Date()): string {
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

/** YYYY-MM-DD → ISO 字符串（按北京时间零点解释）；非法返回 null。 */
export function dateInputToIso(dateStr: string | null | undefined): string | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || "").trim());
	if (!m) return null;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const check = new Date(Date.UTC(y, mo - 1, d));
	if (
		check.getUTCFullYear() !== y ||
		check.getUTCMonth() !== mo - 1 ||
		check.getUTCDate() !== d
	) {
		return null;
	}
	// 北京时间（UTC+8）零点 = UTC 前一日 16:00
	return new Date(Date.UTC(y, mo - 1, d, 0, 0, 0) - 8 * 3600 * 1000).toISOString();
}

/** 日期展示 YYYY-MM-DD；空/非法返回占位符。 */
export function formatSettlementDate(value: unknown, fallback = "—"): string {
	const text = formatDateTime(value, "");
	if (!text) return fallback;
	return text.slice(0, 10);
}

export interface SettlementInvoiceFormInput {
	invoiceNo: string;
	invoicedAt: string;
	amountYuan: string | number;
	imageUrls: string[];
}

export interface SettlementInvoiceValidation {
	ok: boolean;
	message?: string;
	invoiceAmountFen?: number;
	invoicedAtIso?: string;
}

/** 发票表单校验（提交前）：发票号、开票日期、价税合计（元→分）、图片 1–5 张。 */
export function validateInvoiceForm(
	input: SettlementInvoiceFormInput | null | undefined
): SettlementInvoiceValidation {
	if (!input) return { ok: false, message: "请填写发票信息" };
	const invoiceNo = String(input.invoiceNo || "").trim();
	if (!invoiceNo) return { ok: false, message: "请填写发票号码" };
	const invoicedAtIso = dateInputToIso(input.invoicedAt);
	if (!invoicedAtIso) return { ok: false, message: "请选择开票日期" };
	const amountFen = yuanToFen(input.amountYuan);
	if (amountFen === null) {
		return { ok: false, message: "请填写正确的价税合计金额（最多两位小数）" };
	}
	if (amountFen <= 0) {
		return { ok: false, message: "价税合计金额需大于 0" };
	}
	const urls = Array.isArray(input.imageUrls)
		? input.imageUrls.filter((u) => typeof u === "string" && u.trim())
		: [];
	if (urls.length < 1) return { ok: false, message: "请至少上传 1 张发票图片" };
	if (urls.length > 5) return { ok: false, message: "发票图片最多上传 5 张" };
	return { ok: true, invoiceAmountFen: amountFen, invoicedAtIso };
}

// ============================================
// 入口金额卡 + 订单级分账明细（item 176，B 方案）
// 契约（meiliclub）：
//   GET /api/staff/settlement/ledgers?status=ALL|PENDING|IN_BATCH|SETTLED&page=&pageSize=
//     → { list: item[], total, page, pageSize, summary }
//   item = MallStaffProfitSharingLedgerDetail + shareBatchId: string | null
//   summary 同批次列表 summary。
// ============================================

/** 订单级分账明细状态（列表筛选与卡片标签）。 */
export type SettlementLedgerStatus = "PENDING" | "IN_BATCH" | "SETTLED";

export interface SettlementLedgerItemView {
	id: string;
	orderNo: string;
	/** 订单来源：OrderSource（MINIAPP / STORE / STORE_COUPON / KF_SESSION 等） */
	source: string;
	/** PENDING / IN_BATCH / SETTLED */
	status: string;
	/** 分账基数（分）：订单金额 */
	calcBaseFen: number;
	/** 手续费率（bps）；老数据缺省为 null */
	feeRateBps?: number | null;
	/** 手续费金额（分）；老数据缺省为 null */
	feeAmountFen?: number | null;
	dealerRateBps: number;
	dealerAmountFen: number;
	storeRateBps: number;
	storeAmountFen: number;
	beauticianRateBps: number | null;
	beauticianAmountFen: number | null;
	beauticianExternalId: number | null;
	brandAmountFen: number;
	dealerName: string | null;
	storeName: string | null;
	recordedAt: string | null;
	settledAt: string | null;
	settleNote: string | null;
	viewerRole: string;
	viewerAmountFen: number | null;
	/** 命中的结算批次 id；未入批为 null */
	shareBatchId: string | null;
	/** 命中的结算批次号（可选，后端下发则展示） */
	shareBatchNo: string | null;
	/** 命中的批次结算状态（可选，沿用批次状态枚举） */
	shareSettleState: string | null;
}

export interface SettlementLedgerListResult {
	list: SettlementLedgerItemView[];
	total: number;
	page: number;
	pageSize: number;
	summary: SettlementBatchSummary;
}

/** 分账流水归一：兼容缺省字段/类型偏差，不抛错。 */
export function normalizeSettlementLedger(raw: any): SettlementLedgerItemView {
	const r = raw && typeof raw === "object" ? raw : {};
	return {
		id: rawText(r.id ?? r.ledgerId),
		orderNo: rawText(r.orderNo),
		source: rawText(r.source ?? r.orderSource).toUpperCase(),
		status: rawText(r.status ?? r.ledgerStatus).toUpperCase(),
		calcBaseFen: rawNumber(r.calcBaseFen, 0),
		feeRateBps: rawNumberOrNull(r.feeRateBps),
		feeAmountFen: rawNumberOrNull(r.feeAmountFen),
		dealerRateBps: rawNumber(r.dealerRateBps, 0),
		dealerAmountFen: rawNumber(r.dealerAmountFen, 0),
		storeRateBps: rawNumber(r.storeRateBps, 0),
		storeAmountFen: rawNumber(r.storeAmountFen, 0),
		beauticianRateBps: rawNumberOrNull(r.beauticianRateBps),
		beauticianAmountFen: rawNumberOrNull(r.beauticianAmountFen),
		beauticianExternalId: rawNumberOrNull(r.beauticianExternalId),
		brandAmountFen: rawNumber(r.brandAmountFen, 0),
		dealerName: rawTextOrNull(r.dealerName),
		storeName: rawTextOrNull(r.storeName),
		recordedAt: rawTextOrNull(r.recordedAt),
		settledAt: rawTextOrNull(r.settledAt),
		settleNote: rawTextOrNull(r.settleNote),
		viewerRole: rawText(r.viewerRole).toUpperCase(),
		viewerAmountFen: rawNumberOrNull(r.viewerAmountFen),
		shareBatchId: rawTextOrNull(r.shareBatchId ?? r.batchId),
		shareBatchNo: rawTextOrNull(r.shareBatchNo ?? r.batchNo),
		shareSettleState: rawTextOrNull(r.shareSettleState)
			? rawText(r.shareSettleState).toUpperCase()
			: null,
	};
}

/** 分账流水列表响应归一：兼容 {list,total,page,pageSize,summary} / 裸数组 / {items}。 */
export function normalizeSettlementLedgerList(raw: any): SettlementLedgerListResult {
	if (Array.isArray(raw)) {
		const list = raw.map(normalizeSettlementLedger);
		return {
			list,
			total: list.length,
			page: 1,
			pageSize: list.length || 20,
			summary: normalizeSettlementSummary(null),
		};
	}
	const r = raw && typeof raw === "object" ? raw : {};
	const rawList = Array.isArray(r.list)
		? r.list
		: Array.isArray(r.items)
			? r.items
			: [];
	const list = rawList.map(normalizeSettlementLedger);
	return {
		list,
		total: rawNumber(r.total, list.length),
		page: rawNumber(r.page, 1) || 1,
		pageSize: rawNumber(r.pageSize, 20) || 20,
		summary: normalizeSettlementSummary(r.summary),
	};
}

/** 分账流水状态 → 中文文案：PENDING→待结 / IN_BATCH→在批 / SETTLED→已结。 */
export function settlementLedgerStatusLabel(status: string | null | undefined): string {
	const key = String(status || "").toUpperCase();
	if (key === "PENDING") return "待结";
	if (key === "IN_BATCH") return "在批";
	if (key === "SETTLED") return "已结";
	return String(status || "—");
}

/** 分账流水状态 → 展示配色（前景色/背景色）；未知走灰色。 */
export function settlementLedgerStatusTone(status: string | null | undefined): {
	color: string;
	bg: string;
} {
	const key = String(status || "").toUpperCase();
	if (key === "PENDING") return { color: "#D97706", bg: "#FFFBEB" };
	if (key === "IN_BATCH") return { color: "#6E47B0", bg: "#F1EAF9" };
	if (key === "SETTLED") return { color: "#16A34A", bg: "#ECFDF5" };
	return { color: "#8A8A92", bg: "#F4F4F6" };
}

/** 未结金额（分）= 待结 + 在批；空值/非法按 0 兜底。 */
export function sumUnsettledFen(
	summary:
		| { pendingAmountFen?: number | null; inBatchAmountFen?: number | null }
		| null
		| undefined
): number {
	if (!summary) return 0;
	const pending = Number(summary.pendingAmountFen);
	const inBatch = Number(summary.inBatchAmountFen);
	return (Number.isFinite(pending) ? pending : 0) + (Number.isFinite(inBatch) ? inBatch : 0);
}

/** 分 → ¥x,xxx.xx（千分位分组，入口大号金额用）。非法/空值按 0 处理。 */
export function formatFenGrouped(fen: number | null | undefined): string {
	const n = Number(fen);
	const safe = Number.isFinite(n) ? n : 0;
	const negative = safe < 0;
	const [intPart, decPart] = (Math.abs(safe) / 100).toFixed(2).split(".");
	const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return `${negative ? "-" : ""}¥${grouped}.${decPart}`;
}

/** 入口角色标签：经销商「本经销商」/ 店长「本店」/ 员工「本人」/ 总部「总部」。 */
export function settlementScopeLabel(role: SettlementRoleKind): string {
	if (role === "dealer") return "本经销商";
	if (role === "manager") return "本店";
	if (role === "employee") return "本人";
	if (role === "hq") return "总部";
	return "";
}

/** 入口金额卡第二行：待结 ¥x · 在批 ¥x · 已结 ¥y；summary 缺失返回空串。 */
export function settlementSummaryLine(
	summary: SettlementBatchSummary | null | undefined
): string {
	if (!summary) return "";
	return `待结 ${formatFen(summary.pendingAmountFen)} · 在批 ${formatFen(
		summary.inBatchAmountFen
	)} · 已结 ${formatFen(summary.settledAmountFen)}`;
}

/** 分账指标方格主数字：有 summary 显示未结金额，缺失返回「--」（不造 0）。 */
export function settlementMetricAmount(
	summary: SettlementBatchSummary | null | undefined
): string {
	if (!summary) return "--";
	return formatFenGrouped(sumUnsettledFen(summary));
}

/**
 * 分账指标方格主数字字号档位：1/3 宽指标卡内按字符长度降档，避免金额溢出。
 * md = 默认 35rpx；sm = 28rpx（¥1,234.56 这类）；xs = 23rpx（百万级以上）。
 */
export function settlementMetricAmountSize(
	text: string | null | undefined
): "md" | "sm" | "xs" {
	const len = Array.from(String(text ?? "")).length;
	if (len <= 7) return "md";
	if (len <= 10) return "sm";
	return "xs";
}

/** 分账明细空态文案（按当前筛选状态）。 */
export function settlementLedgerEmptyText(status: string | null | undefined): string {
	const key = String(status || "ALL").toUpperCase();
	if (key === "PENDING") return "暂无待结的分账明细";
	if (key === "IN_BATCH") return "暂无在批的分账明细";
	if (key === "SETTLED") return "暂无已结的分账明细";
	return "暂无分账明细";
}

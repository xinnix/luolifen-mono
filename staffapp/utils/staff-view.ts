import { isExpired } from "./datetime";

/** 任务类型标签与配色；从 1204 演示层抽到产线，不依赖 /@/mock/*。 */
export const KIND: Record<string, [string, string]> = {
	repurchase: ["复购", "k-repurchase"],
	follow: ["回访", "k-follow"],
	birthday: ["生日", "k-birthday"],
	after: ["售后", "k-after"],
	receive: ["待收货", "k-receive"],
	exception: ["异常", "k-exception"],
	stock: ["库存", "k-stock"],
	manage: ["督办", "k-manage"],
	audit: ["核查", "k-audit"],
	material: ["营销", "k-material"],
	store_visit: ["到店", "k-follow"],
	content: ["内容", "k-material"],
	// 后端 STAFF_TASK_TYPES / CopilotTaskType 逐项对齐
	// （meiliclub infra/shared COPILOT_TASK_TYPE_META label），kindFrom 直传的枚举键也要有中文标签。
	reception_prep: ["接待准备", "k-follow"],
	aftersale_visit: ["售后回访", "k-after"],
	receive_pending: ["待收货", "k-receive"],
	receive_auto_soon: ["即将自动收货", "k-receive"],
	receipt_abnormal: ["异常单待处理", "k-exception"],
	return_visit: ["退货回访", "k-after"],
	return_escalation: ["退回上级", "k-manage"],
	stock_warning: ["库存预警", "k-stock"],
	stock_mixed_check: ["窜货核查", "k-audit"],
	staff_follow_up: ["员工端跟进", "k-follow"],
	new_customer_visit: ["新客回访", "k-follow"],
	repurchase_remind: ["复购提醒", "k-repurchase"],
	performance_visit: ["业绩回访", "k-audit"],
	performance_deadline: ["业绩登记到期", "k-audit"],
	skin_test_visit: ["测肤回访", "k-follow"],
	shipment_followup: ["发货后跟进", "k-receive"],
	// Copilot 其它类型
	escalation: ["转接交接", "k-manage"],
};

export const KIND_TONE: Record<string, string> = {
	repurchase: "lilac",
	follow: "lime",
	birthday: "lilac",
	after: "quiet",
	receive: "quiet",
	exception: "lilac",
	stock: "quiet",
	manage: "lime",
	audit: "lilac",
	material: "lilac",
	store_visit: "lime",
	content: "lilac",
	reception_prep: "lime",
	aftersale_visit: "quiet",
	receive_pending: "quiet",
	receive_auto_soon: "quiet",
	receipt_abnormal: "lilac",
	return_visit: "quiet",
	return_escalation: "lime",
	stock_warning: "quiet",
	stock_mixed_check: "lilac",
	staff_follow_up: "lime",
	new_customer_visit: "lime",
	repurchase_remind: "lilac",
	performance_visit: "lilac",
	performance_deadline: "lilac",
	skin_test_visit: "lime",
	shipment_followup: "quiet",
	escalation: "lime",
};

const KIND_FALLBACK = "任务";

/** 枚举键归一：大小写 / 连字符 / 驼峰都收敛到 snake_case（reception_prep / RECEPTION_PREP / receptionPrep）。 */
export function normalizeKindKey(kind: unknown): string {
	const raw = String(kind ?? "").trim();
	if (!raw) return "";
	return raw
		.replace(/([a-z0-9])([A-Z])/g, "$1_$2")
		.toLowerCase()
		.replace(/[\s-]+/g, "_");
}

/** 去下划线紧凑索引，兜住 receptionprep 这类无分隔写法。 */
const KIND_COMPACT: Record<string, [string, string]> = {};
const TONE_COMPACT: Record<string, string> = {};
for (const [key, value] of Object.entries(KIND)) {
	KIND_COMPACT[key.replace(/_/g, "")] = value;
}
for (const [key, value] of Object.entries(KIND_TONE)) {
	TONE_COMPACT[key.replace(/_/g, "")] = value;
}

export const TASK_RESULTS = ["未接通", "已联系", "有意向", "已复购"];

/** 后端 outcome 枚举 → 中文标签（契约 StaffTaskOutcomeSchema：NOT_REACHED/CONTACTED/INTERESTED/REPURCHASED）。 */
const TASK_OUTCOME_LABEL: Record<string, string> = {
	NOT_REACHED: "未接通",
	CONTACTED: "已联系",
	INTERESTED: "有意向",
	REPURCHASED: "已复购",
};

/** 后端枚举 → 中文标签；未知值原样返回（后端新增枚举时不至于显示成空）。 */
export function outcomeLabel(outcome: string | null | undefined): string {
	if (!outcome) return "";
	return TASK_OUTCOME_LABEL[outcome] || outcome;
}

/** 中文标签 → 后端枚举；非标签值（已是枚举）原样返回。 */
export function outcomeToEnum(label: string): string {
	for (const [en, zh] of Object.entries(TASK_OUTCOME_LABEL)) {
		if (zh === label) return en;
	}
	return label;
}

const TASK_STATUS_LABEL: Record<string, string> = {
	PENDING: "待办",
	DONE: "已完成",
	DISMISSED: "已取消",
	EXPIRED: "已过期",
	CLOSED: "已关闭",
};

const COUPON_STATUS_LABEL: Record<string, string> = {
	ISSUED: "待核销",
	REDEEMED: "已核销",
	EXPIRED: "已过期",
};

const ORDER_STATUS_LABEL: Record<string, string> = {
	PAID: "待核销",
	COMPLETED: "已完成",
	CANCELLED: "已取消",
};

/**
 * 任务类型 → 中文标签。
 * 未映射的英文/枚举值绝不原样展示（兜底「任务」）；后端或演示数据已是中文则原样保留。
 */
export function kindOf(kind: string) {
	const raw = String(kind ?? "").trim();
	if (!raw) return KIND_FALLBACK;
	const key = normalizeKindKey(raw);
	const hit = KIND[key] || KIND_COMPACT[key.replace(/_/g, "")];
	if (hit) return hit[0];
	if (/[\u4e00-\u9fff]/.test(raw)) return raw;
	return KIND_FALLBACK;
}

export function toneOf(kind: string) {
	const key = normalizeKindKey(kind);
	return KIND_TONE[key] || TONE_COMPACT[key.replace(/_/g, "")] || "lilac";
}

export function taskStatusLabel(status: string) {
	return TASK_STATUS_LABEL[status] || status || "待办";
}

export function couponStatusLabel(status: string) {
	return COUPON_STATUS_LABEL[status] || status || "—";
}

export function orderStatusLabel(status: string) {
	return ORDER_STATUS_LABEL[status] || status || "—";
}

export interface StoreVisitOrderLike {
	orderStatus?: string | null;
	couponStatus?: string | null;
	expireAt?: string | number | null;
	canFulfill?: boolean;
}

/** 到店券不可核销时的分类文案：已核销 / 已过期 / 其它状态。 */
export function storeVisitBlockReason(order: StoreVisitOrderLike): string {
	if (order.orderStatus === "COMPLETED" || order.couponStatus === "REDEEMED") {
		return "已核销：这张券已经完成核销，无需重复操作。";
	}
	if (order.couponStatus === "EXPIRED" || (order.expireAt && isExpired(order.expireAt))) {
		return "已过期：券已过有效期，无法核销。请让顾客重新领取。";
	}
	if (order.canFulfill === false) {
		return "当前状态不可核销，请刷新券码或联系管理员。";
	}
	return "";
}

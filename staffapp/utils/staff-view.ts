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
};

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

export function kindOf(kind: string) {
	return (KIND[kind] || [kind || "任务"])[0];
}

export function toneOf(kind: string) {
	return KIND_TONE[kind] || "lilac";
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

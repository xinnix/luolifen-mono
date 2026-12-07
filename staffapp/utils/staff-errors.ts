import { MallApiError, type MallStaffOrder } from "/@/cool/service/mall";
import { storeVisitBlockReason } from "/@/utils/staff-view";

function codeOf(err: any): string {
	return String(err?.code || err?.errorCode || "").toUpperCase();
}

function messageOf(err: any): string {
	return String(err?.message || "").trim();
}

/** 到店核销的业务错误文案；越权门店、已核销、已过期分别给可操作说明。 */
export function storeVisitErrorMessage(err: any, order?: MallStaffOrder | null): string {
	const code = codeOf(err);
	const message = messageOf(err);
	const status = err instanceof MallApiError ? err.statusCode : Number(err?.statusCode) || 0;

	if (code.includes("NO_STORE_BINDING")) {
		return "当前账号未关联门店，无法核销。请联系管理员完成门店关联。";
	}
	if (code.includes("OUT_OF_SCOPE") || status === 403) {
		return "越权门店：该订单不属于本门店或所辖区域，无法核销。请确认顾客选择的门店。";
	}
	if (code.includes("CODE_INVALID") || message.includes("券码无效")) {
		return "券码无效或已被篡改，请让顾客重新出示到店券。";
	}
	if (code.includes("ORDER_NOT_FOUND") || status === 404) {
		return "没有找到对应的到店单，请让顾客刷新券码后重试。";
	}
	if (code.includes("SECRET_MISSING")) {
		return "核销服务暂未配置，请联系管理员。";
	}
	if (code.includes("COUPON_INVALID") || code.includes("INVALID_STATUS")) {
		const block = order ? storeVisitBlockReason(order) : "";
		if (block) return block;
		if (message.includes("过期")) return "已过期：券已过有效期，无法核销。请让顾客重新领取。";
		if (message.includes("已核销") || message.includes("COMPLETED")) {
			return "已核销：这张券已经完成核销，无需重复操作。";
		}
		return "券状态已变化，无法核销。请刷新券码或联系管理员。";
	}
	if (status === 401 || code.includes("STAFF_SESSION_EXPIRED")) {
		return "登录状态已过期，请重新进入后再试。";
	}
	if (code.includes("MALL_SESSION_UNAVAILABLE") || code.includes("NETWORK_ERROR")) {
		return "服务暂不可用，请检查网络后下拉重试。";
	}
	return message || "核销失败，请稍后重试。";
}

/** 今天 / 任务接口未上线时的统一降级文案；保留服务端可读错误。 */
export function staffServiceErrorMessage(err: any): string {
	const code = codeOf(err);
	const message = messageOf(err);
	if (code.includes("MALL_SESSION_UNAVAILABLE") || code.includes("NETWORK_ERROR")) {
		return "服务暂不可用，请检查网络后下拉重试。";
	}
	if (code.includes("STAFF_SESSION_EXPIRED")) {
		return "登录状态已过期，请重新进入后再试。";
	}
	return message || "服务暂不可用，请稍后再试。";
}

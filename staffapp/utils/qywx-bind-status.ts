/**
 * 员工端企业微信绑定提示纯逻辑（便于单测）。
 *
 * 判定口径：user.info.qywxUserId（GET /app/staff/info/person 返回的 staff_staff 全字段）
 * 为空且非体验模式 → 提示未绑定；有值或体验模式 → 不提示。
 */

/** 首页 /「我的」页未绑定提示条文案 */
export const QYWX_BIND_HINT_TEXT =
	"企业微信未绑定：无法下挂客户进行业绩分成，也无法及时收到关键事项通知";

/** 提示条按钮文案 */
export const QYWX_BIND_HINT_ACTION = "去绑定";

/** 非企微环境（普通微信内）引导弹窗正文 */
export const QYWX_BIND_GUIDE_MODAL_CONTENT =
	"请在企业微信中打开员工端，使用「企业微信登录」一次完成绑定";

/** 引导弹窗确认按钮文案 */
export const QYWX_BIND_GUIDE_MODAL_CONFIRM = "我知道了";

/** 企业微信内绑定成功提示 */
export const QYWX_BIND_SUCCESS_TOAST = "企业微信绑定成功";

export interface QywxBindHintInput {
	/** staff_staff.qywxUserId（未绑定为空/缺省） */
	qywxUserId?: unknown;
	/** 是否体验模式（isExperienceActive()） */
	experienceActive?: boolean;
	/** 本次启动内是否已点击关闭暂时收起 */
	dismissed?: boolean;
}

/** qywxUserId 是否有值（仅空白视为未绑定） */
export function isQywxBindingComplete(qywxUserId: unknown): boolean {
	if (typeof qywxUserId === "string") {
		return qywxUserId.trim().length > 0;
	}
	if (typeof qywxUserId === "number") {
		return Number.isFinite(qywxUserId) && qywxUserId > 0;
	}
	return false;
}

/** 是否展示未绑定提示条 */
export function shouldShowQywxBindHint(input: QywxBindHintInput): boolean {
	if (input.experienceActive || input.dismissed) {
		return false;
	}
	return !isQywxBindingComplete(input.qywxUserId);
}

/** 点击「去绑定」的入口动作：企微内走企微登录绑定，普通微信内只弹引导弹窗 */
export type QywxBindEntryAction = "qywx-login" | "guide-modal";

export function resolveQywxBindEntryAction(input: {
	inWorkEnv: boolean;
}): QywxBindEntryAction {
	return input.inWorkEnv ? "qywx-login" : "guide-modal";
}

import { toast } from "/@/utils/feedback";
import { EXPERIENCE_TOAST, isExperienceActive } from "/@/mock/experience/state";

/**
 * 写操作成功提示：体验模式下统一替换为「体验模式：模拟提交，未写入系统」，
 * 正常模式保持原提示文案。
 */
export function writeToast(normal: string) {
	toast(isExperienceActive() ? EXPERIENCE_TOAST : normal);
}

/** 体验模式下模拟拨号提示 */
export function expCallToast() {
	toast("体验模式：模拟拨号，未真实呼叫");
}

/** 体验模式下模拟打开企微会话提示 */
export function expOpenChatToast() {
	toast("体验模式：模拟打开企微会话，未真实跳转");
}

export { isExperienceActive };

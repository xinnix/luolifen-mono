/**
 * 「去会话」打开企微顾客单聊纯逻辑（便于单测）。
 *
 * 流程：wx.qy.login（建立 session_key）→
 * wx.qy.openEnterpriseChat({ userIds: "", externalUserIds: <单个 external_userid>,
 * groupName: "", chatId: "" })。
 * 仅企业微信客户端内的小程序可用；普通微信 / H5 / 体验模式给出对应提示，不发起请求、不抛错。
 */

import { toast } from "/@/utils/feedback";
import { expOpenChatToast, isExperienceActive } from "/@/utils/experience-feedback";

/** 非企微环境（普通微信 / H5）引导提示 */
export const OPEN_CHAT_ENV_UNSUPPORTED_TOAST =
	"请在企微客户端内打开员工端后使用『去会话』";

/** 顾客未关联企微外部联系人提示 */
export const OPEN_CHAT_NO_EXTERNAL_USER_TOAST = "该顾客尚未关联企业微信";

/** 企微登录（建立 session_key）失败提示 */
export const OPEN_CHAT_LOGIN_FAILED_TOAST = "企业微信会话获取失败，请稍后重试";

/** 打开企微会话失败提示 */
export const OPEN_CHAT_FAILED_TOAST = "打开企微会话失败，请稍后重试";

/** openCustomerChat 结果（便于调用方/单测判定分支） */
export type OpenCustomerChatOutcome =
	| "opened"
	| "experience"
	| "env-unsupported"
	| "missing-external-id"
	| "login-failed"
	| "open-failed"
	| "in-flight";

export interface OpenCustomerChatDeps {
	/** 微信小程序全局 wx（默认取 MP-WEIXIN 全局对象；单测可注入） */
	wx?: any;
	/** 轻提示（默认 uni.showToast；单测可注入） */
	toast?: (title: string) => void;
	/** 是否体验模式（默认 isExperienceActive；单测可注入） */
	isExperience?: () => boolean;
	/** 体验模式提示（默认 expOpenChatToast；单测可注入） */
	experienceToast?: () => void;
	/** 失败日志（默认 console.warn；单测可注入） */
	warn?: (...args: any[]) => void;
}

/** 微信小程序全局 wx（非 MP-WEIXIN 构建恒为 null） */
export function currentWx(): any {
	// #ifdef MP-WEIXIN
	// @ts-ignore
	if (typeof wx !== "undefined") return wx;
	// #endif
	return null;
}

/**
 * 当前运行环境是否具备企微打开单聊能力：
 * wx 存在、wx.qy 存在，且同时提供 login 与 openEnterpriseChat。
 */
export function hasQyOpenChatApi(wxObj: any): boolean {
	const qy = wxObj && typeof wxObj === "object" ? wxObj.qy : null;
	return (
		!!qy &&
		typeof qy.login === "function" &&
		typeof qy.openEnterpriseChat === "function"
	);
}

function errorText(err: any): string {
	if (!err) return "";
	if (typeof err === "string") return err;
	return String(err.errMsg || err.message || err.msg || "");
}

function qyLogin(qy: any): Promise<void> {
	return new Promise((resolve, reject) => {
		try {
			qy.login({
				success: () => resolve(),
				fail: (err: any) => reject(err || { errMsg: "qy.login:fail" }),
			});
		} catch (err) {
			reject(err);
		}
	});
}

function qyOpenEnterpriseChat(qy: any, externalUserId: string): Promise<void> {
	return new Promise((resolve, reject) => {
		try {
			qy.openEnterpriseChat({
				userIds: "",
				externalUserIds: externalUserId,
				groupName: "",
				chatId: "",
				success: () => resolve(),
				fail: (err: any) =>
					reject(err || { errMsg: "openEnterpriseChat:fail" }),
			});
		} catch (err) {
			reject(err);
		}
	});
}

/** 防重复点击互斥标记（同一时刻只允许一次 登录→打开会话 流程） */
let inFlight = false;

/**
 * 打开与指定顾客的企微单聊窗口。
 *
 * 分支顺序：体验模式 → 非企微环境 → externalUserId 为空 → 企微内 login → openEnterpriseChat。
 * 任何失败均 toast 可读文案并返回结果码，不向外抛错。
 */
export async function openCustomerChat(
	externalUserId: string,
	deps: OpenCustomerChatDeps = {}
): Promise<OpenCustomerChatOutcome> {
	const showToast = deps.toast || toast;
	const experienceActive = deps.isExperience || isExperienceActive;
	const experienceToast = deps.experienceToast || expOpenChatToast;
	const warn = deps.warn || ((...args: any[]) => console.warn(...args));

	// 体验模式：本地演示态，不触碰企微 API
	if (experienceActive()) {
		experienceToast();
		return "experience";
	}

	const wxObj = deps.wx !== undefined ? deps.wx : currentWx();
	if (!hasQyOpenChatApi(wxObj)) {
		showToast(OPEN_CHAT_ENV_UNSUPPORTED_TOAST);
		return "env-unsupported";
	}

	const externalId = String(externalUserId || "").trim();
	if (!externalId) {
		showToast(OPEN_CHAT_NO_EXTERNAL_USER_TOAST);
		return "missing-external-id";
	}

	if (inFlight) return "in-flight";
	inFlight = true;
	try {
		const qy = wxObj.qy;
		// 必须先 wx.qy.login 建立 session_key，openEnterpriseChat 才可用
		try {
			await qyLogin(qy);
		} catch (err: any) {
			warn("[open-customer-chat] wx.qy.login 失败:", errorText(err) || err);
			showToast(OPEN_CHAT_LOGIN_FAILED_TOAST);
			return "login-failed";
		}
		try {
			await qyOpenEnterpriseChat(qy, externalId);
		} catch (err: any) {
			warn(
				"[open-customer-chat] wx.qy.openEnterpriseChat 失败:",
				errorText(err) || err
			);
			showToast(OPEN_CHAT_FAILED_TOAST);
			return "open-failed";
		}
		return "opened";
	} finally {
		inFlight = false;
	}
}

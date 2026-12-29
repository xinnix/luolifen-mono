/**
 * 「去会话」打开企微顾客单聊纯逻辑（便于单测）。
 *
 * 流程：wx.qy.login 取 code → 服务端刷新企微会话（code2Session 建立/刷新 session_key）→
 * wx.qy.openEnterpriseChat({ userIds: "", externalUserIds: <单个 external_userid>,
 * groupName: "", chatId: "" })。
 * 仅企业微信客户端内的小程序可用；普通微信 / H5 / 体验模式给出对应提示，不发起请求、不抛错。
 */

import { toast } from "/@/utils/feedback";
import { expOpenChatToast, isExperienceActive } from "/@/utils/experience-feedback";
import { currentWx, refreshQySession } from "/@/utils/qy-session";

export { currentWx } from "/@/utils/qy-session";

/** 非企微环境（普通微信 / H5）引导提示 */
export const OPEN_CHAT_ENV_UNSUPPORTED_TOAST =
	"请在企微客户端内打开员工端后使用『去会话』";

/** 顾客未关联企微外部联系人提示 */
export const OPEN_CHAT_NO_EXTERNAL_USER_TOAST = "该顾客尚未关联企业微信";

/** 企微登录（wx.qy.login 取 code）失败提示 */
export const OPEN_CHAT_LOGIN_FAILED_TOAST = "企业微信会话获取失败，请稍后重试";

/** 服务端刷新企微会话（code2Session）失败提示 */
export const OPEN_CHAT_SESSION_REFRESH_FAILED_TOAST = "企业微信会话刷新失败，请稍后重试";

/** 打开企微会话失败提示 */
export const OPEN_CHAT_FAILED_TOAST = "打开企微会话失败，请稍后重试";

/** 失败诊断弹窗标题 */
export const OPEN_CHAT_FAIL_MODAL_TITLE = "去会话失败";

/** 失败阶段：企微登录 / 刷新企微会话 / 打开会话 */
export type OpenChatFailStage = "login" | "session-refresh" | "open";

/** 系统信息中采集展示的字段（能取到多少展示多少） */
const SYSTEM_INFO_FIELDS = [
	"environment",
	"brand",
	"model",
	"system",
	"version",
	"SDKVersion",
	"platform",
];

/** openCustomerChat 结果（便于调用方/单测判定分支） */
export type OpenCustomerChatOutcome =
	| "opened"
	| "experience"
	| "env-unsupported"
	| "missing-external-id"
	| "login-failed"
	| "session-refresh-failed"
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
	/** 失败诊断弹窗（默认 uni.showModal；单测可注入） */
	showModal?: (options: any) => void;
	/** 系统信息读取（默认 wx.getSystemInfoSync；单测可注入） */
	systemInfo?: () => any;
	/** 写剪贴板（默认 uni.setClipboardData；单测可注入） */
	setClipboardData?: (options: any) => void;
	/** 服务端刷新企微会话（默认员工端接口；单测可注入） */
	refreshSession?: (code: string) => Promise<any>;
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

/** 默认弹窗实现（uni.showModal） */
function defaultShowModal(options: any) {
	// #ifdef MP-WEIXIN
	if (typeof uni !== "undefined" && typeof uni.showModal === "function") {
		uni.showModal(options);
	}
	// #endif
}

/** 默认剪贴板写入（uni.setClipboardData） */
function defaultSetClipboardData(options: any) {
	// #ifdef MP-WEIXIN
	if (typeof uni !== "undefined" && typeof uni.setClipboardData === "function") {
		uni.setClipboardData(options);
	}
	// #endif
}

/** 失败阶段的可读描述（同时带阶段名与企微 API 名，便于排查） */
export function describeOpenChatFailStage(stage: OpenChatFailStage): string {
	if (stage === "login") return "企微登录 wx.qy.login";
	if (stage === "session-refresh") return "刷新企微会话（服务端 code2Session）";
	return "打开会话 wx.qy.openEnterpriseChat";
}

/** 读取系统信息文本（任何异常都不向外抛） */
function readSystemInfoText(wxObj: any, injected?: () => any): string {
	try {
		let info: any;
		if (injected) {
			info = injected();
		} else if (wxObj && typeof wxObj.getSystemInfoSync === "function") {
			info = wxObj.getSystemInfoSync();
		} else if (typeof wx !== "undefined" && typeof wx.getSystemInfoSync === "function") {
			// #ifdef MP-WEIXIN
			info = wx.getSystemInfoSync();
			// #endif
		}
		if (!info || typeof info !== "object") return "读取失败（无返回）";
		const parts = SYSTEM_INFO_FIELDS.filter(
			(key) => info[key] !== undefined && info[key] !== null && info[key] !== ""
		).map((key) => `${key}=${info[key]}`);
		return parts.length ? parts.join("，") : "读取失败（无可用字段）";
	} catch (err) {
		return `读取失败（${errorText(err) || "未知错误"}）`;
	}
}

/**
 * 拼装失败诊断信息：阶段、原始 errMsg、externalUserId、体验模式状态、
 * wx.qy 能力情况、企微/系统信息。
 */
export function buildOpenChatDiagnostic(params: {
	stage: OpenChatFailStage;
	err: any;
	externalUserId: string;
	wxObj: any;
	experience: boolean;
	systemInfo?: () => any;
}): string {
	const rawError = errorText(params.err) || "（空）";
	const qy = params.wxObj && typeof params.wxObj === "object" ? params.wxObj.qy : null;
	const hasLogin = !!(qy && typeof qy.login === "function");
	const hasOpen = !!(qy && typeof qy.openEnterpriseChat === "function");
	const systemText = readSystemInfoText(params.wxObj, params.systemInfo);
	return [
		`【去会话失败诊断】`,
		`失败阶段：${describeOpenChatFailStage(params.stage)}`,
		`原始错误：${rawError}`,
		`externalUserId：${params.externalUserId || "（空）"}`,
		`体验模式：${params.experience ? "是" : "否"}`,
		`wx.qy 能力：login=${hasLogin ? "有" : "无"}，openEnterpriseChat=${hasOpen ? "有" : "无"}`,
		`系统信息：${systemText}`,
	].join("\n");
}

/** 弹出失败诊断弹窗（确认「复制」把整段诊断写入剪贴板，取消「关闭」） */
function showFailureDiagnostic(params: {
	stage: OpenChatFailStage;
	err: any;
	externalUserId: string;
	wxObj: any;
	experience: boolean;
	deps: OpenCustomerChatDeps;
	showToast: (title: string) => void;
	warn: (...args: any[]) => void;
	fallbackToast: string;
}) {
	const diagnostic = buildOpenChatDiagnostic({
		stage: params.stage,
		err: params.err,
		externalUserId: params.externalUserId,
		wxObj: params.wxObj,
		experience: params.experience,
		systemInfo: params.deps.systemInfo,
	});
	const showModal = params.deps.showModal || defaultShowModal;
	const setClipboard = params.deps.setClipboardData || defaultSetClipboardData;
	try {
		showModal({
			title: OPEN_CHAT_FAIL_MODAL_TITLE,
			content: diagnostic,
			confirmText: "复制",
			cancelText: "关闭",
			success: (res: any) => {
				if (!res || !res.confirm) return;
				try {
					setClipboard({
						data: diagnostic,
						success: () => {
							try {
								params.showToast("已复制");
							} catch {}
						},
						fail: () => {
							// 复制失败静默，不阻塞关闭流程
						},
					});
				} catch (err) {
					params.warn("[open-customer-chat] 写入剪贴板失败:", errorText(err) || err);
				}
			},
			fail: (err: any) => {
				params.warn("[open-customer-chat] 诊断弹窗打开失败:", errorText(err) || err);
				params.showToast(params.fallbackToast);
			},
		});
	} catch (err) {
		params.warn("[open-customer-chat] 诊断弹窗打开异常:", errorText(err) || err);
		params.showToast(params.fallbackToast);
	}
}

/** 防重复点击互斥标记（同一时刻只允许一次 登录→打开会话 流程） */
let inFlight = false;

/**
 * 打开与指定顾客的企微单聊窗口。
 *
 * 分支顺序：体验模式 → 非企微环境 → externalUserId 为空 →
 * 企微内 login → 服务端刷新会话 → openEnterpriseChat。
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
	const experience = experienceActive();
	if (experience) {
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
		// 必须 wx.qy.login 取 code 并送服务端 code2Session 刷新 session_key，
		// openEnterpriseChat 才可用（否则报 no session or expired）
		try {
			await refreshQySession({
				wx: wxObj,
				refreshSession: deps.refreshSession,
				warn,
			});
		} catch (err: any) {
			const isLogin = err?.stage === "qy-login";
			const stage: OpenChatFailStage = isLogin ? "login" : "session-refresh";
			warn(
				isLogin
					? "[open-customer-chat] wx.qy.login 失败:"
					: "[open-customer-chat] 刷新企微会话失败:",
				errorText(err) || err
			);
			showFailureDiagnostic({
				stage,
				err,
				externalUserId: externalId,
				wxObj,
				experience,
				deps,
				showToast,
				warn,
				fallbackToast: isLogin
					? OPEN_CHAT_LOGIN_FAILED_TOAST
					: OPEN_CHAT_SESSION_REFRESH_FAILED_TOAST,
			});
			return isLogin ? "login-failed" : "session-refresh-failed";
		}
		try {
			await qyOpenEnterpriseChat(qy, externalId);
		} catch (err: any) {
			warn(
				"[open-customer-chat] wx.qy.openEnterpriseChat 失败:",
				errorText(err) || err
			);
			showFailureDiagnostic({
				stage: "open",
				err,
				externalUserId: externalId,
				wxObj,
				experience,
				deps,
				showToast,
				warn,
				fallbackToast: OPEN_CHAT_FAILED_TOAST,
			});
			return "open-failed";
		}
		return "opened";
	} finally {
		inFlight = false;
	}
}

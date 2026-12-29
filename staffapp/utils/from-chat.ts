/**
 * 「企微聊天工具栏 → 当前聊天顾客」入口页纯逻辑（便于单测）。
 *
 * 流程：wx.qy.login 取 code → 服务端刷新企微会话（code2Session 建立/刷新 session_key）
 * → wx.qy.getCurExternalContact 取 external_userid
 * → meiliclub GET /api/staff/customers/by-external/:externalUserId 解析小程序顾客 id
 * → redirectTo 现有顾客详情页。
 */

import { currentWx, refreshQySession } from "/@/utils/qy-session";

/** 服务端 by-external 找不到顾客（404）时统一错误码（mall.ts 抛出，页面按码识别） */
export const CUSTOMER_NOT_FOUND_CODE = "CUSTOMER_NOT_FOUND";

/** 缺少 external_userid 的错误码（防御性校验） */
export const EXTERNAL_USER_ID_MISSING_CODE = "EXTERNAL_USER_ID_MISSING";

/** 顾客详情页路径（参数 ?id=<小程序顾客 id>） */
export const CUSTOMER_DETAIL_PATH = "/pages/customer/detail";

/** 顾客列表页路径（无聊天上下文 / 未匹配顾客时的兜底出口） */
export const CUSTOMER_LIST_PATH = "/pages/customer/list";

/** 入口页展示阶段 */
export type FromChatPhase =
	| "loading"
	| "need-login"
	| "env-unsupported"
	| "context-error"
	| "not-found"
	| "error";

/** 页面主/次按钮动作 */
export type FromChatAction = "none" | "retry" | "go-list" | "login";

export interface FromChatView {
	title: string;
	text: string;
	primaryLabel: string;
	primaryAction: FromChatAction;
	secondaryLabel: string;
	secondaryAction: FromChatAction;
}

/** 错误归类：聊天上下文缺失 / 顾客未匹配 / 其它可重试错误 */
export type FromChatErrorKind = "context" | "not-found" | "other";

/**
 * 当前运行环境是否具备企微聊天工具栏能力：
 * 微信小程序全局 wx 存在、wx.qy 存在，且同时提供 login 与 getCurExternalContact。
 */
export function hasQyChatToolbarApi(wxObj: any): boolean {
	const qy = wxObj && typeof wxObj === "object" ? wxObj.qy : null;
	return (
		!!qy &&
		typeof qy.login === "function" &&
		typeof qy.getCurExternalContact === "function"
	);
}

/**
 * 归一 by-external 解析响应：兼容 body.userId 与 body.data?.userId
 * （经 TransformInterceptor 包壳剥开后两种形状都要认），空串视为无效。
 */
export function extractCustomerUserId(raw: any): string {
	if (typeof raw === "string") return raw.trim();
	if (!raw || typeof raw !== "object") return "";
	const data = raw.data && typeof raw.data === "object" ? raw.data : null;
	const nested = data && data.data && typeof data.data === "object" ? data.data : null;
	const candidates = [raw.userId, data ? data.userId : "", nested ? nested.userId : ""];
	for (const c of candidates) {
		if (typeof c === "string" && c.trim()) return c.trim();
		if (typeof c === "number" && Number.isFinite(c)) return String(c);
	}
	return "";
}

function errorText(err: any): string {
	if (!err) return "";
	if (typeof err === "string") return err;
	return String(err.errMsg || err.message || err.msg || "");
}

export interface ResolveChatContactDeps {
	/** 微信小程序全局 wx（默认取 MP-WEIXIN 全局对象；单测可注入） */
	wx?: any;
	/** 服务端刷新企微会话（默认员工端接口；单测可注入） */
	refreshSession?: (code: string) => Promise<any>;
	/** 失败日志（默认 console.warn；单测可注入） */
	warn?: (...args: any[]) => void;
}

/**
 * 取当前聊天外部联系人 external_userid：
 * 先 wx.qy.login 取 code 并送服务端刷新企微会话（否则 getCurExternalContact
 * 会报 no session or expired），成功后再调 wx.qy.getCurExternalContact。
 * 失败 reject：刷新会话失败为 QySessionError（stage=qy-login/session-refresh），
 * 聊天上下文缺失为 { stage: "context", errMsg }。
 */
export async function resolveChatExternalUserId(
	deps: ResolveChatContactDeps = {}
): Promise<string> {
	const wxObj = deps.wx !== undefined ? deps.wx : currentWx();
	const qy = wxObj && typeof wxObj === "object" ? wxObj.qy : null;
	if (!qy || typeof qy.getCurExternalContact !== "function") {
		throw { stage: "env", message: "当前环境不支持获取聊天客户" };
	}
	await refreshQySession({
		wx: wxObj,
		refreshSession: deps.refreshSession,
		warn: deps.warn,
	});
	return new Promise((resolve, reject) => {
		try {
			qy.getCurExternalContact({
				success: (res: any) => {
					const userId = res && res.userId ? String(res.userId).trim() : "";
					if (userId) {
						resolve(userId);
					} else {
						reject({
							stage: "context",
							errMsg: "未获取到当前聊天客户，请从客户聊天工具栏打开",
						});
					}
				},
				fail: (err: any) =>
					reject({
						stage: "context",
						errMsg: err?.errMsg || "without context of external contact",
					}),
			});
		} catch (err: any) {
			reject({
				stage: "context",
				errMsg: err?.message || "未获取到当前聊天客户，请从客户聊天工具栏打开",
			});
		}
	});
}

/** 是否「不在企微客户聊天上下文」（getCurExternalContact 不可用 / without context of external contact） */
export function isExternalContactContextError(err: any): boolean {
	if (!err || typeof err !== "object") return false;
	if (err.stage === "context") return true;
	const msg = errorText(err).toLowerCase();
	return (
		msg.includes("without context of external contact") ||
		msg.includes("context of external contact") ||
		msg.includes("getcurexternalcontact:fail")
	);
}

/** 是否顾客未匹配（by-external 404 / CUSTOMER_NOT_FOUND） */
export function isCustomerNotFoundError(err: any): boolean {
	if (!err || typeof err !== "object") return false;
	if (err.statusCode === 404 || err.status === 404) return true;
	const code = String(err.code || err.errorCode || "").toUpperCase();
	return code === CUSTOMER_NOT_FOUND_CODE;
}

/** 错误分支判定：页面据此切换到上下文缺失 / 未匹配 / 其它错误态 */
export function classifyFromChatError(err: any): FromChatErrorKind {
	if (isExternalContactContextError(err)) return "context";
	if (isCustomerNotFoundError(err)) return "not-found";
	return "other";
}

/** 构造顾客详情页跳转地址（编码 id，避免特殊字符破坏 query） */
export function detailUrlForCustomer(userId: string): string {
	return `${CUSTOMER_DETAIL_PATH}?id=${encodeURIComponent(String(userId || ""))}`;
}

const VIEWS: Record<FromChatPhase, FromChatView> = {
	loading: {
		title: "顾客助手",
		text: "正在打开当前聊天顾客…",
		primaryLabel: "",
		primaryAction: "none",
		secondaryLabel: "",
		secondaryAction: "none",
	},
	"need-login": {
		title: "请先登录",
		text: "登录员工账号后，即可从聊天工具栏直接打开当前顾客资料。",
		primaryLabel: "去登录",
		primaryAction: "login",
		secondaryLabel: "",
		secondaryAction: "none",
	},
	"env-unsupported": {
		title: "请在企微客户聊天中从工具栏打开",
		text: "当前不在企业微信客户聊天环境，无法识别当前聊天客户。可先前往顾客列表查看顾客资料。",
		primaryLabel: "去顾客列表",
		primaryAction: "go-list",
		secondaryLabel: "",
		secondaryAction: "none",
	},
	"context-error": {
		title: "未获取到当前聊天客户，请从客户聊天工具栏打开",
		text: "请在企业微信与客户的聊天窗口中，从输入框工具栏打开本页面。",
		primaryLabel: "去顾客列表",
		primaryAction: "go-list",
		secondaryLabel: "",
		secondaryAction: "none",
	},
	"not-found": {
		title: "未找到对应顾客",
		text: "该客户可能尚未绑定小程序账号，或不在您的顾客范围内。",
		primaryLabel: "去顾客列表",
		primaryAction: "go-list",
		secondaryLabel: "",
		secondaryAction: "none",
	},
	error: {
		title: "打开顾客资料失败",
		text: "请稍后重试。",
		primaryLabel: "重试",
		primaryAction: "retry",
		secondaryLabel: "去顾客列表",
		secondaryAction: "go-list",
	},
};

/** 按阶段生成页面文案与按钮；error 阶段把具体错误信息透传到正文 */
export function fromChatView(phase: FromChatPhase, errorMessage = ""): FromChatView {
	const base = VIEWS[phase] || VIEWS.error;
	if (phase === "error") {
		const detail = String(errorMessage || "").trim();
		return { ...base, text: detail || base.text };
	}
	return { ...base };
}

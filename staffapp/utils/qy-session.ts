/**
 * 企微小程序会话刷新纯逻辑（便于单测）。
 *
 * 官方文档：在企业微信中的小程序，调用 wx.qy.login 获取 code 之后，
 * 需要再调用服务端 code2Session 接口，才真正完成登录流程（建立/刷新 session_key）。
 * 仅调 wx.qy.login 不送服务端，后续 wx.qy.openEnterpriseChat /
 * wx.qy.getCurExternalContact 会报 `fail no session or expired`。
 *
 * 流程：wx.qy.login 取 code → 调员工端接口 POST /app/staff/qywx/session
 * （服务端 StaffQywxService.code2Session → GroupWecomService.jscode2session）。
 */

export type { StaffQywxSessionResponse } from "/@/cool/service/staff-qywx";

/** 企微登录（wx.qy.login）失败兜底文案 */
export const QY_SESSION_LOGIN_FAILED_MESSAGE = "企业微信会话获取失败，请稍后重试";

/** 服务端刷新企微会话失败兜底文案 */
export const QY_SESSION_REFRESH_FAILED_MESSAGE = "刷新企业微信会话失败，请稍后重试";

/** wx.qy.login 成功但未返回 code */
export const QY_SESSION_CODE_MISSING_MESSAGE = "企业微信登录未返回凭证，请稍后重试";

/** 刷新会话失败阶段：环境不支持 / 企微登录取 code / 服务端刷新会话 */
export type QySessionFailStage = "env" | "qy-login" | "session-refresh";

/** 可读错误文本（兼容 { errMsg } / { message } / { msg } / Error / 字符串） */
export function qySessionErrorText(err: any): string {
	if (!err) return "";
	if (typeof err === "string") return err;
	return String(err.errMsg || err.message || err.msg || "");
}

/** 刷新企微会话失败错误（带阶段与可读 errMsg，供调用方分支/诊断） */
export class QySessionError extends Error {
	/** 失败阶段 */
	stage: QySessionFailStage;
	/** 原始 errMsg（诊断与页面提示用） */
	errMsg: string;

	constructor(stage: QySessionFailStage, errMsg: string) {
		super(errMsg);
		this.name = "QySessionError";
		this.stage = stage;
		this.errMsg = errMsg;
	}
}

export interface RefreshQySessionDeps {
	/** 微信小程序全局 wx（默认取 MP-WEIXIN 全局对象；单测可注入） */
	wx?: any;
	/** 调服务端刷新会话（默认 staffQywxRefreshSession；单测可注入） */
	refreshSession?: (code: string) => Promise<any>;
	/** 失败日志（默认 console.warn；单测可注入） */
	warn?: (...args: any[]) => void;
}

export interface RefreshQySessionResult {
	/** wx.qy.login 返回的 code */
	code: string;
	/** 服务端返回的企微成员 userid（可选） */
	userid?: string;
	/** 服务端原始响应（便于调试） */
	raw?: any;
}

/** 微信小程序全局 wx（非 MP-WEIXIN 构建恒为 null） */
export function currentWx(): any {
	// #ifdef MP-WEIXIN
	// @ts-ignore
	if (typeof wx !== "undefined") return wx;
	// #endif
	return null;
}

/** 调 wx.qy.login 取一次性 code（login 成功但无 code 视为失败） */
export function qyLoginCode(qy: any): Promise<string> {
	return new Promise((resolve, reject) => {
		if (!qy || typeof qy.login !== "function") {
			reject(new QySessionError("env", "当前环境不支持企业微信会话"));
			return;
		}
		try {
			qy.login({
				success: (res: any) => {
					const code = res && typeof res.code === "string" ? res.code.trim() : "";
					if (code) {
						resolve(code);
					} else {
						reject(new QySessionError("qy-login", QY_SESSION_CODE_MISSING_MESSAGE));
					}
				},
				fail: (err: any) =>
					reject(
						new QySessionError(
							"qy-login",
							qySessionErrorText(err) || QY_SESSION_LOGIN_FAILED_MESSAGE
						)
					),
			});
		} catch (err: any) {
			reject(
				new QySessionError(
					"qy-login",
					qySessionErrorText(err) || QY_SESSION_LOGIN_FAILED_MESSAGE
				)
			);
		}
	});
}

/** 默认服务端刷新实现：动态加载请求封装，避免单测/纯逻辑导入时拉起 uni 运行时 */
async function defaultRefreshSession(code: string): Promise<any> {
	const mod = await import("/@/cool/service/staff-qywx");
	return mod.staffQywxRefreshSession(code);
}

/**
 * 刷新企微小程序会话：wx.qy.login 取 code → 调服务端 code2Session 建立/刷新 session_key。
 * 任一步失败抛 QySessionError（stage 区分 qy-login / session-refresh / env）。
 */
export async function refreshQySession(
	deps: RefreshQySessionDeps = {}
): Promise<RefreshQySessionResult> {
	const wxObj = deps.wx !== undefined ? deps.wx : currentWx();
	const qy = wxObj && typeof wxObj === "object" ? wxObj.qy : null;
	const code = await qyLoginCode(qy);

	const refresh = deps.refreshSession || defaultRefreshSession;
	try {
		const res = await refresh(code);
		if (res && res.ok === false) {
			throw new Error(QY_SESSION_REFRESH_FAILED_MESSAGE);
		}
		return {
			code,
			userid: res && typeof res.userid === "string" ? res.userid : undefined,
			raw: res,
		};
	} catch (err: any) {
		if (err instanceof QySessionError) throw err;
		const message = qySessionErrorText(err) || QY_SESSION_REFRESH_FAILED_MESSAGE;
		try {
			(deps.warn || ((...args: any[]) => console.warn(...args)))(
				"[qy-session] 服务端刷新企微会话失败:",
				message
			);
		} catch {}
		throw new QySessionError("session-refresh", message);
	}
}

import { service } from "./index";

/**
 * 美丽俱乐部会话助手(拆分方案 §6:人的事走 meiliclub)
 *
 * 链路:员工 token → 本仓签票(/app/staff/ticket/issue,120 秒短时票)
 *      → POST {mallBaseUrl}/api/staff/auth/exchange 换商城会话 → mallToken。
 *
 * - ensureSession():有未过期 mallToken 直接用;并发调用合并为一次(共享 promise)
 * - mallRequest():带 Bearer 会话请求;401/会话失效自动重签重试一次
 * - meiliclub 侧接口未就绪时静默降级:换会话失败不弹错、不影响现有功能
 * - 登出/切换账号时调 clearMallSession() 清状态
 */

// 本地会话存储 key(会话 token 非长期敏感,换设备重新签票即可)
const MALL_SESSION_KEY = "mall_session";
// 提前 30 秒视为过期,避免边界上带着将死 token 打接口
const EXPIRE_MARGIN_MS = 30 * 1000;

interface MallSession {
	/** 美丽俱乐部基底地址 */
	mallBaseUrl: string;
	/** 商城会话 token */
	mallToken: string;
	/** 过期时间(毫秒时间戳) */
	expireAt: number;
}

interface StaffTicket {
	ticket: string;
	mallBaseUrl: string;
	brand: { id: number; name: string };
	expiresIn: number;
}

// 并发合并:进行中的换会话 promise
let pendingExchange: Promise<MallSession> | null = null;

/** 读取本地会话(未过期才返回) */
function getSession(): MallSession | null {
	try {
		const s = uni.getStorageSync(MALL_SESSION_KEY);
		if (s && s.mallToken && s.expireAt > Date.now() + EXPIRE_MARGIN_MS) {
			return s as MallSession;
		}
	} catch (e) {
		// storage 不可用时按无会话处理
	}
	return null;
}

/** 写本地会话 */
function setSession(s: MallSession) {
	uni.setStorageSync(MALL_SESSION_KEY, s);
}

/**
 * 清商城会话(登出/切换账号时调用)
 */
export function clearMallSession() {
	try {
		uni.removeStorageSync(MALL_SESSION_KEY);
	} catch (e) {
		// ignore
	}
	pendingExchange = null;
}

/**
 * 静默降级标记:换会话阶段失败(签票或商城未就绪),调用方不应打断用户流程
 */
class MallSilentError extends Error {
	silent = true;
}

/** uni.request 封装为 Promise */
function rawRequest(
	url: string,
	method: "GET" | "POST",
	data?: any,
	headers?: Record<string, string>
): Promise<{ statusCode: number; data: any }> {
	return new Promise((resolve, reject) => {
		uni.request({
			url,
			method,
			data,
			header: { "Content-Type": "application/json", ...(headers || {}) },
			timeout: 15000,
			success: (res) => resolve(res as any),
			fail: (err) => reject(new Error(err.errMsg || "网络异常")),
		});
	});
}

/**
 * 签员工票(员工 token 鉴权,本仓接口)
 */
async function issueTicket(): Promise<StaffTicket> {
	// 新端点尚未进 EPS 元数据,直接走通用 request(带员工 token)
	return (await (service as any).request({
		url: "/app/staff/ticket/issue",
		method: "POST",
		data: {},
	})) as StaffTicket;
}

/**
 * 票换商城会话;商城侧未就绪(404/5xx/网络不通)抛静默错误
 */
async function exchangeSession(ticket: string, mallBaseUrl: string): Promise<MallSession> {
	const res = await rawRequest(
		`${mallBaseUrl.replace(/\/+$/, "")}/api/staff/auth/exchange`,
		"POST",
		{ ticket }
	);
	if (res.statusCode < 200 || res.statusCode >= 300) {
		// meiliclub M1 未开工时 404 是常态:静默降级,不影响现有功能
		throw new MallSilentError(`商城换会话未就绪(HTTP ${res.statusCode})`);
	}
	// 约定响应 { token, expireAt(毫秒) };缺 expireAt 按 2 小时保守处理
	const body = res.data || {};
	if (!body.token) {
		throw new MallSilentError("商城换会话响应缺少 token");
	}
	return {
		mallBaseUrl,
		mallToken: body.token,
		expireAt: body.expireAt || Date.now() + 2 * 60 * 60 * 1000,
	};
}

/**
 * 确保商城会话可用并返回;并发调用合并为一次
 */
export async function ensureMallSession(): Promise<MallSession> {
	const hit = getSession();
	if (hit) {
		return hit;
	}
	if (pendingExchange) {
		return pendingExchange;
	}
	pendingExchange = (async () => {
		// 1. 签票
		let ticketResult: StaffTicket;
		try {
			ticketResult = await issueTicket();
		} catch (e: any) {
			throw new MallSilentError(e?.message || "签发员工票失败");
		}
		// 2. 票换会话
		const session = await exchangeSession(
			ticketResult.ticket,
			ticketResult.mallBaseUrl
		);
		setSession(session);
		return session;
	})().finally(() => {
		pendingExchange = null;
	});
	return pendingExchange;
}

/**
 * 商城会话请求封装:带 Bearer token;401/会话失效自动重签重试一次,
 * 仍失败抛错给上层(提示「服务暂不可用」)
 */
export async function mallRequest<T = any>(
	path: string,
	data?: any,
	_retry = true
): Promise<T> {
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		// 静默降级失败对外统一口径
		throw new Error("服务暂不可用,请稍后再试");
	}
	const res = await rawRequest(
		`${session.mallBaseUrl.replace(/\/+$/, "")}${path}`,
		data ? "POST" : "GET",
		data,
		{ Authorization: `Bearer ${session.mallToken}` }
	);
	if (res.statusCode === 401 || res.statusCode === 403) {
		// 会话失效:清状态后重签重试一次
		if (_retry) {
			clearMallSession();
			return mallRequest<T>(path, data, false);
		}
		throw new Error("服务暂不可用,请稍后再试");
	}
	if (res.statusCode < 200 || res.statusCode >= 300) {
		const msg = (res.data && res.data.message) || "";
		throw new Error(msg || `请求失败(HTTP ${res.statusCode})`);
	}
	return res.data as T;
}

/**
 * 登录成功后异步触发会话建立;失败静默(不影响登录)
 */
export function warmUpMallSession() {
	ensureMallSession().catch(() => {
		// 静默:签票/换会话失败不弹错,商城功能被调用时再走 mallRequest 的报错路径
	});
}

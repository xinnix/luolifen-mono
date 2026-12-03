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
	/** 换会话返回的员工身份(scope: HQ/DEALER/STORE/SELF),供页面角色化展示 */
	staff?: { name: string; scope: string; dealerName?: string; brandName?: string };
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
	headers?: Record<string, string>,
	timeout = 15000
): Promise<{ statusCode: number; data: any }> {
	return new Promise((resolve, reject) => {
		uni.request({
			url,
			method,
			data,
			header: { "Content-Type": "application/json", ...(headers || {}) },
			timeout,
			success: (res) => resolve(res as any),
			fail: (err) => reject(new Error(err.errMsg || "网络异常")),
		});
	});
}

/**
 * 签员工票(员工 token 鉴权,本仓接口)
 */
async function issueTicket(): Promise<StaffTicket> {
	// 走 EPS 标准 service 调用(接口已入元数据)。勿手写带前导斜杠的 url:
	// base.ts 无条件 `baseUrl + "/" + url`,手写 /app/... 会拼成 //app/... 双斜杠 404
	return (await service.staff.ticket.issue({})) as StaffTicket;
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
	// 约定响应 { token, expireAt(毫秒), staff:{name,scope,dealerName,brandName} };缺 expireAt 按 2 小时保守处理
	const body = res.data || {};
	if (!body.token) {
		throw new MallSilentError("商城换会话响应缺少 token");
	}
	return {
		mallBaseUrl,
		mallToken: body.token,
		expireAt: body.expireAt || Date.now() + 2 * 60 * 60 * 1000,
		staff: body.staff,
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

// ============================================
// AI 对话(小芬):SSE 流式 + 同步兜底
// 服务端契约见美丽俱乐部 @meiliclub/shared StaffChatEventSchema,
// 这里用松散类型承接(字段:type/stage text/delta text/tool_start name,label/
// tool_end name,ok,ms/done attachments,actions,usage/error message)。
// ============================================

/** 对话事件(staffapp 侧松散形状,与 shared StaffChatEvent 字段对齐) */
export interface MallChatEvent {
	type: "stage" | "delta" | "tool_start" | "tool_end" | "done" | "error";
	text?: string;
	name?: string;
	label?: string;
	ok?: boolean;
	ms?: number;
	/** 数据卡三型:metrics(大数字)/list(名单)/detail(键值) */
	attachments?: MallChatCard[];
	/** 跳转动作(语义键,白名单在页面侧映射 URL) */
	actions?: Array<{ key: string; label: string }>;
	message?: string;
	usage?: { inputTokens: number | null; outputTokens: number | null } | null;
}

export interface MallChatCard {
	type: "metrics" | "list" | "detail";
	title?: string;
	items?: Array<{ value: string; label: string; delta?: string }>;
	rows?: Array<[string, string]>;
}

/** 当前平台/基础库不支持流式(页面据此降级一问一答) */
export class MallStreamUnsupportedError extends Error {
	unsupported = true;
	constructor() {
		super("当前环境不支持流式输出");
	}
}

/** 同步兜底超时:对话含多轮工具查询,放宽到 70 秒 */
const CHAT_SYNC_TIMEOUT_MS = 70000;

/** 进行中的流式任务(页面返回/重发时中断) */
let activeStreamAbort: (() => void) | null = null;

/** 中断进行中的流式请求(幂等) */
export function mallAbort() {
	try {
		activeStreamAbort?.();
	} catch (e) {
		// ignore
	}
	activeStreamAbort = null;
}

/** SSE 帧解析:字符串缓冲按空行切帧、剥 "data:" 前缀、JSON.parse */
function createSseParser(onEvent: (e: MallChatEvent) => void) {
	let buf = "";
	return {
		feed(text: string) {
			buf += text;
			let idx: number;
			while ((idx = buf.indexOf("\n\n")) >= 0) {
				const frame = buf.slice(0, idx);
				buf = buf.slice(idx + 2);
				for (const line of frame.split("\n")) {
					if (!line.startsWith("data:")) continue;
					const payload = line.slice(5).trim();
					if (!payload) continue;
					try {
						onEvent(JSON.parse(payload) as MallChatEvent);
					} catch (e) {
						// 单帧解析失败不中断整条流
					}
				}
			}
		},
	};
}

/**
 * 增量 UTF-8 解码:onChunkReceived 给的是 ArrayBuffer,中文多字节字符可能
 * 被切在两帧之间——直接 fromCharCode 会乱码,必须流式解码。
 * TextDecoder 可用(stream 模式自带跨块状态)则用之,否则手写状态机兜底(iOS JSC)。
 */
function createChunkDecoder() {
	try {
		const decoder = new TextDecoder("utf-8");
		return { decode: (chunk: ArrayBuffer) => decoder.decode(new Uint8Array(chunk), { stream: true }) };
	} catch (e) {
		// 手写 UTF-8 状态机:不完整序列留 carry,非法字节给 U+FFFD
		let carry: number[] = [];
		return {
			decode(chunk: ArrayBuffer): string {
				const bytes = Array.from(new Uint8Array(chunk));
				const all = carry.concat(bytes);
				carry = [];
				let out = "";
				let i = 0;
				while (i < all.length) {
					const b = all[i];
					let need = 0;
					let cp = 0;
					if (b < 0x80) {
						need = 0;
						cp = b;
					} else if ((b & 0xe0) === 0xc0) {
						need = 1;
						cp = b & 0x1f;
					} else if ((b & 0xf0) === 0xe0) {
						need = 2;
						cp = b & 0x0f;
					} else if ((b & 0xf8) === 0xf0) {
						need = 3;
						cp = b & 0x07;
					} else {
						out += "�";
						i += 1;
						continue;
					}
					if (i + need >= all.length) {
						// 尾部不完整:留待下一块拼接
						carry = all.slice(i);
						break;
					}
					let ok = true;
					for (let j = 1; j <= need; j++) {
						const cb = all[i + j];
						if ((cb & 0xc0) !== 0x80) {
							ok = false;
							break;
						}
						cp = (cp << 6) | (cb & 0x3f);
					}
					if (!ok) {
						out += "�";
						i += 1;
						continue;
					}
					if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
						out += "�";
					} else {
						out += String.fromCodePoint(cp);
					}
					i += need + 1;
				}
				return out;
			},
		};
	}
}

/** 平台 wx.request(仅 MP-WEIXIN 存在;enableChunked 需基础库 ≥2.20.1) */
interface MpRequestTask {
	onHeadersReceived?(cb: (res: { statusCode?: number }) => void): void;
	onChunkReceived?(cb: (res: { buffer: ArrayBuffer }) => void): void;
	abort(): void;
}
interface MpWxApi {
	request(opts: {
		url: string;
		method: "POST";
		data?: any;
		header?: Record<string, string>;
		enableChunked?: boolean;
		timeout?: number;
		success?: (res: any) => void;
		fail?: (err: { errMsg: string }) => void;
	}): MpRequestTask;
}

/**
 * AI 对话流式(SSE,POST /api/staff/chat/stream)。
 * - MP-WEIXIN:wx.request enableChunked + onChunkReceived(基础库 ≥2.20.1,不支持抛 MallStreamUnsupportedError)
 * - H5:fetch + ReadableStream
 * - 401/403:清会话重签重试一次(与 mallRequest 同语义)
 * - 结束前收到 error 事件照常下发;传输失败 reject(页面降级同步)
 */
export async function mallChatStream(
	path: string,
	data: any,
	onEvent: (e: MallChatEvent) => void,
	_retry = true
): Promise<void> {
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		throw new Error("服务暂不可用,请稍后再试");
	}
	const url = `${session.mallBaseUrl.replace(/\/+$/, "")}${path}`;
	const headers = {
		"Content-Type": "application/json",
		Authorization: `Bearer ${session.mallToken}`,
	};

	// #ifdef MP-WEIXIN
	const wxApi = (typeof wx !== "undefined" ? wx : undefined) as MpWxApi | undefined;
	if (!wxApi?.request) {
		throw new MallStreamUnsupportedError();
	}
	return new Promise<void>((resolve, reject) => {
		let settled = false;
		const decoder = createChunkDecoder();
		const parser = createSseParser(onEvent);
		let task: MpRequestTask;
		try {
			task = wxApi.request({
				url,
				method: "POST",
				data,
				header: headers,
				enableChunked: true,
				timeout: CHAT_SYNC_TIMEOUT_MS,
				fail: (err) => {
					if (settled) return;
					settled = true;
					activeStreamAbort = null;
					reject(new Error(err.errMsg || "连接中断"));
				},
				success: () => {
					if (settled) return;
					settled = true;
					activeStreamAbort = null;
					resolve();
				},
			});
		} catch (e: any) {
			settled = true;
			activeStreamAbort = null;
			reject(new MallStreamUnsupportedError());
			return;
		}
		activeStreamAbort = () => task.abort();
		// 基础库过低没有 onChunkReceived:流式不可用,页面降级同步
		if (typeof task.onChunkReceived !== "function") {
			try {
				task.abort();
			} catch (e) {
				// ignore
			}
			settled = true;
			activeStreamAbort = null;
			reject(new MallStreamUnsupportedError());
			return;
		}
		task.onHeadersReceived?.((res) => {
			const code = Number(res?.statusCode ?? 0);
			if (code === 401 || code === 403) {
				try {
					task.abort();
				} catch (e) {
					// ignore
				}
				if (settled) return;
				settled = true;
				activeStreamAbort = null;
				if (_retry) {
					clearMallSession();
					mallChatStream(path, data, onEvent, false).then(resolve, reject);
				} else {
					reject(new Error("服务暂不可用,请稍后再试"));
				}
				return;
			}
			if (code >= 400) {
				if (settled) return;
				settled = true;
				activeStreamAbort = null;
				reject(new Error(`请求失败(HTTP ${code})`));
			}
		});
		task.onChunkReceived((res) => {
			parser.feed(decoder.decode(res.buffer));
		});
	});
	// #endif

	// #ifdef H5
	const controller = new AbortController();
	activeStreamAbort = () => controller.abort();
	try {
		const resp = await fetch(url, {
			method: "POST",
			headers,
			body: JSON.stringify(data ?? {}),
			signal: controller.signal,
		});
		if (resp.status === 401 || resp.status === 403) {
			activeStreamAbort = null;
			if (_retry) {
				clearMallSession();
				return await mallChatStream(path, data, onEvent, false);
			}
			throw new Error("服务暂不可用,请稍后再试");
		}
		if (!resp.ok || !resp.body) {
			throw new Error(`请求失败(HTTP ${resp.status})`);
		}
		const reader = resp.body.getReader();
		const decoder = createChunkDecoder();
		const parser = createSseParser(onEvent);
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			parser.feed(decoder.decode(value as unknown as ArrayBuffer));
		}
	} finally {
		activeStreamAbort = null;
	}
	// #endif

	// #ifndef MP-WEIXIN || H5
	throw new MallStreamUnsupportedError();
	// #endif
}

/**
 * 同步兜底响应拆包:meiliclub 全局 TransformInterceptor 把普通返回包成
 * {success, data, ...};exchange 用 @Res() 直写不受影响,只有这里需要剥 data。
 * (裸形状响应如旧版网关直出,原样放行)
 */
function unwrapMallBody<T>(body: any): T {
	if (body && typeof body === "object" && body.success === true && "data" in body) {
		return body.data as T;
	}
	return body as T;
}

/**
 * AI 对话同步兜底(POST /api/staff/chat):低版本微信/不支持 chunked 时一问一答。
 * 复用 mallRequest 会话与重试语义,仅超时放宽到 70 秒。
 */
export async function mallChatSync<
	T = { reply: string; attachments?: MallChatCard[]; actions?: Array<{ key: string; label: string }> }
>(path: string, data: any): Promise<T> {
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		throw new Error("服务暂不可用,请稍后再试");
	}
	const res = await rawRequest(
		`${session.mallBaseUrl.replace(/\/+$/, "")}${path}`,
		"POST",
		data,
		{ Authorization: `Bearer ${session.mallToken}` },
		CHAT_SYNC_TIMEOUT_MS
	);
	if (res.statusCode === 401 || res.statusCode === 403) {
		clearMallSession();
		// 重签一次(次数上限在 mallRequest 语义内:这里手动补一次)
		const s2 = await ensureMallSession();
		const res2 = await rawRequest(
			`${s2.mallBaseUrl.replace(/\/+$/, "")}${path}`,
			"POST",
			data,
			{ Authorization: `Bearer ${s2.mallToken}` },
			CHAT_SYNC_TIMEOUT_MS
		);
		if (res2.statusCode < 200 || res2.statusCode >= 300) {
			const msg = (res2.data && res2.data.message) || "";
			throw new Error(msg || `请求失败(HTTP ${res2.statusCode})`);
		}
		return unwrapMallBody<T>(res2.data);
	}
	if (res.statusCode < 200 || res.statusCode >= 300) {
		const msg = (res.data && res.data.message) || "";
		throw new Error(msg || `请求失败(HTTP ${res.statusCode})`);
	}
	return unwrapMallBody<T>(res.data);
}

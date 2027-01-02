import { service } from "./index";
import {
	experienceMallRequest,
	experienceChatSync,
	experienceChatStream,
	experienceAsrUpload,
} from "./experience";
import { isExperienceActive, getExperienceMallSession } from "/@/mock/experience/state";
import { formatDue, type DueKind } from "/@/utils/datetime";
import {
	normalizeSettlementBatch,
	normalizeSettlementBatchDetail,
	normalizeSettlementBatchList,
	normalizeSettlementLedgerList,
	type SettlementBatchDetail,
	type SettlementBatchListResult,
	type SettlementBatchView,
	type SettlementLedgerListResult,
} from "/@/utils/settlement";
import {
	CUSTOMER_NOT_FOUND_CODE,
	EXTERNAL_USER_ID_MISSING_CODE,
	extractCustomerUserId,
} from "/@/utils/from-chat";
import { collectCustomerNames, sanitizeDisplayText } from "/@/utils/display-text";
import {
	buildTaskScriptBody,
	inferTaskCategory,
	maskPhone,
	normalizeAllowedActions,
	normalizeResultOptions,
	normalizeTaskRows,
	normalizeTaskScriptResult,
	payloadFallbackRows,
	resolveTaskDetailScript,
	type TaskAllowedActions,
	type TaskCategory,
	type TaskResultOption,
	type TaskRow,
} from "/@/utils/task-detail";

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
	/**
	 * 换会话返回的员工身份,供页面角色化展示:
	 * scope: HQ/DEALER/STORE/SELF;identities: ['guide'|'expert'](P1 新增,
	 * meiliclub 回滚到老版本时缺省,消费方按形态未知处理)
	 */
	staff?: {
		name: string;
		scope: string;
		dealerName?: string;
		brandName?: string;
		identities?: string[];
	};
}

interface StaffTicket {
	ticket: string;
	mallBaseUrl: string;
	brand: { id: number; name: string };
	expiresIn: number;
	/** 切换身份时后端附带的目标身份员工会话凭据（普通签发不返回） */
	staffSession?: {
		token: string;
		expire: number;
		refreshToken: string;
		refreshExpire: number;
	};
}

// 并发合并:进行中的换会话 promise
let pendingExchange: Promise<MallSession> | null = null;

/** 读取本地会话(未过期才返回) */
function getSession(): MallSession | null {
	// 体验模式：返回内存假会话，不读 mall_session
	if (isExperienceActive()) {
		return getExperienceMallSession() as MallSession | null;
	}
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

/** 写入已换取好的商城会话（切换身份流程复用；同时作废在途换会话） */
export function applyMallSession(s: MallSession) {
	setSession(s);
	pendingExchange = null;
}

/**
 * 读取商城会话里的员工身份(scope/dealerName/identities 等,只读,不续签不弹错)。
 * - 首次进件等场景:商城商户行未创建(首次保存草稿才建),页面用它兜底展示归属主体;
 * - 工具页形态推导:会话未建立或 scope 缺失时返回 null,调用方按「形态未知」处理
 *   (全量展示——过滤失败方向是多看,不是少看)。
 */
export function getMallStaff(): MallSession["staff"] | null {
	return getSession()?.staff || null;
}

/**
 * 清商城会话(登出/切换账号时调用)
 */
export function clearMallSession() {
	// 体验模式：只清内存态，绝不动真实 mall_session
	if (isExperienceActive()) {
		pendingExchange = null;
		return;
	}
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
	/** 商城侧 401 errorCode(契约 STAFF_TICKET_ERROR_CODES;非 401/缺省为空串) */
	errorCode = "";
}

/**
 * 商城 HTTP 业务错误:保留 statusCode / errorCode,供到店核销等页面把
 * 越权门店、已核销、已过期、无效券码翻译成各自文案。
 */
export class MallApiError extends Error {
	statusCode: number;
	code: string;
	constructor(message: string, statusCode = 0, code = "") {
		super(message);
		this.name = "MallApiError";
		this.statusCode = statusCode;
		this.code = code || "";
	}
}

/** 从 meiliclub 全局异常过滤器响应里提取可读消息与错误码。 */
function toMallApiError(res: { statusCode: number; data: any }): MallApiError {
	const body = res.data || {};
	const message =
		body.message || body.error?.message || body.msg || `请求失败(HTTP ${res.statusCode})`;
	const code = body.errorCode || body.error?.code || body.code || "";
	return new MallApiError(String(message), res.statusCode, String(code || ""));
}

/** uni.request 封装为 Promise（可选回调 RequestTask 以支持主动 abort） */
function rawRequest(
	url: string,
	method: "GET" | "POST" | "PUT",
	data?: any,
	headers?: Record<string, string>,
	timeout = 15000,
	onTask?: (task: any) => void
): Promise<{ statusCode: number; data: any }> {
	return new Promise((resolve, reject) => {
		const task = uni.request({
			url,
			method,
			data,
			header: { "Content-Type": "application/json", ...(headers || {}) },
			timeout,
			success: (res) => resolve(res as any),
			fail: (err) => reject(new MallApiError(err.errMsg || "网络异常", 0, "NETWORK_ERROR")),
		});
		if (task && onTask) {
			onTask(task);
		}
	});
}

/**
 * uni.uploadFile 原语封装为 Promise(响应体为 JSON 字符串,由调用方 parse)
 */
function uploadRequest(
	url: string,
	filePath: string,
	name: string,
	headers?: Record<string, string>,
	timeout = 20000
): Promise<{ statusCode: number; data: string }> {
	return new Promise((resolve, reject) => {
		uni.uploadFile({
			url,
			filePath,
			name,
			header: headers || {},
			timeout,
			success: (res) => resolve(res as any),
			fail: (err) =>
				reject(
					new MallApiError(
						err.errMsg?.includes("timeout") ? "识别超时,请重试" : "网络异常,请重试",
						0,
						"NETWORK_ERROR"
					)
				),
		});
	});
}

/**
 * 设备级匿名 id(语音转写请求头 x-anon-id;mallToken 是 staff JWT,meiliclub
 * user guard 认不出按匿名放行,匿名标识用于归属与风控)。
 */
function getOrCreateAnonId(): string {
	let anonId = "";
	try {
		anonId = (uni.getStorageSync("mall_anon_id") as string) || "";
	} catch (e) {
		// storage 不可用按新生成处理
	}
	if (!/^[A-Za-z0-9_-]{8,64}$/.test(anonId)) {
		anonId = `mono-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
		try {
			uni.setStorageSync("mall_anon_id", anonId);
		} catch (e) {
			// ignore
		}
	}
	return anonId;
}

/**
 * 签员工票(员工 token 鉴权,本仓接口)
 * @param target 可选：
 *   - 数字：切换到同人名下另一员工身份(legacy staffId)；
 *   - { identityId }：按业务身份(base_user_identity.id)选身份/签票；
 *   - { staffId }：legacy 员工身份；
 *   - 不传：按当前登录态签发。
 */
export async function issueTicket(
	target?: number | { staffId?: number; identityId?: number }
): Promise<StaffTicket> {
	// 走 EPS 标准 service 调用(接口已入元数据)。勿手写带前导斜杠的 url:
	// base.ts 无条件 `baseUrl + "/" + url`,手写 /app/... 会拼成 //app/... 双斜杠 404
	let body: { staffId?: number; identityId?: number } = {};
	if (typeof target === "number") {
		body = { staffId: target };
	} else if (target && typeof target === "object") {
		if (target.identityId != null) {
			body = { identityId: Number(target.identityId) };
		} else if (target.staffId != null) {
			body = { staffId: Number(target.staffId) };
		}
	}
	return (await service.staff.ticket.issue(body)) as StaffTicket;
}

/** 当前登录员工名下可切换的员工身份（mono GET /app/staff/identity/list） */
export interface MallStaffIdentityItem {
	staffId: number;
	adminId?: number;
	name: string;
	roleLabel: string;
	scopeType: string;
	orgName: string;
	isCurrent?: boolean;
	/** 业务身份 id（base_user_identity.id）；legacy 行为 null */
	identityId?: number | null;
	/** 业务身份类型（HQ/DEALER/STORE/GUIDE/EXPERT）；legacy 行为 null */
	identityType?: string | null;
	/** 身份展示名（label 优先，缺失回落 roleLabel） */
	label?: string;
}

/**
 * 拉取当前员工名下身份列表；失败/旧 server(404)/空一律返回空列表，不弹错。
 */
export async function mallStaffIdentities(): Promise<MallStaffIdentityItem[]> {
	try {
		const res: any = await service.staff.identity.list({});
		const list = Array.isArray(res?.list) ? res.list : Array.isArray(res) ? res : [];
		return list.filter(
			(item: any) =>
				item &&
				typeof item === "object" &&
				(Number(item.staffId) > 0 || Number(item.identityId) > 0)
		) as MallStaffIdentityItem[];
	} catch (e) {
		return [];
	}
}

/**
 * 票换商城会话;商城侧未就绪(404/5xx/网络不通)抛静默错误
 */
export async function exchangeSession(ticket: string, mallBaseUrl: string): Promise<MallSession> {
	const res = await rawRequest(
		`${mallBaseUrl.replace(/\/+$/, "")}/api/staff/auth/exchange`,
		"POST",
		{ ticket }
	);
	if (res.statusCode < 200 || res.statusCode >= 300) {
		// 401 body = { message, errorCode }(契约 STAFF_TICKET_ERROR_CODES,message 兼容缺省);
		// meiliclub 未开工时 404 是常态:仍静默降级不打扰用户,但把 statusCode/errorCode/
		// message 落 console.warn,生产大面积失败时留得下诊断线索
		const body = res.data || {};
		const message = typeof body.message === "string" ? body.message : "";
		let errorCode = typeof body.errorCode === "string" ? body.errorCode : "";
		if (!errorCode && typeof body.error?.code === "string") {
			// 兼容旧签名通道错误形态 { error: { code, message } }
			errorCode = body.error?.code;
		}
		console.warn(
			`[mall] 换会话失败 HTTP ${res.statusCode} errorCode=${errorCode || "-"} message=${message || "-"}`
		);
		const err = new MallSilentError(
			errorCode
				? `商城换会话被拒(${errorCode},HTTP ${res.statusCode})`
				: `商城换会话未就绪(HTTP ${res.statusCode})`
		);
		err.errorCode = errorCode;
		throw err;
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
	// 体验模式：直接返回假会话，不签票、不换会话、不落 storage
	if (isExperienceActive()) {
		const exp = getExperienceMallSession();
		if (exp) return exp as MallSession;
	}
	const hit = getSession();
	if (hit) {
		return hit;
	}
	if (pendingExchange) {
		return pendingExchange;
	}
	pendingExchange = (async () => {
		// 票是 120 秒单次票:两机时钟偏移可能让刚签的票被商城判 TICKET_EXPIRED,
		// 该码整链重试一次(最多两次签票+两次兑换),其余错误码不重试;
		// 仍失败按静默降级路径抛错,用户无感
		let lastError: MallSilentError | null = null;
		for (let attempt = 1; attempt <= 2; attempt++) {
			// 1. 签票(限流/未配置凭据等可读文案在 Error message 里,落 warn 供诊断)
			let ticketResult: StaffTicket;
			try {
				ticketResult = await issueTicket();
			} catch (e: any) {
				console.warn(`[mall] 签发员工票失败: ${e?.message || e}`);
				throw new MallSilentError(e?.message || "签发员工票失败");
			}
			// 2. 票换会话
			try {
				const session = await exchangeSession(
					ticketResult.ticket,
					ticketResult.mallBaseUrl
				);
				setSession(session);
				return session;
			} catch (e: any) {
				lastError =
					e instanceof MallSilentError
						? e
						: new MallSilentError(e?.message || "商城换会话失败");
				// 仅票过期值得重签新票再试;未配置/无效/重放/停用重试无意义
				if (lastError.errorCode !== "TICKET_EXPIRED") {
					throw lastError;
				}
				console.warn(`[mall] 票被判过期,重签新票再试(${attempt}/2)`);
			}
		}
		throw lastError as MallSilentError;
	})().finally(() => {
		pendingExchange = null;
	});
	return pendingExchange;
}

/**
 * 商城会话请求封装:带 Bearer token;401/会话失效自动重签重试一次,
 * 仍失败抛错给上层(提示「服务暂不可用」)。
 * method 可显式指定(商户进件的 PUT my/form);缺省按有无 body 推断 POST/GET。
 */
export async function mallRequest<T = any>(
	path: string,
	data?: any,
	_retry = true,
	method?: "GET" | "POST" | "PUT"
): Promise<T> {
	// 体验模式：全部走本地分发器，绝不发真实网络请求
	if (isExperienceActive()) {
		return experienceMallRequest(path, data, method || (data ? "POST" : "GET")) as Promise<T>;
	}
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		// 静默降级失败对外统一口径
		throw new MallApiError("服务暂不可用,请稍后再试", 0, "MALL_SESSION_UNAVAILABLE");
	}
	const res = await rawRequest(
		`${session.mallBaseUrl.replace(/\/+$/, "")}${path}`,
		method || (data ? "POST" : "GET"),
		data,
		{ Authorization: `Bearer ${session.mallToken}` }
	);
	if (res.statusCode === 401) {
		// 会话失效:清状态后重签重试一次
		if (_retry) {
			clearMallSession();
			return mallRequest<T>(path, data, false, method);
		}
		throw new MallApiError("登录状态已过期,请重新进入", 401, "STAFF_SESSION_EXPIRED");
	}
	// 403 是业务越权(例如到店券不属于本门店),不能当成会话失效吞掉。
	if (res.statusCode < 200 || res.statusCode >= 300) {
		throw toMallApiError(res);
	}
	return res.data as T;
}

/**
 * 登录成功后异步触发会话建立;失败静默(不影响登录)
 */
export function warmUpMallSession() {
	// 体验模式：不签票、不换真实会话
	if (isExperienceActive()) return;
	ensureMallSession().catch(() => {
		// 静默:签票/换会话失败不弹错,商城功能被调用时再走 mallRequest 的报错路径
	});
}

/**
 * 商城会话文件上传封装(multipart):带 Bearer token + x-anon-id;401 清状态重签重试一次。
 * 响应为 TransformInterceptor 壳 { success, data },此处 parse 后返回 body,
 * 调用方取 body.data(如语音转写的 { text })。
 */
export async function mallUpload<T = any>(
	path: string,
	filePath: string,
	name = "file",
	_retry = true
): Promise<T> {
	if (isExperienceActive()) {
		if (path === "/api/staff/asr" || path === "/api/assistant/asr") {
			return (await experienceAsrUpload(path, filePath)) as T;
		}
		throw new MallApiError("体验模式：暂不支持文件上传", 0, "EXPERIENCE_UNSUPPORTED");
	}
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		throw new MallApiError("服务暂不可用,请稍后再试", 0, "MALL_SESSION_UNAVAILABLE");
	}
	const res = await uploadRequest(
		`${session.mallBaseUrl.replace(/\/+$/, "")}${path}`,
		filePath,
		name,
		{
			Authorization: `Bearer ${session.mallToken}`,
			"x-anon-id": getOrCreateAnonId(),
		}
	);
	if (res.statusCode === 401 && _retry) {
		clearMallSession();
		return mallUpload<T>(path, filePath, name, false);
	}
	if (res.statusCode < 200 || res.statusCode >= 300) {
		throw toMallApiError(res);
	}
	try {
		return JSON.parse(res.data) as T;
	} catch (e) {
		throw new MallApiError("响应解析失败", res.statusCode, "BAD_RESPONSE");
	}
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

/** 主动中止 AI 对话请求（用户点「停止生成」/ 切账号 / 建新对话） */
export class MallAbortError extends Error {
	aborted = true;
	constructor() {
		super("已停止生成");
		this.name = "MallAbortError";
	}
}

/** 判断错误是否由主动中止触发 */
export function isMallAbortError(err: any): boolean {
	return !!(
		err &&
		(err.aborted === true || err.name === "MallAbortError" || err.name === "AbortError")
	);
}

/** 同步兜底超时:对话含多轮工具查询,放宽到 70 秒 */
const CHAT_SYNC_TIMEOUT_MS = 70000;

/** 进行中的对话任务（流式与同步统一可中断） */
let activeStreamAbort: (() => void) | null = null;

/** 中断进行中的 AI 对话请求（流式与同步均可中止，幂等） */
export function mallAbort() {
	const fn = activeStreamAbort;
	activeStreamAbort = null;
	try {
		fn?.();
	} catch (e) {
		// ignore
	}
}

/** 流式路径转同步兜底路径（/api/staff/chat/stream → /api/staff/chat） */
function toChatSyncPath(path: string): string {
	return path.replace(/\/stream$/, "") || "/api/staff/chat";
}

/** 透明降级同步一问一答，并模拟 delta + done 喂回流式事件监听 */
async function fallbackStreamToSync(
	path: string,
	data: any,
	onEvent: (e: MallChatEvent) => void
): Promise<void> {
	const result = await mallChatSync<{
		reply: string;
		attachments?: MallChatCard[];
		actions?: Array<{ key: string; label: string }>;
	}>(toChatSyncPath(path), data);
	if (result?.reply) {
		onEvent({ type: "delta", text: result.reply });
	}
	onEvent({
		type: "done",
		attachments: result?.attachments,
		actions: result?.actions,
	});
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
	if (isExperienceActive()) {
		try {
			return await experienceChatStream(path, data, onEvent, (fn) => {
				activeStreamAbort = fn;
			});
		} finally {
			activeStreamAbort = null;
		}
	}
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
		let receivedEvents = 0;
		let userAborted = false;
		const decoder = createChunkDecoder();
		const parser = createSseParser((e) => {
			receivedEvents += 1;
			onEvent(e);
		});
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
					if (userAborted) {
						reject(new MallAbortError());
						return;
					}
					reject(new Error(err.errMsg || "连接中断"));
				},
				success: () => {
					if (settled) return;
					settled = true;
					activeStreamAbort = null;
					if (userAborted) {
						reject(new MallAbortError());
						return;
					}
					// 开发者工具或部分基础库 enableChunked 可能不触发 onChunkReceived 但直接 success：
					// 0 事件且未被主动中止时透明降级补发同步请求，避免假失败。
					if (receivedEvents === 0) {
						fallbackStreamToSync(path, data, onEvent).then(resolve, reject);
						return;
					}
					resolve();
				},
			});
		} catch (e: any) {
			settled = true;
			activeStreamAbort = null;
			reject(new MallStreamUnsupportedError());
			return;
		}
		activeStreamAbort = () => {
			userAborted = true;
			try {
				task.abort();
			} catch (e) {
				// ignore
			}
			if (!settled) {
				settled = true;
				reject(new MallAbortError());
			}
		};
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
			if (userAborted || settled) return;
			parser.feed(decoder.decode(res.buffer));
		});
	});
	// #endif

	// #ifdef H5
	const controller = new AbortController();
	let h5Received = 0;
	let h5Aborted = false;
	activeStreamAbort = () => {
		h5Aborted = true;
		controller.abort();
	};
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
		const body = resp.body;
		if (!resp.ok || !body) {
			throw new Error(`请求失败(HTTP ${resp.status})`);
		}
		const reader = (body as ReadableStream<Uint8Array>).getReader();
		const decoder = createChunkDecoder();
		const parser = createSseParser((e) => {
			h5Received += 1;
			onEvent(e);
		});
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (h5Aborted) throw new MallAbortError();
			parser.feed(decoder.decode(value as unknown as ArrayBuffer));
		}
		if (!h5Aborted && h5Received === 0) {
			activeStreamAbort = null;
			await fallbackStreamToSync(path, data, onEvent);
		}
	} catch (err: any) {
		if (h5Aborted || isMallAbortError(err)) {
			throw new MallAbortError();
		}
		throw err;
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
export function unwrapMallBody<T>(body: any): T {
	if (body && typeof body === "object" && body.success === true && "data" in body) {
		return body.data as T;
	}
	return body as T;
}

/**
 * AI 对话同步兜底(POST /api/staff/chat):低版本微信/不支持 chunked 时一问一答。
 * 复用 mallRequest 会话与重试语义,挂载可取消 RequestTask，使 mallAbort() 同步同样可中断。
 */
export async function mallChatSync<
	T = { reply: string; attachments?: MallChatCard[]; actions?: Array<{ key: string; label: string }> }
>(path: string, data: any): Promise<T> {
	if (isExperienceActive()) {
		return (await experienceChatSync(path, data)) as T;
	}
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		throw new Error("服务暂不可用,请稍后再试");
	}

	let userAborted = false;
	const runSyncOnce = async (s: MallSession) => {
		let currentTask: any = null;
		activeStreamAbort = () => {
			userAborted = true;
			try {
				currentTask?.abort?.();
			} catch (e) {
				// ignore
			}
		};
		try {
			const res = await rawRequest(
				`${s.mallBaseUrl.replace(/\/+$/, "")}${path}`,
				"POST",
				data,
				{ Authorization: `Bearer ${s.mallToken}` },
				CHAT_SYNC_TIMEOUT_MS,
				(task) => {
					currentTask = task;
					if (userAborted) {
						try {
							task?.abort?.();
						} catch (e) {
							// ignore
						}
					}
				}
			);
			if (userAborted) throw new MallAbortError();
			return res;
		} catch (err: any) {
			if (userAborted || isMallAbortError(err)) {
				throw new MallAbortError();
			}
			throw err;
		} finally {
			activeStreamAbort = null;
		}
	};

	const res = await runSyncOnce(session);
	if (res.statusCode === 401 || res.statusCode === 403) {
		clearMallSession();
		const s2 = await ensureMallSession();
		if (userAborted) throw new MallAbortError();
		const res2 = await runSyncOnce(s2);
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

// ============================================
// 商户进件(门店/经销商 → 微信支付特约商户,meiliclub 服务商模式)
// 后端:POST/GET /api/staff/merchants/**(StaffJwtGuard),响应经
// TransformInterceptor 包裹 {success,data},统一 unwrapMallBody 拆包。
// 表单形状与美丽俱乐部 @meiliclub/shared MerchantApplymentFormSchema 对齐;
// 敏感字段(证件号/手机/卡号)在商城侧 AES-GCM 加密落库,接口只回掩码——
// 掩码值(含 *)回传时商城沿用已存密文,无需全量重填。
// ============================================

/** 可进件主体下的商户/申请单视图(与商城 merchant.service 脱敏视图字段对齐) */
export interface MallMerchantApplyment {
	id: string;
	businessCode: string;
	wxApplymentId: number | null;
	state: string; // DRAFT + 微信 8 态
	stateDesc: string | null;
	signUrl: string | null;
	subMchid: string | null;
	auditDetail: Array<{ param_name: string; reject_reason: string }> | null;
	accountValidation: Record<string, any> | null;
	form: any; // 掩码表单(结构与提交表单一致,敏感字段是掩码串)
	submittedAt: string | null;
	finishedAt: string | null;
	createdAt: string;
}

export interface MallMerchantMy {
	eligible: boolean;
	merchant: {
		id: string;
		ownerType: "STORE" | "DEALER";
		name: string;
		subMchid: string | null;
		applyState: string | null;
		signState: string | null;
		profitSharingStatus: string;
	} | null;
	applyment: MallMerchantApplyment | null;
}

/** 首页视图:可进件主体 + 商户/申请单状态(HQ/SELF eligible=false) */
export async function mallMerchantMy(): Promise<MallMerchantMy> {
	return unwrapMallBody<MallMerchantMy>(await mallRequest("/api/staff/merchants/my"));
}

/** 保存/更新草稿(掩码值回传沿用旧密文);进行中的申请单会报冲突 */
export async function mallMerchantSaveForm(form: any): Promise<{ applymentId: string }> {
	return unwrapMallBody<{ applymentId: string }>(
		await mallRequest("/api/staff/merchants/my/form", { form }, true, "PUT")
	);
}

/** 提交草稿到微信(媒体转传 + 敏感字段加密 + apply4sub);重提驳回单另存新单 */
export async function mallMerchantSubmit(): Promise<{ applymentId: string; wxApplymentId: number }> {
	return unwrapMallBody<{ applymentId: string; wxApplymentId: number }>(
		await mallRequest("/api/staff/merchants/my/submit", {})
	);
}

/** 申请单详情(脱敏) */
export async function mallMerchantApplyment(): Promise<MallMerchantApplyment | null> {
	return unwrapMallBody<MallMerchantApplyment | null>(
		await mallRequest("/api/staff/merchants/my/applyment")
	);
}

/** 手动触发查单同步(回调丢失时前端兜底),返回最新脱敏视图 */
export async function mallMerchantSync(): Promise<MallMerchantApplyment | null> {
	return unwrapMallBody<MallMerchantApplyment | null>(
		await mallRequest("/api/staff/merchants/my/sync", {})
	);
}

/**
 * 证照图片上传(营业执照/身份证/小程序截图等)。
 * uni.uploadFile 直传商城 /api/staff/merchants/media(FileInterceptor 'file',
 * 5MB 内 JPG/PNG/BMP/WEBP);返回 {url,path,fileName},url 填进表单字段。
 */
export async function mallMerchantUploadMedia(
	filePath: string,
	_retry = true
): Promise<{ url: string; path: string; fileName: string }> {
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		throw new Error("服务暂不可用,请稍后再试");
	}
	const url = `${session.mallBaseUrl.replace(/\/+$/, "")}/api/staff/merchants/media`;
	return new Promise((resolve, reject) => {
		uni.uploadFile({
			url,
			filePath,
			name: "file",
			header: { Authorization: `Bearer ${session.mallToken}` },
			success: (res: any) => {
				if (res.statusCode === 401 || res.statusCode === 403) {
					if (_retry) {
						clearMallSession();
						mallMerchantUploadMedia(filePath, false).then(resolve, reject);
					} else {
						reject(new Error("登录已过期,请重新进入"));
					}
					return;
				}
				let body: any = null;
				try {
					body = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
				} catch (e) {
					// 非 JSON 响应按失败处理
				}
				if (res.statusCode < 200 || res.statusCode >= 300) {
					reject(new Error(body?.message || `上传失败(HTTP ${res.statusCode})`));
					return;
				}
				const data = body && body.success ? body.data : body;
				if (!data?.url) {
					reject(new Error("上传响应缺少文件地址"));
					return;
				}
				resolve({ url: data.url, path: data.path || "", fileName: data.fileName || "" });
			},
			fail: (err: any) => reject(new Error(err.errMsg || "上传失败,请重试")),
		});
	});
}

/** 选图(相册/拍摄)+ 上传到商城,返回可填进表单的图片地址 */
export async function mallMerchantPickUpload(count = 1): Promise<string[]> {
	const res: any = await new Promise((resolve, reject) => {
		uni.chooseImage({
			count,
			sizeType: ["compressed"],
			sourceType: ["album", "camera"],
			success: resolve,
			fail: (err: any) => reject(new Error(err.errMsg || "未选择图片")),
		});
	});
	const paths: string[] = res.tempFilePaths || res.tempFiles?.map((f: any) => f.path) || [];
	const urls: string[] = [];
	for (const p of paths) {
		const r = await mallMerchantUploadMedia(p);
		urls.push(r.url);
	}
	return urls;
}

// ============================================
// B-P1 / D2：今天、任务、到店券核销
//
// 契约按推进计划 §三.6 与仓外 staff-split-plan.md §4.2 先替身开发：
//   GET  /api/staff/today
//     → { brief:{headline,items:[{title,kind,note,taskId?}],generatedAt?,ai?},
//         metrics:[{value,label,delta?}], todayTasks:[Task] }
//   GET  /api/staff/tasks?status=PENDING|DONE|...
//     → { items:[Task], total }（兼容 list / tasks 数组与裸数组）
//   GET  /api/staff/tasks/:id → Task + points/script/rows/...
//   POST /api/staff/tasks/:id/complete    { outcome }
//        /reschedule  { dueAt: ISO 时间 }
//        /script      {} → { script, alt? }
//        /urge        {}
//   GET  /api/staff/orders/by-code/:token
//   POST /api/staff/orders/:id/fulfill    {}（strict 空对象）
//
// 普通响应经 meiliclub TransformInterceptor 包成 {success,data}，统一在这里剥壳。
// D1 字段命名若略有差异，normalize* 对常见别名做兼容；接口未上线时由页面显示空态/错误态。
// ============================================

export type MallStaffTaskStatus = "PENDING" | "DONE" | "DISMISSED" | "EXPIRED" | string;

export interface MallStaffTask {
	id: string;
	kind: string;
	title: string;
	sub: string;
	due: string;
	dueKind: DueKind;
	status: MallStaffTaskStatus;
	dueAt?: string | null;
	outcome?: string | null;
	priority?: string | null;
	actionKey?: string;
	subjectType?: string;
	sourceType?: string;
}

export interface MallStaffTaskDetail extends MallStaffTask {
	/** 任务分类（契约 StaffTaskDetail.category）；按分类渲染页面模板 */
	category: TaskCategory;
	points: string[];
	script: string;
	alt: string;
	rows: TaskRow[];
	tip: string;
	phone: string;
	/** 顾客手机号掩码（仅展示；真号走 mallStaffCustomerPhone） */
	phoneMasked: string | null;
	/** 顾客姓名（CUSTOMER 任务；缺省 null） */
	customerName: string | null;
	next: string;
	canUrge: boolean;
	/** 按钮显隐（契约 allowedActions）；缺字段时按分类兜底 */
	allowedActions: TaskAllowedActions;
	/** 结果登记选项（契约 resultOptions）；缺省按分类兜底 */
	resultOptions: TaskResultOption[];
	/** 挂靠顾客的商城 User id（任务顶层 userId/payload 兜底）；空串=无顾客标识，页面不显示「查看顾客」 */
	customerId: string;
	/** 业绩登记码（payload.codeValue，M4-C 任务详情跳业绩登记页预填）；空串=无码 */
	codeValue: string;
	/** 登记窗口到期日（payload.expiryDate，yyyy-MM-dd）；空串=无 */
	expiryDate: string;
	/** 商城任务类型（copilot_tasks.taskType，如 PERFORMANCE_DEADLINE）；空串=未知 */
	taskType: string;
	/** 顾客企微外部联系人 external_userid；空串=无企微顾客（不显示「去会话」） */
	externalUserId: string;
}

export interface MallStaffBriefItem {
	title: string;
	kind: string;
	note: string;
	taskId?: string;
}

export interface MallStaffMetric {
	/** 指标 key（体验模式用于数据速览下钻；产线不下发，缺省不可点） */
	key?: string;
	v: string;
	l: string;
	d?: string;
	tone?: string;
}

export interface MallStaffToday {
	brief: {
		headline: string;
		items: MallStaffBriefItem[];
		generatedAt: string;
		ai: boolean;
	};
	metrics: MallStaffMetric[];
	tasks: MallStaffTask[];
}

export interface MallStaffOrder {
	orderId: string;
	orderNo: string;
	orderStatus: string;
	couponStatus: string | null;
	productName: string | null;
	customerNickname: string;
	store: { id: string; name: string } | null;
	expireAt: string | null;
	originalAmountFen: number | null;
	discountFen: number | null;
	canFulfill: boolean;
	token?: string;
}

export interface MallStaffFulfillResult extends MallStaffOrder {
	settlement: { id: string; amountFen: number; status: string } | null;
	idempotent: boolean;
}

function pickFirst(...values: any[]): any {
	return values.find((v) => v !== undefined && v !== null && v !== "");
}

function text(value: any, fallback = ""): string {
	const v = pickFirst(value, fallback);
	if (v === undefined || v === null) return "";
	return typeof v === "object" ? JSON.stringify(v) : String(v);
}

function arrayFrom(value: any): any[] {
	if (Array.isArray(value)) return value;
	if (!value || typeof value !== "object") return [];
	return arrayFrom(pickFirst(value.items, value.list, value.tasks, value.rows, value.data));
}

function stringsFrom(value: any): string[] {
	return arrayFrom(value).map((item) => text(item)).filter(Boolean);
}

/** 后端任务类型枚举（STAFF_TASK_TYPES / CopilotTaskType）→ 前端 kind 键。 */
const TASK_TYPE_KIND: Record<string, string> = {
	REPURCHASE: "repurchase",
	FOLLOW_UP: "follow",
	ESCALATION: "manage",
	RECEPTION_PREP: "reception_prep",
	AFTERSALE_VISIT: "after",
	RECEIVE_PENDING: "receive",
	RECEIVE_AUTO_SOON: "receive",
	RECEIPT_ABNORMAL: "exception",
	RETURN_VISIT: "after",
	RETURN_ESCALATION: "exception",
	STOCK_WARNING: "stock",
	STOCK_MIXED_CHECK: "audit",
	STAFF_FOLLOW_UP: "follow",
	NEW_CUSTOMER_VISIT: "follow",
	REPURCHASE_REMIND: "repurchase",
	PERFORMANCE_VISIT: "audit",
	PERFORMANCE_DEADLINE: "audit",
	SKIN_TEST_VISIT: "follow",
	SHIPMENT_FOLLOWUP: "receive",
};

function kindFrom(raw: any): string {
	const original = text(raw, "follow");
	const key = original.trim().toUpperCase().replace(/[\s-]+/g, "_");
	if (TASK_TYPE_KIND[key]) return TASK_TYPE_KIND[key];
	if (key.includes("REPURCHASE")) return "repurchase";
	if (key.includes("BIRTHDAY")) return "birthday";
	if (key.includes("AFTER") || key.includes("RETURN_VISIT")) return "after";
	if (key.includes("RECEIVE") || key.includes("TRANSFER") || key.includes("INBOUND")) return "receive";
	if (key.includes("EXCEPTION") || key.includes("ABNORMAL")) return "exception";
	if (key.includes("STOCK") || key.includes("WARNING")) return "stock";
	if (key.includes("URGE") || key.includes("MANAGE") || key.includes("SUPERVISE")) return "manage";
	if (key.includes("AUDIT") || key.includes("CHECK")) return "audit";
	if (key.includes("CONTENT") || key.includes("MATERIAL") || key.includes("MKT")) return "material";
	if (key.includes("STORE_VISIT")) return "store_visit";
	if (key.includes("FOLLOW")) return "follow";
	if (key.includes("NEW_CUSTOMER")) return "follow";
	if (key.includes("PERFORMANCE") || key.includes("DEADLINE")) return "audit";
	if (key.includes("SKIN")) return "follow";
	if (key.includes("SHIPMENT")) return "receive";
	if (key.includes("RECEPTION")) return "reception_prep";
	if (key.includes("ESCALAT")) return "manage";
	return original.toLowerCase();
}

/** wire 任务类型 → 前端 kind 键（顾客详情任务历史等只读列表复用） */
export function mallTaskKind(raw: string): string {
	return kindFrom(raw);
}

/** Task 兼容 D1 的 camelCase / 现有 copilot_tasks 字段名。 */
function normalizeTask(raw: any, fallbackId = "", names?: Record<string, string>): MallStaffTask | null {
	if (!raw || typeof raw !== "object") return null;
	const id = text(pickFirst(raw.id, raw.taskId, raw._id, fallbackId));
	if (!id) return null;
	// 任务标题/副标题可能由顾客名模板生成，无昵称时后端可能直接落原始 id——展示层统一兜底
	const nameMap = names || collectCustomerNames(raw);
	const dueRaw = pickFirst(raw.dueAt, raw.dueDate, raw.due, raw.triggerAt, raw.deadline, "");
	const due = formatDue(dueRaw, raw.dueKind);
	const status = text(pickFirst(raw.status, "PENDING"), "PENDING").toUpperCase();
	return {
		id,
		kind: kindFrom(pickFirst(raw.kind, raw.taskType, raw.type, raw.subjectType, "follow")),
		title: sanitizeDisplayText(text(pickFirst(raw.title, raw.subject, raw.name, "任务"), "任务"), nameMap) || "任务",
		sub: sanitizeDisplayText(text(pickFirst(raw.sub, raw.subtitle, raw.description, raw.note, raw.summary, "")), nameMap),
		due: due.label || (status === "EXPIRED" ? "已过期" : ""),
		dueKind: due.dueKind || (status === "EXPIRED" ? "overdue" : ""),
		status,
		dueAt: dueRaw ? text(dueRaw) : null,
		outcome: raw.outcome || raw.result || null,
		priority: raw.priority || null,
		actionKey: text(pickFirst(raw.actionKey, raw.action, raw.linkKey, "")),
		subjectType: text(pickFirst(raw.subjectType, "")),
		sourceType: text(pickFirst(raw.sourceType, "")),
	};
}

export function normalizeTaskDetail(raw: any, fallbackId = ""): MallStaffTaskDetail {
	const body = raw?.task && typeof raw.task === "object" ? { ...raw.task, ...raw } : raw || {};
	const base = normalizeTask(body, fallbackId) || {
		id: fallbackId,
		kind: "follow",
		title: "任务详情暂不可用",
		sub: "",
		due: "",
		dueKind: "" as DueKind,
		status: "PENDING",
	};
	const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
	const nameMap = collectCustomerNames(body, payload);
	const points = stringsFrom(
		pickFirst(body.points, body.customerPoints, body.highlights, payload.points, payload.notes, [])
	).map((p) => sanitizeDisplayText(p, nameMap));
	let rows = normalizeTaskRows(pickFirst(body.rows, body.details, payload.rows, [])).map((row) => ({
		label: sanitizeDisplayText(row.label, nameMap),
		value: sanitizeDisplayText(row.value, nameMap),
	}));
	// 无 rows 时回退 payload 里有值的关键字段，避免明细卡空白
	if (!rows.length) {
		rows = payloadFallbackRows(payload).map((row) => ({
			label: row.label,
			value: sanitizeDisplayText(row.value, nameMap),
		}));
	}
	// 初始话术按 payload.suggestActive 取当前激活版本（alt 且备版非空取 suggestAlt，否则 suggestText）
	const script = sanitizeDisplayText(
		text(
			resolveTaskDetailScript({
				payload,
				script: body.script,
				suggestedScript: body.suggestedScript,
				scriptText: body.scriptText,
			})
		),
		nameMap
	);
	const customerId = text(
		pickFirst(body.userId, body.customerId, payload.userId, payload.customerId, payload.customerUserId, ""),
		""
	);
	const externalUserId = text(pickFirst(body.externalUserId, body.external_userid, ""), "");
	const phone = text(pickFirst(body.phone, body.customerPhone, body.phoneNumber, ""));
	const actionKey = text(pickFirst(body.actionKey, body.action, body.linkKey, ""));
	const taskType = text(body.taskType);
	const canUrge = body.canUrge === true || body.urgeable === true;
	const category = inferTaskCategory({
		category: pickFirst(body.category, body.taskCategory, payload.category),
		kind: base.kind,
		taskType,
		actionKey,
		customerId,
		hasRows: rows.length > 0,
		hasScript: !!script,
		hasPoints: points.length > 0,
	});
	const customerNameRaw = sanitizeDisplayText(
		text(pickFirst(body.customerName, body.customerNickname, payload.customerName, body.customer?.name, "")),
		nameMap
	);
	const phoneMaskedRaw = text(pickFirst(body.phoneMasked, payload.phoneMasked, ""));
	return {
		...base,
		category,
		points,
		script,
		alt: sanitizeDisplayText(text(pickFirst(body.alt, body.scriptAlt, body.alternativeScript, "")), nameMap),
		rows,
		tip: sanitizeDisplayText(text(pickFirst(body.tip, body.notice, payload.note, "")), nameMap),
		phone,
		phoneMasked: phoneMaskedRaw || (phone ? maskPhone(phone) : null),
		customerName: customerNameRaw || null,
		next: sanitizeDisplayText(text(pickFirst(body.next, body.suggestion, "")), nameMap),
		canUrge,
		allowedActions: normalizeAllowedActions(
			pickFirst(body.allowedActions, payload.allowedActions),
			{
				category,
				canUrge,
				hasPhone: !!phone || !!phoneMaskedRaw,
				hasExternalUserId: !!externalUserId,
				isSelf: getMallStaff()?.scope === "SELF",
			}
		),
		resultOptions: normalizeResultOptions(
			pickFirst(body.resultOptions, body.result_options, payload.resultOptions),
			category
		),
		// 顾客标识：商城 User id（copilot_tasks.userId 顶层优先，payload 兜底；
		// 仅 contactId 时顾客页无对应 id，不当作有标识）
		customerId,
		// 业绩登记码（payload.codeValue，M4-C）：任务详情「去处理」跳业绩登记页预填
		codeValue: text(payload.codeValue),
		expiryDate: text(payload.expiryDate),
		taskType,
		// 企微外部联系人 external_userid（任务顾客去会话用）；空串=无关联企微顾客
		externalUserId,
	};
}

function normalizeToday(raw: any): MallStaffToday {
	const body = unwrapMallBody<any>(raw) || {};
	// 早报正文/todos 里可能夹带微信 openid 或用户原始 id：先收集 id→名字映射，
	// 展示文本统一走 sanitizeDisplayText（有名字显名字，无名字替换「顾客」）。
	const nameMap = collectCustomerNames(body, body.todos, body.todayTasks, body.brief, body.items, body.brief?.items);
	// meiliclub D1 实装形态:{ briefing: string, degraded, todos, glance, cached };
	// brief/morningBrief 等对象形态是早期草案 key,保留兼容。
	const briefRaw =
		body.brief && typeof body.brief === "object"
			? body.brief
			: text(pickFirst(body.briefing, body.morningBrief, body.report, body.aiBrief, ""), "")
			? { headline: text(pickFirst(body.briefing, body.morningBrief, body.report, body.aiBrief, "")), ai: body.degraded !== true }
			: {};
	const brief = typeof briefRaw === "string" ? { headline: briefRaw } : briefRaw || {};
	const items = arrayFrom(pickFirst(brief.items, brief.top3, brief.priorities, brief.plan, []))
		.map((it: any) => {
			if (typeof it === "string") return { title: sanitizeDisplayText(it, nameMap), kind: "", note: "" };
			const task = normalizeTask(it, "", nameMap);
			return {
				title: sanitizeDisplayText(text(pickFirst(it?.title, it?.name, task?.title, "")), nameMap),
				kind: text(pickFirst(it?.kind, it?.type, it?.taskType, task?.kind, "")),
				note: sanitizeDisplayText(text(pickFirst(it?.note, it?.reason, it?.description, task?.sub, "")), nameMap),
				taskId: text(pickFirst(it?.taskId, it?.id, task?.id, "")),
			};
		})
		.filter((it: any) => it.title)
		.slice(0, 3);
	// 数据速览(glance v2,P1 角色化):优先级 glance.metrics → body.metrics 等旧数组形态
	// → glance 四计数兜底(老服务端/回滚形态)。
	// 注意 pickFirst 无法表达「非空数组才采用」:HQ/无 metrics 时 glance.metrics 是 [] ,
	// 必须落到四计数兜底而不是空数组,所以这里手动按非空数组找第一层。
	const glance = body.glance && typeof body.glance === "object" ? body.glance : null;
	const metricsSource = [glance?.metrics, body.metrics, body.stats, body.dataCards, body.overview?.metrics].find(
		(v) => Array.isArray(v) && v.length > 0
	);
	// 四计数在 v2 契约里嵌套于 glance.counts(design §2);老版扁平形态计数直接挂在 glance 上
	const glanceCounts =
		glance?.counts && typeof glance.counts === "object" ? glance.counts : glance;
	const metrics = arrayFrom(
		metricsSource ||
			(glanceCounts
				? [
						{ v: numOf(glanceCounts.pendingCount) ?? 0, l: "今日待办" },
						{ v: numOf(glanceCounts.doneTodayCount) ?? 0, l: "今日完成" },
						{ v: numOf(glanceCounts.overdueCount) ?? 0, l: "逾期", tone: "warn" },
						{ v: numOf(glanceCounts.urgentCount) ?? 0, l: "紧急", tone: "warn" },
					]
				: [])
	)
		.map((m: any) => {
			const metric: MallStaffMetric = {
				v: text(pickFirst(m?.v, m?.value, m?.display, m?.number, "—"), "—"),
				l: text(pickFirst(m?.l, m?.label, m?.name, "")),
				d: text(pickFirst(m?.d, m?.delta, m?.change, "")),
				tone: text(pickFirst(m?.tone, "")),
			};
			// 透传可选 key（仅体验模式会下发；产线保持无 key，行为不变）
			const key = text(pickFirst(m?.key, ""));
			if (key) metric.key = key;
			return metric;
		})
		.filter((m: any) => m.l || m.v !== "—")
		.slice(0, 4);
	const tasks = arrayFrom(pickFirst(body.todayTasks, body.todos, body.pendingTasks, body.tasks, []))
		.map((t: any) => normalizeTask(t, "", nameMap))
		.filter((t: MallStaffTask | null): t is MallStaffTask => !!t)
		.slice(0, 5);
	return {
		brief: {
			headline: sanitizeDisplayText(
				text(pickFirst(brief.headline, brief.text, brief.summary, brief.content, body.headline, "")),
				nameMap
			),
			items,
			generatedAt: text(pickFirst(brief.generatedAt, body.generatedAt, "")),
			ai: brief.ai !== false && body.ai !== false,
		},
		metrics,
		tasks,
	};
}

function normalizeOrder(raw: any): MallStaffOrder {
	const body = unwrapMallBody<any>(raw) || {};
	return {
		orderId: text(pickFirst(body.orderId, body.id, "")),
		orderNo: text(pickFirst(body.orderNo, body.orderNoText, "")),
		orderStatus: text(pickFirst(body.orderStatus, body.status, "")),
		couponStatus: body.couponStatus === null || body.couponStatus === undefined ? null : text(body.couponStatus),
		productName: body.productName === null || body.productName === undefined ? null : text(body.productName),
		customerNickname: text(pickFirst(body.customerNickname, body.customerName, body.nickname, "顾客"), "顾客"),
		store: body.store
			? { id: text(body.store.id, ""), name: text(body.store.name, "未关联门店") }
			: null,
		expireAt: body.expireAt || null,
		originalAmountFen: Number.isFinite(Number(body.originalAmountFen)) ? Number(body.originalAmountFen) : null,
		discountFen: Number.isFinite(Number(body.discountFen)) ? Number(body.discountFen) : null,
		canFulfill: body.canFulfill === true,
		token: text(pickFirst(body.token, "")),
	};
}

/** 当天早报 + 今日待办 + 数据速览。 */
export async function mallStaffToday(): Promise<MallStaffToday> {
	const raw = await mallRequest("/api/staff/today", undefined, true, "GET");
	return normalizeToday(raw);
}

// ============================================================
// 指标详情（体验模式数据速览下钻）
//   GET /api/staff/metric-detail?type=performance|visits|store-sales|low-stock|today-sales
//     &period=&status=&employee=
//   仅体验模式有该端点（由 experienceMallRequest 本地拦截）；产线调用走 mallRequest 正常报错。
// ============================================================

export type MallMetricDetailType =
	| "performance"
	| "visits"
	| "store-sales"
	| "low-stock"
	| "today-sales";

export interface MallMetricDetailPeriodOption {
	key: string;
	label: string;
}

export interface MallMetricDetailMetaItem {
	label: string;
	value: string;
}

export interface MallMetricDetailSummary {
	value: string;
	label: string;
	delta?: string;
	tone?: string;
	meta?: MallMetricDetailMetaItem[];
	caption?: string;
}

export interface MallPerformanceRecord {
	id: string;
	date: string;
	product: string;
	quantity: number;
	amountFen: number;
	customerName: string;
	storeName: string;
	source: string;
}

export interface MallPerformanceDetailData {
	records: MallPerformanceRecord[];
	totalAmountFen: number;
	totalCount: number;
}

export type MallVisitStatus = "done" | "pending" | "overdue";

export interface MallVisitRecord {
	id: string;
	customerName: string;
	customerId?: string;
	visitType: string;
	time: string;
	daysAgo: number;
	status: MallVisitStatus;
	taskId?: string;
	employee?: string;
}

export interface MallVisitStatusCounts {
	all: number;
	done: number;
	pending: number;
	overdue: number;
}

export interface MallVisitEmployeeSummary {
	name: string;
	sub: string;
	total: number;
	done: number;
	pending: number;
	overdue: number;
	rate: number | null;
	statusCounts: MallVisitStatusCounts;
}

export interface MallVisitsDetailData {
	scope: "self" | "team";
	employeeName: string;
	rate: number | null;
	done: number;
	total: number;
	pending: number;
	overdue: number;
	statusCounts: MallVisitStatusCounts;
	records: MallVisitRecord[];
	employees: MallVisitEmployeeSummary[];
}

export interface MallStoreSalesEmployee {
	name: string;
	role: string;
	amountFen: number;
	orders: number;
	sharePct: number;
}

export interface MallStoreSalesProduct {
	name: string;
	quantity: number;
	amountFen: number;
}

export interface MallStoreSalesTrendPoint {
	date: string;
	amountFen: number;
}

export interface MallStoreSalesRecent {
	id: string;
	date: string;
	customerName: string;
	customerId: string;
	employee: string;
	product: string;
	quantity: number;
	amountFen: number;
}

export interface MallStoreSalesDetailData {
	storeName: string;
	amountFen: number;
	prevAmountFen: number;
	deltaPct: number;
	rank: number;
	storeCount: number;
	employees: MallStoreSalesEmployee[];
	products: MallStoreSalesProduct[];
	trend: MallStoreSalesTrendPoint[];
	recent: MallStoreSalesRecent[];
}

export interface MallLowStockProduct {
	id: string;
	name: string;
	spec: string;
	unit: string;
	stock: number;
	safetyLine: number;
	sales30: number;
	suggestReplenish: number;
	note: string;
	daysLeft: number;
}

export interface MallLowStockDetailData {
	count: number;
	products: MallLowStockProduct[];
}

export interface MallTodaySaleRecord {
	id: string;
	time: string;
	customerName: string;
	customerId: string;
	itemName: string;
	quantity: number;
	amountFen: number;
}

export interface MallTodaySalesDetailData {
	records: MallTodaySaleRecord[];
	totalAmountFen: number;
	totalQuantity: number;
	avgOrderFen: number;
}

export interface MallMetricDetail {
	type: MallMetricDetailType | string;
	title: string;
	subtitle: string;
	period: string;
	periods: MallMetricDetailPeriodOption[];
	status: string;
	summary: MallMetricDetailSummary;
	note: string;
	performance?: MallPerformanceDetailData;
	visits?: MallVisitsDetailData;
	storeSales?: MallStoreSalesDetailData;
	lowStock?: MallLowStockDetailData;
	todaySales?: MallTodaySalesDetailData;
}

export interface MallMetricDetailParams {
	period?: string;
	status?: string;
	employee?: string;
}

/** 指标详情：按 type 取体验模式演示明细（页面仅体验态可达，产线无该端点）。 */
export async function mallStaffMetricDetail(
	type: MallMetricDetailType | string,
	params: MallMetricDetailParams = {}
): Promise<MallMetricDetail> {
	const qs: string[] = [`type=${encodeURIComponent(type)}`];
	if (params.period) qs.push(`period=${encodeURIComponent(params.period)}`);
	if (params.status) qs.push(`status=${encodeURIComponent(params.status)}`);
	if (params.employee) qs.push(`employee=${encodeURIComponent(params.employee)}`);
	const raw = await mallRequest(`/api/staff/metric-detail?${qs.join("&")}`, undefined, true, "GET");
	const body = unwrapMallBody<any>(raw) || {};
	const summary = body.summary && typeof body.summary === "object" ? body.summary : {};
	return {
		type: text(body.type, type),
		title: text(body.title, ""),
		subtitle: text(body.subtitle, ""),
		period: text(body.period, ""),
		periods: arrayFrom(body.periods).map((p: any) => ({
			key: text(p?.key),
			label: text(p?.label),
		})),
		status: text(body.status, "all"),
		summary: {
			value: text(pickFirst(summary.value, "—"), "—"),
			label: text(summary.label, ""),
			delta: text(summary.delta, ""),
			tone: text(summary.tone, ""),
			meta: arrayFrom(summary.meta).map((m: any) => ({
				label: text(m?.label),
				value: text(m?.value),
			})),
			caption: text(summary.caption, ""),
		},
		note: text(body.note, ""),
		performance: body.performance,
		visits: body.visits,
		storeSales: body.storeSales,
		lowStock: body.lowStock,
		todaySales: body.todaySales,
	};
}

/** 任务列表；total 优先用服务端计数，供角标使用。 */
export async function mallStaffTasksMeta(
	status: MallStaffTaskStatus = "PENDING"
): Promise<{ items: MallStaffTask[]; total: number }> {
	const query = status ? `?status=${encodeURIComponent(status)}` : "";
	const raw = await mallRequest(`/api/staff/tasks${query}`, undefined, true, "GET");
	const body = unwrapMallBody<any>(raw);
	const list = arrayFrom(body).map((t) => normalizeTask(t)).filter(
		(t): t is MallStaffTask => !!t
	);
	const totalRaw = body && typeof body === "object" ? pickFirst(body.total, body.count, body.pendingCount) : undefined;
	const total = Number.isFinite(Number(totalRaw)) ? Number(totalRaw) : list.length;
	return { items: list, total: Math.max(list.length, total || 0) };
}

export async function mallStaffTasks(status: MallStaffTaskStatus = "PENDING"): Promise<MallStaffTask[]> {
	return (await mallStaffTasksMeta(status)).items;
}

export async function mallStaffTask(id: string): Promise<MallStaffTaskDetail> {
	const raw = await mallRequest(`/api/staff/tasks/${encodeURIComponent(id)}`, undefined, true, "GET");
	return normalizeTaskDetail(unwrapMallBody<any>(raw), id);
}

/** 四个任务动作统一走商城会话层，保留 401 重签与业务错误码。 */
export async function mallStaffTaskAction(
	id: string,
	action: "complete" | "reschedule" | "script" | "urge",
	body: Record<string, any> = {}
): Promise<any> {
	const raw = await mallRequest(
		`/api/staff/tasks/${encodeURIComponent(id)}/${action}`,
		body,
		true,
		"POST"
	);
	return unwrapMallBody<any>(raw);
}

export function mallStaffTaskComplete(id: string, outcome: string) {
	return mallStaffTaskAction(id, "complete", { outcome });
}

export function mallStaffTaskReschedule(id: string, dueAt: string) {
	// 契约：reschedule 请求体为 { triggerAt }（strict zod，不收 dueAt）
	return mallStaffTaskAction(id, "reschedule", { triggerAt: dueAt });
}

/**
 * 生成/换一版话术（客户任务）。
 * 契约：入参 { shift?: boolean }；响应 { script, alt, active, cached, degraded }；
 * 非 CUSTOMER 任务后端返回 422（页面不展示话术入口）。
 */
export async function mallStaffTaskScript(
	id: string,
	opts?: { shift?: boolean }
): Promise<{
	script: string;
	alt: string;
	active: "main" | "alt";
	cached: boolean;
	degraded: boolean;
}> {
	const body = await mallStaffTaskAction(id, "script", buildTaskScriptBody(opts));
	const data = unwrapMallBody<any>(body);
	return normalizeTaskScriptResult(data);
}

export function mallStaffTaskUrge(id: string) {
	return mallStaffTaskAction(id, "urge", {});
}

// ============================================
// 门店健康度(H4):GET /api/staff/health,签票链路同 today。
// 契约 = meiliclub shared/store-health.ts StaffHealthResponseSchema:
// scope(HQ/DEALER/STORE/SELF) + dataDate + items(快照行,按 date desc/storeName asc)。
// 范围过滤在商城服务端(resolveScope),mono server 零改动;健康度是增强展示,
// 签票/请求失败一律返回 null,由调用方静默兜底,不影响页面原有渲染。
// ============================================

export type MallStaffHealthScope = "HQ" | "DEALER" | "STORE" | "SELF";
export type MallStaffHealthGrade = "GREEN" | "YELLOW" | "RED" | "UNKNOWN";

export interface MallStaffHealthMetricEntry {
	value: number | null;
	prevValue: number | null;
}

export interface MallStaffHealthItem {
	storeExternalId: string;
	dealerExternalId: string | null;
	storeName: string;
	/** 快照自然日(YYYY-MM-DD) */
	date: string;
	/** 五维分 0-100;null = 该维全缺(前端灰态「暂缺」) */
	fiveScores: {
		acquisition: number | null;
		visit: number | null;
		performance: number | null;
		team: number | null;
		customer: number | null;
	};
	/** 加权综合分 0-100;全维缺 → null */
	totalScore: number | null;
	grade: MallStaffHealthGrade;
	/** 全量指标记录(含只记录不打分的);条目为 null = 该指标数据源不可用 */
	metrics: Record<string, MallStaffHealthMetricEntry | null>;
	missingMetrics: string[];
	computedAt: string;
}

export interface MallStaffHealth {
	scope: MallStaffHealthScope;
	dataDate: string;
	items: MallStaffHealthItem[];
}

const HEALTH_GRADES: MallStaffHealthGrade[] = ["GREEN", "YELLOW", "RED", "UNKNOWN"];
const HEALTH_SCOPES: MallStaffHealthScope[] = ["HQ", "DEALER", "STORE", "SELF"];
const HEALTH_DIMS = ["acquisition", "visit", "performance", "team", "customer"] as const;

function normalizeHealthItem(raw: any): MallStaffHealthItem | null {
	if (!raw || typeof raw !== "object") return null;
	const storeExternalId = text(pickFirst(raw.storeExternalId, raw.storeId, ""));
	const storeName = text(pickFirst(raw.storeName, raw.name, ""));
	// 两键皆缺的行无法定位门店,丢弃(宁缺毋错)
	if (!storeExternalId && !storeName) return null;
	const fiveRaw = raw.fiveScores && typeof raw.fiveScores === "object" ? raw.fiveScores : {};
	const fiveScores = {} as MallStaffHealthItem["fiveScores"];
	for (const dim of HEALTH_DIMS) fiveScores[dim] = numOf(fiveRaw[dim]);
	const metrics: Record<string, MallStaffHealthMetricEntry | null> = {};
	if (raw.metrics && typeof raw.metrics === "object") {
		for (const [k, v] of Object.entries(raw.metrics)) {
			if (!v || typeof v !== "object") {
				metrics[k] = null;
				continue;
			}
			metrics[k] = {
				value: numOf((v as any).value),
				prevValue: numOf((v as any).prevValue),
			};
		}
	}
	const gradeRaw = text(raw.grade, "").toUpperCase();
	return {
		storeExternalId,
		dealerExternalId: raw.dealerExternalId == null ? null : text(raw.dealerExternalId),
		storeName,
		date: text(raw.date, ""),
		fiveScores,
		totalScore: numOf(raw.totalScore),
		grade: (HEALTH_GRADES.includes(gradeRaw as any) ? gradeRaw : "UNKNOWN") as MallStaffHealthGrade,
		metrics,
		missingMetrics: arrayFrom(raw.missingMetrics).map((x: any) => text(x)).filter(Boolean),
		computedAt: text(raw.computedAt, ""),
	};
}

function normalizeStaffHealth(raw: any): MallStaffHealth {
	const body = unwrapMallBody<any>(raw) || {};
	const scopeRaw = text(body.scope, "").toUpperCase();
	return {
		scope: (HEALTH_SCOPES.includes(scopeRaw as any) ? scopeRaw : "SELF") as MallStaffHealthScope,
		dataDate: text(body.dataDate, ""),
		items: arrayFrom(body.items)
			.map((it: any) => normalizeHealthItem(it))
			.filter((it): it is MallStaffHealthItem => !!it),
	};
}

/**
 * 门店健康度查询(H4):date 缺省服务端取昨日(UTC+8);days 1-90(缺省 1)。
 * 失败返回 null,调用方兜底静默(对齐「健康度是增强展示,不影响主流程」约定)。
 */
export async function mallStaffStoreHealth(date?: string, days = 1): Promise<MallStaffHealth | null> {
	try {
		const qs: string[] = [];
		if (date) qs.push(`date=${encodeURIComponent(date)}`);
		if (days && days > 1) qs.push(`days=${Math.min(Math.max(Math.round(days), 1), 90)}`);
		const query = qs.length ? `?${qs.join("&")}` : "";
		const raw = await mallRequest(`/api/staff/health${query}`, undefined, true, "GET");
		return normalizeStaffHealth(raw);
	} catch {
		return null;
	}
}

// ============================================
// 分账详情（item 121，企微模板卡片 → staffapp 分账详情页）
// 契约（固定，meiliclub 并行实现）：
//   GET /api/staff/settlement/ledger/:id
//   响应经 TransformInterceptor 包 { success, data }，统一 unwrapMallBody 拆包。
//   403 = 无权查看（业务越权，不能当会话失效吞掉）；404 = 分账记录不存在。
// 错误直接向上抛 MallApiError（保留 statusCode），由页面区分文案。
// ============================================

export interface MallStaffProfitSharingLedgerDetail {
	id: string;
	orderNo: string;
	/** 订单来源：OrderSource（MINIAPP / STORE / STORE_COUPON / KF_SESSION 等） */
	source: string;
	status: "PENDING" | "SETTLED_OFFLINE" | "VOID";
	/** 分账基数（分）：订单金额 */
	calcBaseFen: number;
	/** 手续费率（bps），如 60 = 0.6%；老数据缺省视为 0 */
	feeRateBps?: number;
	/** 手续费金额（分）；老数据缺省视为 0 */
	feeAmountFen?: number;
	/** 经销商比例（bps），如 2000 = 20% */
	dealerRateBps: number;
	/** 经销商店金额（分） */
	dealerAmountFen: number;
	/** 门店比例（bps），如 1000 = 10% */
	storeRateBps: number;
	storeAmountFen: number;
	/** 美容师比例（bps）；规则未配置美容师分账时可能缺省或为 0 */
	beauticianRateBps?: number | null;
	/** 美容师分得金额（分） */
	beauticianAmountFen?: number | null;
	/** 美容师外部 id（对应 expert 档案）；未配置为 null */
	beauticianExternalId?: number | null;
	brandAmountFen: number;
	dealerName: string | null;
	storeName: string | null;
	/** ISO */
	recordedAt: string;
	/** ISO */
	settledAt: string | null;
	settleNote: string | null;
	viewerRole: "DEALER" | "STORE" | "BEAUTICIAN" | "HQ";
	/** DEALER→dealerAmountFen，STORE→storeAmountFen，BEAUTICIAN→beauticianAmountFen，HQ→null */
	viewerAmountFen: number | null;
}

/** 分账详情（403 越权 / 404 不存在由调用方按 MallApiError.statusCode 区分） */
export async function mallStaffProfitSharingLedger(
	id: string
): Promise<MallStaffProfitSharingLedgerDetail> {
	const raw = await mallRequest(
		`/api/staff/settlement/ledger/${encodeURIComponent(id)}`,
		undefined,
		true,
		"GET"
	);
	return unwrapMallBody<MallStaffProfitSharingLedgerDetail>(raw);
}

// ============================================
// 分账结算批次（员工/店长/经销商端）
// 契约（meiliclub /api/staff/settlement/**，StaffJwtGuard）：
//   GET  /api/staff/settlement/batches?status=&page=&pageSize=
//        → { list: StaffSettlementBatchView[], total, summary }
//   GET  /api/staff/settlement/batches/:id → { batch, items }
//   POST /api/staff/settlement/batches/:id/invoice
//        body { invoiceNo, invoiceAmountFen, invoicedAt, invoiceRemark?, invoiceImageUrls }
//   POST /api/staff/settlement/invoice-media（multipart field `file`）→ { success, data:{ url } }
// 响应经 TransformInterceptor 包 { success, data }，统一 unwrapMallBody 拆包；
// 视图字段防御性归一（utils/settlement normalize*）。
// ============================================

export interface MallSettlementBatchListQuery {
	/** 批次状态筛选：DRAFT / INVOICED / EXECUTING / SETTLED / ...；空串=全部 */
	status?: string;
	page?: number;
	pageSize?: number;
}

export interface MallSettlementInvoiceInput {
	invoiceNo: string;
	/** 价税合计（分） */
	invoiceAmountFen: number;
	/** ISO 时间字符串（YYYY-MM-DD 经 dateInputToIso 转换） */
	invoicedAt: string;
	invoiceRemark?: string;
	invoiceImageUrls: string[];
}

/** 批次列表 + 汇总（待结/已结金额与待结订单数） */
export async function mallGetSettlementBatches(
	params: MallSettlementBatchListQuery = {}
): Promise<SettlementBatchListResult> {
	const qs: string[] = [];
	if (params.status) qs.push(`status=${encodeURIComponent(params.status)}`);
	if (params.page && params.page > 0) qs.push(`page=${Math.floor(params.page)}`);
	if (params.pageSize && params.pageSize > 0) {
		qs.push(`pageSize=${Math.floor(params.pageSize)}`);
	}
	const query = qs.length ? `?${qs.join("&")}` : "";
	const raw = await mallRequest(
		`/api/staff/settlement/batches${query}`,
		undefined,
		true,
		"GET"
	);
	return normalizeSettlementBatchList(unwrapMallBody(raw));
}

// ============================================
// 订单级分账明细列表（item 176，B 方案）
// 契约（meiliclub，与批次接口同一 StaffJwtGuard）：
//   GET /api/staff/settlement/ledgers?status=ALL|PENDING|IN_BATCH|SETTLED&page=&pageSize=
//        → { list: item[], total, page, pageSize, summary }
//   item = MallStaffProfitSharingLedgerDetail + shareBatchId: string | null
//   summary 同批次列表 summary。
// 响应经 TransformInterceptor 包 { success, data }，统一 unwrapMallBody 拆包。
// ============================================

export type MallSettlementLedgerStatus = "ALL" | "PENDING" | "IN_BATCH" | "SETTLED";

export interface MallSettlementLedgerListQuery {
	/** 状态筛选：ALL / PENDING / IN_BATCH / SETTLED；缺省 ALL */
	status?: MallSettlementLedgerStatus | string;
	page?: number;
	pageSize?: number;
}

/** 订单级分账明细列表 + 汇总（待结/在批/已结金额与待结订单数） */
export async function mallGetSettlementLedgers(
	params: MallSettlementLedgerListQuery = {}
): Promise<SettlementLedgerListResult> {
	const qs: string[] = [];
	const status = String(params.status || "ALL").toUpperCase();
	qs.push(`status=${encodeURIComponent(status || "ALL")}`);
	if (params.page && params.page > 0) qs.push(`page=${Math.floor(params.page)}`);
	if (params.pageSize && params.pageSize > 0) {
		qs.push(`pageSize=${Math.floor(params.pageSize)}`);
	}
	const query = `?${qs.join("&")}`;
	const raw = await mallRequest(
		`/api/staff/settlement/ledgers${query}`,
		undefined,
		true,
		"GET"
	);
	return normalizeSettlementLedgerList(unwrapMallBody(raw));
}

/** 批次详情（含份额明细列表） */
export async function mallGetSettlementBatch(id: string): Promise<SettlementBatchDetail> {
	const raw = await mallRequest(
		`/api/staff/settlement/batches/${encodeURIComponent(id)}`,
		undefined,
		true,
		"GET"
	);
	return normalizeSettlementBatchDetail(unwrapMallBody(raw));
}

/** 提交批次发票（仅 DEALER/STORE 本人范围且 status=DRAFT）；返回更新后的批次 */
export async function mallSubmitSettlementBatchInvoice(
	id: string,
	input: MallSettlementInvoiceInput
): Promise<SettlementBatchView> {
	const payload: Record<string, any> = {
		invoiceNo: String(input.invoiceNo || "").trim(),
		invoiceAmountFen: Number(input.invoiceAmountFen) || 0,
		invoicedAt: input.invoicedAt,
		invoiceImageUrls: Array.isArray(input.invoiceImageUrls) ? input.invoiceImageUrls : [],
	};
	if (input.invoiceRemark && String(input.invoiceRemark).trim()) {
		payload.invoiceRemark = String(input.invoiceRemark).trim();
	}
	const raw = await mallRequest(
		`/api/staff/settlement/batches/${encodeURIComponent(id)}/invoice`,
		payload,
		true,
		"POST"
	);
	const body = unwrapMallBody<any>(raw);
	const batch = body?.batch ?? body;
	return normalizeSettlementBatch(batch);
}

/**
 * 发票图片上传：uni.uploadFile 直传 /api/staff/settlement/invoice-media
 * （FileInterceptor 'file'，5MB 内 jpg/png/webp，魔数校验）。
 * 响应 { success, data: { url } }；401/403 清会话重签重试一次。
 * onProgress 回调上传百分比（0–100）。
 */
export async function mallUploadSettlementInvoiceMedia(
	filePath: string,
	onProgress?: (percent: number) => void,
	_retry = true
): Promise<{ url: string }> {
	// 体验模式：没有真实上传服务，直接用本地临时路径当预览地址
	if (isExperienceActive()) {
		try {
			onProgress?.(100);
		} catch (e) {
			// ignore
		}
		return { url: filePath };
	}
	let session: MallSession;
	try {
		session = await ensureMallSession();
	} catch (e: any) {
		throw new MallApiError("服务暂不可用,请稍后再试", 0, "MALL_SESSION_UNAVAILABLE");
	}
	const url = `${session.mallBaseUrl.replace(/\/+$/, "")}/api/staff/settlement/invoice-media`;
	return new Promise((resolve, reject) => {
		const task: any = uni.uploadFile({
			url,
			filePath,
			name: "file",
			header: {
				Authorization: `Bearer ${session.mallToken}`,
				"x-anon-id": getOrCreateAnonId(),
			},
			timeout: 30000,
			success: (res: any) => {
				if (res.statusCode === 401 || res.statusCode === 403) {
					if (_retry) {
						clearMallSession();
						mallUploadSettlementInvoiceMedia(filePath, onProgress, false).then(
							resolve,
							reject
						);
					} else {
						reject(
							new MallApiError("登录已过期,请重新进入", res.statusCode, "STAFF_SESSION_EXPIRED")
						);
					}
					return;
				}
				let body: any = null;
				try {
					body = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
				} catch (e) {
					// 非 JSON 响应按失败处理
				}
				if (res.statusCode < 200 || res.statusCode >= 300) {
					reject(
						new MallApiError(
							body?.message || `上传失败(HTTP ${res.statusCode})`,
							res.statusCode,
							body?.errorCode || ""
						)
					);
					return;
				}
				const data = body && body.success ? body.data : body;
				const fileUrl = data?.url || data?.data?.url || "";
				if (!fileUrl) {
					reject(new MallApiError("上传响应缺少文件地址", res.statusCode, "BAD_RESPONSE"));
					return;
				}
				resolve({ url: String(fileUrl) });
			},
			fail: (err: any) =>
				reject(
					new MallApiError(
						err?.errMsg?.includes("timeout") ? "上传超时,请重试" : "上传失败,请重试",
						0,
						"NETWORK_ERROR"
					)
				),
		});
		if (task && typeof task.onProgressUpdate === "function") {
			task.onProgressUpdate((res: any) => {
				try {
					const pct = Math.max(0, Math.min(100, Math.round(Number(res?.progress) || 0)));
					onProgress?.(pct);
				} catch (e) {
					// ignore
				}
			});
		}
	});
}

// ============================================
// 口述业绩草稿(M4-C):POST /api/staff/performance/draft
// 商城侧只出草稿不落库;草稿字段对齐 mono 提交契约(码必填,产品/笔数/顾客为
// 展示核对字段,提交走 mono staffAddPerformance)。语音不可用/AI 未启用时
// 返回 degraded=true + issues,页面手动填写兜底,页面不依赖语音。
// ============================================

export interface MallPerformanceDraft {
	draft: {
		codeValue: string | null;
		productName: string | null;
		quantity: number | null;
		customerName: string | null;
		note: string | null;
	};
	missing: string[];
	issues: string[];
	degraded: boolean;
}

/** 口述文本 → 业绩登记草稿(商城会话;页面已扫/预填的码经 code 带给商城做一致性提示) */
export async function mallPerformanceDraft(input: {
	text: string;
	code?: string;
	productName?: string;
}): Promise<MallPerformanceDraft> {
	const raw = await mallRequest("/api/staff/performance/draft", input, true, "POST");
	return unwrapMallBody<MallPerformanceDraft>(raw);
}

/** 员工票换会话时附带的身份，不额外发请求。 */
export async function mallStaffIdentity() {
	const session = await ensureMallSession();
	return session.staff || {};
}

/** 扫顾客券码后查订单摘要；token 是 QR 原文 `${orderNo}.${hmac}`。 */
export async function mallStaffOrderByCode(token: string): Promise<MallStaffOrder> {
	const raw = await mallRequest(
		`/api/staff/orders/by-code/${encodeURIComponent(token)}`,
		undefined,
		true,
		"GET"
	);
	return { ...normalizeOrder(raw), token };
}

/** 确认核销；商城 strict zod 只接受空对象。 */
export async function mallStaffFulfillOrder(orderId: string): Promise<MallStaffFulfillResult> {
	const raw = await mallRequest(
		`/api/staff/orders/${encodeURIComponent(orderId)}/fulfill`,
		{},
		true,
		"POST"
	);
	const body = unwrapMallBody<any>(raw) || {};
	return {
		...normalizeOrder(body),
		orderStatus: "COMPLETED",
		couponStatus: "REDEEMED",
		settlement: body.settlement
			? {
					id: text(body.settlement.id, ""),
					amountFen: Number(body.settlement.amountFen) || 0,
					status: text(body.settlement.status, ""),
				}
			: null,
		idempotent: body.idempotent === true,
	};
}

// ============================================
// M5-T 任务汇总 + 分页
// 契约按 meiliclub main（M5-T @e05ae0e0 实装）对齐：
//   GET /api/staff/stats
//     → { summary:{ type:'self'|'people', title, done?, total?, foot?,
//                  rows?:[{ name, sub, todo, done, pct }] },
//         monthly:{ todayTasks, completedTasks, pendingTasks, monthlyTasks } }
//       SELF=个人型；STORE=个人型+按员工 rows（本店）；DEALER/HQ=门店聚合 rows
//   GET /api/staff/tasks?status=&limit=（limit 1-100，默认 50；strict zod，
//       无 page/pageSize）→ 裸数组（无 total）。前端用「累计 limit 重取」模拟加载更多。
// ============================================

export interface MallStaffStatsRow {
	name: string;
	sub: string;
	todo: number;
	/** 已完成数（契约字段）；mock 先例的逾期数放在 od。 */
	done: number | null;
	od: number | null;
	pct: number | null;
}

export interface MallStaffStatsSummary {
	type: "self" | "people" | string;
	title: string;
	done: number | null;
	total: number | null;
	foot: string;
	rows: MallStaffStatsRow[];
}

export interface MallStaffStatsMonthly {
	todayTasks: number | null;
	completedTasks: number | null;
	pendingTasks: number | null;
	monthlyTasks: number | null;
}

export interface MallStaffStats {
	summary: MallStaffStatsSummary;
	monthly: MallStaffStatsMonthly;
}

/** 可选数字：缺失/非法返回 null，调用方自行决定兜底值。 */
function numOf(value: any): number | null {
	if (value === undefined || value === null || value === "") return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}

/** 仅接受字符串，避免把对象字段 JSON 串进文案。 */
function softText(value: any): string {
	return typeof value === "string" ? value.trim() : "";
}

function normalizeStatsRow(raw: any): MallStaffStatsRow | null {
	if (!raw || typeof raw !== "object") return null;
	const name = text(pickFirst(raw.name, raw.title, ""));
	if (!name) return null;
	return {
		name,
		sub: softText(pickFirst(raw.sub, raw.subtitle, raw.desc, raw.description)),
		todo: numOf(raw.todo) ?? 0,
		done: numOf(pickFirst(raw.done, raw.completed, raw.finished)),
		od: numOf(pickFirst(raw.od, raw.overdue, raw.overdueCount)),
		pct: numOf(pickFirst(raw.pct, raw.percent, raw.completion)),
	};
}

function normalizeStats(raw: any): MallStaffStats {
	const body = unwrapMallBody<any>(raw) || {};
	const sRaw =
		body.summary && typeof body.summary === "object" ? body.summary : { rows: body.rows };
	const rows = arrayFrom(pickFirst(sRaw.rows, sRaw.people, []))
		.map(normalizeStatsRow)
		.filter((r: MallStaffStatsRow | null): r is MallStaffStatsRow => !!r)
		.slice(0, 20);
	const isPeople = rows.length > 0;
	const mRaw = body.monthly && typeof body.monthly === "object" ? body.monthly : {};
	return {
		summary: {
			type: text(pickFirst(sRaw.type, isPeople ? "people" : "self"), isPeople ? "people" : "self"),
			title: text(
				pickFirst(sRaw.title, isPeople ? "按人员汇总" : "我的任务"),
				isPeople ? "按人员汇总" : "我的任务"
			),
			done: numOf(pickFirst(sRaw.done, sRaw.completed)),
			total: numOf(sRaw.total),
			foot: softText(pickFirst(sRaw.foot, sRaw.note)),
			rows,
		},
		monthly: {
			todayTasks: numOf(pickFirst(mRaw.todayTasks, mRaw.today)),
			completedTasks: numOf(pickFirst(mRaw.completedTasks, mRaw.completed, mRaw.doneTasks)),
			pendingTasks: numOf(pickFirst(mRaw.pendingTasks, mRaw.pending, mRaw.todoTasks)),
			monthlyTasks: numOf(pickFirst(mRaw.monthlyTasks, mRaw.monthTasks, mRaw.totalTasks)),
		},
	};
}

/** 任务汇总（self=本人视角 / people=店长看员工、经销商看门店）+ 我的页月度四格。 */
export async function mallStaffStats(): Promise<MallStaffStats> {
	const raw = await mallRequest("/api/staff/stats", undefined, true, "GET");
	return normalizeStats(raw);
}

/** 任务列表（契约：status + limit 1-100；响应为裸数组，无 total）。 */
export async function mallStaffTasksLimit(
	status: MallStaffTaskStatus,
	limit: number
): Promise<MallStaffTask[]> {
	const params: string[] = [`limit=${Math.min(Math.max(Math.floor(limit) || 20, 1), 100)}`];
	if (status) {
		params.unshift(`status=${encodeURIComponent(status)}`);
	}
	const raw = await mallRequest(`/api/staff/tasks?${params.join("&")}`, undefined, true, "GET");
	return arrayFrom(unwrapMallBody<any>(raw))
		.map((t) => normalizeTask(t))
		.filter((t): t is MallStaffTask => !!t);
}

// ============================================
// M5-N1 资讯（总部资讯对员工可见）
// 契约按 M5 方案 §五.5.2/§5.4 替身开发：
//   GET  /api/staff/info?category=&page=&pageSize=
//     → 行 { id,title,summary,coverImage,category,isPinned,viewCount,
//            publishedAt,unread,commentsCount,aiOneLine }，置顶优先；
//       响应若带聚合 categories 则用于分类 chips，缺失由前端从条目聚合兜底
//   GET  /api/staff/info/unread-count → { count }
//   POST /api/staff/info/:id/read（进详情标已读，幂等）
//   POST /api/staff/info/read-all
//   GET  /api/staff/info/:id → 详情（content 为富文本 HTML，N1 阶段 comments 为空数组）
// ============================================

export interface MallStaffInfoItem {
	id: string;
	title: string;
	summary: string;
	coverImage: string | null;
	category: string;
	isPinned: boolean;
	viewCount: number;
	publishedAt: string;
	unread: boolean;
	commentsCount: number;
	aiOneLine: string;
}

export interface MallStaffInfoPage {
	items: MallStaffInfoItem[];
	total: number;
	/** 服务端聚合的分类；空数组表示未提供，由前端从条目聚合。 */
	categories: string[];
}

export interface MallStaffInfoComment {
	id: string;
	name: string;
	role: string;
	store: string;
	time: string;
	text: string;
	likes: number;
	/** 总部官方回复（ADMIN_OFFICIAL 行，金标头像展示） */
	official: boolean;
	/** 本员工已赞标（M5-N2；详情响应带，点赞开关后联动） */
	myLiked: boolean;
}

/** AI 总结产物（M5-N2）：三要点 + 「和你有关」一句话 */
export interface MallStaffInfoAiSummary {
	points: string[];
	takeaway: string;
	generatedAt: string;
}

export interface MallStaffInfoDetail {
	id: string;
	title: string;
	summary: string;
	coverImage: string;
	category: string;
	source: string;
	/** 富文本 HTML 正文（Quill）；空串时页面回退展示摘要。 */
	content: string;
	viewCount: number;
	publishedAt: string;
	comments: MallStaffInfoComment[];
	/** AI 总结缓存；null = 未生成（页面懒调 summary 端点） */
	aiSummary: MallStaffInfoAiSummary | null;
}

function normalizeInfoItem(raw: any): MallStaffInfoItem | null {
	if (!raw || typeof raw !== "object") return null;
	const id = text(pickFirst(raw.id, raw.articleId, raw._id, ""));
	if (!id) return null;
	return {
		id,
		title: text(pickFirst(raw.title, "未命名资讯"), "未命名资讯"),
		summary: softText(pickFirst(raw.summary, raw.digest, raw.excerpt)),
		coverImage: softText(pickFirst(raw.coverImage, raw.cover, raw.thumbnail, raw.image)),
		category: softText(pickFirst(raw.category, raw.cat)),
		isPinned: raw.isPinned === true || raw.pinned === true || raw.top === true,
		viewCount: numOf(pickFirst(raw.viewCount, raw.reads, raw.views)) ?? 0,
		publishedAt: text(pickFirst(raw.publishedAt, raw.publishAt, raw.published, raw.createdAt, "")),
		unread: raw.unread === true || raw.isUnread === true,
		commentsCount: numOf(pickFirst(raw.commentsCount, raw.commentCount)) ?? 0,
		aiOneLine: softText(pickFirst(raw.aiOneLine, raw.aiOneSentence, raw.aiLine)),
	};
}

/** 员工端资讯列表（audience=STAFF/BOTH + 已发布，置顶优先）。 */
export async function mallStaffInfoList(
	category = "",
	page = 1,
	pageSize = 20
): Promise<MallStaffInfoPage> {
	const params: string[] = [`page=${page}`, `pageSize=${pageSize}`];
	if (category) {
		params.unshift(`category=${encodeURIComponent(category)}`);
	}
	const raw = await mallRequest(`/api/staff/info?${params.join("&")}`, undefined, true, "GET");
	// 实测外壳为平铺：{success, data:[行数组], total, page, pageSize, totalPages}——
	// total 在外壳顶层，剥 data 后只剩行数组，故从原响应与拆包结果两处取。
	const envelope = raw && typeof raw === "object" ? raw : {};
	const body = unwrapMallBody<any>(raw) || {};
	const items = arrayFrom(body)
		.map(normalizeInfoItem)
		.filter((item): item is MallStaffInfoItem => !!item);
	const serverCats = arrayFrom(pickFirst(body.categories, body.categoryList, body.catList, []))
		.map((c: any) => (typeof c === "string" ? c : text(pickFirst(c?.name, c?.category, c?.value, ""))))
		.map((c: string) => c.trim())
		.filter(Boolean);
	return {
		items,
		total: numOf(pickFirst(envelope.total, body.total, body.count)) ?? items.length,
		categories: Array.from(new Set(serverCats)),
	};
}

/** 资讯未读数（角标 + 简报卡）；裸数字响应也兼容。 */
export async function mallStaffInfoUnreadCount(): Promise<number> {
	const raw = await mallRequest("/api/staff/info/unread-count", undefined, true, "GET");
	const body = unwrapMallBody<any>(raw);
	const n = numOf(pickFirst(
		body && typeof body === "object" ? pickFirst(body.count, body.unread, body.unreadCount) : body,
		0
	));
	return n && n > 0 ? Math.floor(n) : 0;
}

/** 进详情标已读（幂等 upsert）。 */
export async function mallStaffInfoRead(id: string): Promise<void> {
	await mallRequest(`/api/staff/info/${encodeURIComponent(id)}/read`, {}, true, "POST");
}

/** 全部已读。 */
export async function mallStaffInfoReadAll(): Promise<void> {
	await mallRequest("/api/staff/info/read-all", {}, true, "POST");
}

function normalizeInfoComment(raw: any): MallStaffInfoComment | null {
	if (!raw || typeof raw !== "object") return null;
	const content = softText(pickFirst(raw.content, raw.text));
	if (!content) return null;
	return {
		id: text(pickFirst(raw.id, raw.commentId, "")),
		name: text(pickFirst(raw.authorName, raw.name, "员工"), "员工"),
		role: softText(pickFirst(raw.authorRole, raw.role)),
		store: softText(pickFirst(raw.storeName, raw.store)),
		time: text(pickFirst(raw.createdAt, raw.time, "")),
		text: content,
		likes: numOf(pickFirst(raw.likesCount, raw.likes)) ?? 0,
		official: raw.authorType === "ADMIN_OFFICIAL" || raw.official === true || raw.hq === true,
		myLiked: raw.myLiked === true,
	};
}

// ============================================
// M5-M1/M2 营销派发与一键成稿
// 契约按 meiliclub main（M5-M1 @18f4cc5 实装；M5-M2 契约替身）：
//   GET  /api/staff/content?filter=all|pending|published&page=&pageSize=
//     → { items:[{id,title,brief,channel,contentType,dispatchedAt,
//          receiptStatus,publishedPlatforms,publishedAt}],
//         total,page,pageSize,totalPages,meta:{dispatched,pending,published} }
//       （服务端返回无 data 键，TransformInterceptor 整体包进 envelope.data；
//         total 从拆包体读、envelope 顶层兜底——两处取值照资讯列表先例）
//   GET  /api/staff/content/:id → 概要+compliance+assets+我的回执（首次访问建 ALLOCATED）
//   POST /api/staff/content/:id/publish {platform} → {status,publishedPlatforms,publishedAt,taskCreated}
//     （platform 是 wire 枚举 WECOM_MOMENT|XIAOHONGSHU|DOUYIN；同平台幂等，换平台第二条任务）
//   POST /api/staff/content/:id/remix {platform, refresh?}
//     → {platform,cached,fixed,content}（M5-M2 已实装 PR #12：platform 是前端键 fx|xhs|dy，
//       content 为按平台键 map 只含所请求平台；422=违禁词改写后仍命中，503=成稿服务不可用）
// 前端平台键统一 fx|xhs|dy：publish 走 wire 枚举换算，remix 直用前端键。
// ============================================

/** 前端平台键（页面/路由用），与 mock/demo 层一致 */
export type MallContentPlatform = "fx" | "xhs" | "dy";

/** 前端平台键 → meiliclub wire 枚举（publish/remix 的 zod strict 只认后者） */
const CONTENT_PLATFORM_WIRE: Record<MallContentPlatform, string> = {
	fx: "WECOM_MOMENT",
	xhs: "XIAOHONGSHU",
	dy: "DOUYIN",
};

/** wire 枚举/别名 → 前端平台键；不认识返回 null */
function platformFromWire(value: any): MallContentPlatform | null {
	const key = text(value).toUpperCase();
	if (!key) return null;
	if (key === "FX" || key.includes("MOMENT")) return "fx";
	if (key === "XHS" || key.includes("XIAOHONGSHU")) return "xhs";
	if (key === "DY" || key === "XDY" || key.includes("DOUYIN") || key.includes("TIKTOK")) return "dy";
	return null;
}

export interface MallStaffContentItem {
	id: string;
	title: string;
	brief: string;
	channel: string;
	contentType: string;
	dispatchedAt: string;
	/** 我的回执状态："" | ALLOCATED（已派达）| REMIXED（已成稿）| PUBLISHED（已发布） */
	receiptStatus: string;
	/** 我已回填发布的平台（前端键） */
	publishedPlatforms: MallContentPlatform[];
	publishedAt: string;
}

export interface MallStaffContentMeta {
	dispatched: number;
	pending: number;
	published: number;
}

export interface MallStaffContentPage {
	items: MallStaffContentItem[];
	total: number;
	meta: MallStaffContentMeta;
}

export interface MallStaffContentAsset {
	id: string;
	type: string;
	caption: string;
	url: string;
}

export interface MallStaffContentReceipt {
	status: string;
	publishedPlatforms: MallContentPlatform[];
	publishedAt: string;
}

export interface MallStaffContentDetail {
	id: string;
	title: string;
	brief: string;
	channel: string;
	contentType: string;
	status: string;
	/** 总部合规提示（字符串型才有意义；对象/空归一为 ""） */
	compliance: string;
	assets: MallStaffContentAsset[];
	dispatchedAt: string;
	receipt: MallStaffContentReceipt;
}

/** 朋友圈成稿：文案 + 配图建议 + 提示 */
export interface MallStaffContentRemixFx {
	text: string;
	/** 配图建议：URL 直接展示，非 URL 文本按槽位说明展示 */
	images: string[];
	hint: string;
}

/** 小红书成稿：3 候选标题 + 正文 + 标签 + 配图建议 */
export interface MallStaffContentRemixXhs {
	titles: string[];
	body: string;
	tags: string[];
	images: string[];
	hint: string;
}

/** 抖音成稿：钩子 + 分镜表[时间段,画面,台词] + 拍摄提示 + 标签 */
export interface MallStaffContentRemixDy {
	hook: string;
	shots: [string, string, string][];
	tags: string[];
	tip: string;
}

export interface MallStaffContentRemix {
	platform: MallContentPlatform;
	/** true=服务端缓存直出（未重调模型） */
	cached: boolean;
	/** 合规提示文案；空串=无提示 */
	fixed: string;
	fx: MallStaffContentRemixFx | null;
	xhs: MallStaffContentRemixXhs | null;
	dy: MallStaffContentRemixDy | null;
}

export interface MallStaffContentPublishResult {
	status: string;
	publishedPlatforms: MallContentPlatform[];
	publishedAt: string;
	/** 本次回填是否新建了看板任务（同平台重放为 false） */
	taskCreated: boolean;
}

/** 平台显示名（产线页面用；demo 层的 PLATFORMS 只在 MOCK 分支使用） */
export const MALL_CONTENT_PLATFORM_LABELS: Record<MallContentPlatform, string> = {
	fx: "朋友圈",
	xhs: "小红书",
	dy: "抖音",
};

/** 回执状态显示名（与 meiliclub STAFF_CONTENT_RECEIPT_STATUS_LABELS 对齐） */
export const MALL_RECEIPT_STATUS_LABELS: Record<string, string> = {
	ALLOCATED: "已派达",
	REMIXED: "已成稿",
	PUBLISHED: "已发布",
};

/** 平台列表按钮文案 */
export const MALL_CONTENT_PLATFORM_ACTIONS: Record<MallContentPlatform, string> = {
	fx: "一键朋友圈",
	xhs: "一键小红书",
	dy: "一键抖音",
};

/**
 * 配图建议归一：字符串数组原样保留（URL 或槽位说明）；
 * 数字（mock 先例的「张数」形态）展开成「配图 N」槽位。
 */
function imageSlots(value: any): string[] {
	if (typeof value === "number" && Number.isFinite(value) && value > 0) {
		return Array.from({ length: Math.min(Math.floor(value), 9) }, (_, i) => `配图 ${i + 1}`);
	}
	return stringsFrom(value);
}

function normalizeContentPlatforms(value: any): MallContentPlatform[] {
	const out: MallContentPlatform[] = [];
	for (const raw of arrayFrom(value)) {
		const key = typeof raw === "string" ? raw : text(pickFirst(raw?.platform, raw?.key, raw?.code));
		const p = platformFromWire(key);
		if (p && !out.includes(p)) out.push(p);
	}
	return out;
}

function normalizeContentItem(raw: any): MallStaffContentItem | null {
	if (!raw || typeof raw !== "object") return null;
	const id = text(pickFirst(raw.id, raw.contentTaskId, raw._id, ""));
	if (!id) return null;
	return {
		id,
		title: text(pickFirst(raw.title, "未命名内容"), "未命名内容"),
		brief: softText(pickFirst(raw.brief, raw.summary, raw.digest)),
		channel: softText(pickFirst(raw.channel)),
		contentType: softText(pickFirst(raw.contentType, raw.type)),
		dispatchedAt: text(pickFirst(raw.dispatchedAt, raw.staffDispatchedAt, "")),
		receiptStatus: softText(pickFirst(raw.receiptStatus, raw.myReceiptStatus)).toUpperCase(),
		publishedPlatforms: normalizeContentPlatforms(
			pickFirst(raw.publishedPlatforms, raw.myPublishedPlatforms)
		),
		publishedAt: text(pickFirst(raw.publishedAt, "")),
	};
}

function normalizeContentMeta(raw: any): MallStaffContentMeta {
	const body = raw && typeof raw === "object" ? raw : {};
	return {
		dispatched: numOf(pickFirst(body.dispatched, body.dispatchedCount, body.totalCount)) ?? 0,
		pending: numOf(pickFirst(body.pending, body.pendingCount)) ?? 0,
		published: numOf(pickFirst(body.published, body.publishedCount)) ?? 0,
	};
}

/** 营销内容列表（范围匹配 + 我的回执 + 统计三指标）。 */
export async function mallStaffContentList(
	filter: "all" | "pending" | "published" = "all",
	page = 1,
	pageSize = 20
): Promise<MallStaffContentPage> {
	const params: string[] = [
		`filter=${encodeURIComponent(filter)}`,
		`page=${Math.max(Math.floor(page) || 1, 1)}`,
		`pageSize=${Math.min(Math.max(Math.floor(pageSize) || 20, 1), 50)}`
	];
	const raw = await mallRequest(`/api/staff/content?${params.join("&")}`, undefined, true, "GET");
	// 实测外壳：整体（含 meta）被包进 envelope.data；total 优先拆包体、envelope 顶层兜底
	const envelope = raw && typeof raw === "object" ? raw : {};
	const body = unwrapMallBody<any>(raw) || {};
	const items = arrayFrom(pickFirst(body.items, body.list, body.rows))
		.map(normalizeContentItem)
		.filter((it): it is MallStaffContentItem => !!it);
	return {
		items,
		total: numOf(pickFirst(body.total, envelope.total, body.count)) ?? items.length,
		meta: normalizeContentMeta(pickFirst(body.meta, envelope.meta, {})),
	};
}

function normalizeContentAsset(raw: any): MallStaffContentAsset | null {
	if (!raw || typeof raw !== "object") return null;
	const id = text(pickFirst(raw.id, ""));
	if (!id) return null;
	return {
		id,
		type: softText(pickFirst(raw.type)),
		caption: softText(pickFirst(raw.caption, raw.title, raw.name)),
		url: softText(pickFirst(raw.assetUrl, raw.url, raw.image)),
	};
}

function normalizeContentReceipt(raw: any): MallStaffContentReceipt {
	const body = raw && typeof raw === "object" ? raw : {};
	return {
		status: softText(pickFirst(body.status, "ALLOCATED")).toUpperCase() || "ALLOCATED",
		publishedPlatforms: normalizeContentPlatforms(body.publishedPlatforms),
		publishedAt: text(pickFirst(body.publishedAt, "")),
	};
}

/** 内容详情（概要+合规+素材+我的回执；首次访问服务端建 ALLOCATED）。 */
export async function mallStaffContentDetail(id: string): Promise<MallStaffContentDetail> {
	const raw = await mallRequest(
		`/api/staff/content/${encodeURIComponent(id)}`,
		undefined,
		true,
		"GET"
	);
	const body = unwrapMallBody<any>(raw) || {};
	const assets = arrayFrom(pickFirst(body.assets, body.materials, []))
		.map(normalizeContentAsset)
		.filter((a): a is MallStaffContentAsset => !!a);
	return {
		id: text(pickFirst(body.id, id), id) || id,
		title: text(pickFirst(body.title, "内容详情"), "内容详情"),
		brief: softText(pickFirst(body.brief, body.summary)),
		channel: softText(pickFirst(body.channel)),
		contentType: softText(pickFirst(body.contentType, body.type)),
		status: softText(pickFirst(body.status)).toUpperCase(),
		compliance: softText(pickFirst(body.compliance, body.complianceTip)),
		assets,
		dispatchedAt: text(pickFirst(body.dispatchedAt, body.staffDispatchedAt, "")),
		receipt: normalizeContentReceipt(body.receipt),
	};
}

/** 发布回填（员工在平台手动发布后的人工确认；同平台幂等）。 */
export async function mallStaffContentPublish(
	id: string,
	platform: MallContentPlatform
): Promise<MallStaffContentPublishResult> {
	const raw = await mallRequest(
		`/api/staff/content/${encodeURIComponent(id)}/publish`,
		{ platform: CONTENT_PLATFORM_WIRE[platform] || platform },
		true,
		"POST"
	);
	const body = unwrapMallBody<any>(raw) || {};
	return {
		status: softText(pickFirst(body.status, "PUBLISHED")).toUpperCase() || "PUBLISHED",
		publishedPlatforms: normalizeContentPlatforms(body.publishedPlatforms),
		publishedAt: text(pickFirst(body.publishedAt, "")),
		taskCreated: body.taskCreated === true,
	};
}

/** 按平台归一成稿正文（一次请求只回一个平台，按请求平台取字段，不靠键名嗅探）。 */
function normalizeRemixByPlatform(platform: MallContentPlatform, raw: any) {
	const body = raw && typeof raw === "object" ? raw : {};
	const tags = stringsFrom(pickFirst(body.tags, body.tagList, []))
		.map((t) => t.replace(/^#+/, "").trim())
		.filter(Boolean);
	if (platform === "fx") {
		return {
			fx: {
				text: softText(pickFirst(body.text, body.copy, body.content)),
				images: imageSlots(pickFirst(body.images, body.imageList, [])),
				hint: softText(pickFirst(body.hint, body.imageHint, body.tip)),
			} as MallStaffContentRemixFx,
			xhs: null,
			dy: null,
		};
	}
	if (platform === "xhs") {
		return {
			fx: null,
			xhs: {
				titles: stringsFrom(pickFirst(body.titles, body.titleOptions, body.titleList, [])),
				body: softText(pickFirst(body.body, body.content, body.text)),
				tags,
				images: imageSlots(pickFirst(body.images, body.imageList, [])),
				hint: softText(pickFirst(body.hint, body.imageHint, body.tip)),
			} as MallStaffContentRemixXhs,
			dy: null,
		};
	}
	const shots = arrayFrom(pickFirst(body.shots, body.storyboard, []))
		.map((s: any): [string, string, string] | null => {
			if (Array.isArray(s)) {
				return [text(s[0]), text(s[1]), text(s[2])];
			}
			if (s && typeof s === "object") {
				return [
					text(pickFirst(s.time, s.period, s.slot, s[0])),
					text(pickFirst(s.scene, s.visual, s.picture, s[1])),
					text(pickFirst(s.line, s.dialogue, s.lines, s[2])),
				];
			}
			return null;
		})
		.filter((s): s is [string, string, string] => !!s && !!(s[0] || s[1] || s[2]));
	return {
		fx: null,
		xhs: null,
		dy: {
			hook: softText(pickFirst(body.hook, body.opening)),
			shots,
			tags,
			tip: softText(pickFirst(body.tip, body.shootingTip, body.hint)),
		} as MallStaffContentRemixDy,
	};
}

/**
 * 一键成稿（M5-M2 已实装，meiliclub PR #12 @9bd028c）。refresh=true 强制重写；默认命中服务端缓存直出。
 * 契约：入参与响应 platform 都用前端键 fx|xhs|dy（与 publish 的 wire 枚举并存互不混用）；
 * content 是按平台键的 map、只含所请求平台；fixed=「已自动改掉 N 处不合规表述」（无命中 null）。
 * 422=违禁词改写后仍命中（页面提示人工修改）；503=场景关闭/LLM 缺失（页面降级「成稿即将上线」）。
 */
export async function mallStaffContentRemix(
	id: string,
	platform: MallContentPlatform,
	refresh = false
): Promise<MallStaffContentRemix> {
	const payload: Record<string, any> = { platform };
	if (refresh) payload.refresh = true;
	const raw = await mallRequest(
		`/api/staff/content/${encodeURIComponent(id)}/remix`,
		payload,
		true,
		"POST"
	);
	const data = unwrapMallBody<any>(raw) || {};
	// content 是 {[platform]: {...}} 平台键 map，只含所请求平台；旧替身形状（平铺）兜底
	const resolved =
		platformFromWire(pickFirst(data.platform, platform)) || (platform as MallContentPlatform);
	const contentMap = data.content && typeof data.content === "object" ? data.content : null;
	const contentRaw = contentMap
		? pickFirst(contentMap[resolved], contentMap[platform])
		: data.content !== undefined
			? data.content
			: data;
	return {
		platform: resolved,
		cached: data.cached === true,
		fixed: softText(pickFirst(data.fixed, data.complianceTip, data.notice)),
		...normalizeRemixByPlatform(resolved, contentRaw),
	};
}

/** AI 总结结构化解析：points 最多取 3 条（契约 points[3]），takeaway = 「和你有关」。 */
function normalizeInfoAiSummary(raw: any): MallStaffInfoAiSummary | null {
	if (!raw || typeof raw !== "object") return null;
	const points = stringsFrom(pickFirst(raw.points, raw.keyPoints, []))
		.map((p) => softText(p))
		.filter((p): p is string => !!p)
		.slice(0, 3);
	const takeaway = softText(pickFirst(raw.takeaway, raw.relevant, raw.forYou));
	if (!points.length && !takeaway) return null;
	return {
		points,
		takeaway,
		generatedAt: text(pickFirst(raw.generatedAt, raw.createdAt, "")),
	};
}

/** 资讯详情（content 富文本 HTML；comments 时间正序；aiSummary null 时页面懒调 summary 端点）。 */
export async function mallStaffInfoDetail(id: string): Promise<MallStaffInfoDetail> {
	const raw = await mallRequest(`/api/staff/info/${encodeURIComponent(id)}`, undefined, true, "GET");
	const body = unwrapMallBody<any>(raw) || {};
	// 兼容 { article: {...}, ... } 包壳
	const detailRaw =
		body.article && typeof body.article === "object" ? { ...body.article, ...body } : body;
	const comments = arrayFrom(pickFirst(detailRaw.comments, []))
		.map(normalizeInfoComment)
		.filter((c): c is MallStaffInfoComment => !!c);
	return {
		id: text(pickFirst(detailRaw.id, detailRaw.articleId, detailRaw._id, id), id) || id,
		title: text(pickFirst(detailRaw.title, "资讯详情"), "资讯详情"),
		summary: softText(pickFirst(detailRaw.summary, detailRaw.digest, detailRaw.excerpt)),
		coverImage: softText(pickFirst(detailRaw.coverImage, detailRaw.cover, detailRaw.thumbnail)),
		category: softText(pickFirst(detailRaw.category, detailRaw.cat)),
		source: softText(pickFirst(detailRaw.source, detailRaw.author, detailRaw.origin, detailRaw.from)),
		content: softText(pickFirst(detailRaw.content, detailRaw.html, detailRaw.contentHtml, detailRaw.body)),
		viewCount: numOf(pickFirst(detailRaw.viewCount, detailRaw.reads, detailRaw.views)) ?? 0,
		publishedAt: text(pickFirst(detailRaw.publishedAt, detailRaw.publishAt, detailRaw.published, detailRaw.createdAt, "")),
		comments,
		aiSummary: normalizeInfoAiSummary(detailRaw.aiSummary),
	};
}

// ============================================
// M5-N2 资讯互动（留言 / 点赞 / AI 总结）——契约按 meiliclub PR #11（main@9174825 实装）
// ============================================

/** AI 总结（POST /api/staff/info/:id/summary）。后端无缓存时现场生成；无 LLM key 时 503「总结暂不可用，以原文为准」。 */
export async function mallStaffInfoSummary(id: string): Promise<MallStaffInfoAiSummary | null> {
	const raw = await mallRequest(
		`/api/staff/info/${encodeURIComponent(id)}/summary`,
		{},
		true,
		"POST"
	);
	const body = unwrapMallBody<any>(raw) || {};
	// 兼容两种形状：{aiSummary:{...}, cached} 与直接 {...summary}
	const summaryRaw =
		body.aiSummary && typeof body.aiSummary === "object" ? body.aiSummary : body;
	return normalizeInfoAiSummary(summaryRaw);
}

/** 发留言（POST /api/staff/info/:id/comments {content}）。422=违禁词未过（message 带命中词，页面直显）。 */
export async function mallStaffInfoComment(id: string, content: string): Promise<MallStaffInfoComment> {
	const raw = await mallRequest(
		`/api/staff/info/${encodeURIComponent(id)}/comments`,
		{ content },
		true,
		"POST"
	);
	const body = unwrapMallBody<any>(raw) || {};
	const normalized = normalizeInfoComment(
		body.comment && typeof body.comment === "object" ? body.comment : body
	);
	if (!normalized) {
		// 回包形状异常时按已发送构造一行，保证列表能追加展示
		return {
			id: text(pickFirst(body.id, body.commentId, "")),
			name: "我",
			role: "",
			store: "",
			time: text(pickFirst(body.createdAt, "")),
			text: content,
			likes: 0,
			official: false,
			myLiked: false,
		};
	}
	return normalized;
}

/**
 * 评论点赞开关（POST /api/staff/comments/:id/like，幂等 toggle）。
 * 返回后端权威的 liked/likesCount；越权或评论不可见时 404「评论不存在」。
 */
export async function mallStaffCommentLike(
	commentId: string
): Promise<{ liked: boolean; likesCount: number }> {
	const raw = await mallRequest(
		`/api/staff/comments/${encodeURIComponent(commentId)}/like`,
		{},
		true,
		"POST"
	);
	const body = unwrapMallBody<any>(raw) || {};
	return {
		liked: body.liked === true,
		likesCount: numOf(pickFirst(body.likesCount, body.likes)) ?? 0,
	};
}

// ============================================
// M3-F 顾客视图（我的顾客）
// 契约按 m3-c worker spec（meiliclub M3-C 并行开发中，替身开发；联调挂账）：
//   GET  /api/staff/customers?search=&page=&pageSize=
//     → total 顶层（外壳形状照资讯列表先例）+ 行 { id, nickname, phoneMasked,
//        levelName|null, pointsBalance, boundStoreName|null,
//        boundBeauticianName|null, lastOrderAt|null }
//     search 按昵称/手机号后 4 位
//   GET  /api/staff/customers/:id
//     → { profile, recentOrders[], coupons[], skinSummary|null, memories[],
//         tasks[], itemcode[]|null, contactLinked }（分区渲染；itemcode null 整区隐藏）
//   GET  /api/staff/customers/:id/phone → { phone }
//     （真号仅此一处返回；列表/详情一律打码，拨号必须走本接口）
//   POST /api/staff/customers/:id/memories { type, subject?, content }
//     → 手写直落库（sourceType=STAFFAPP）；响应可带敏感类提示字段，
//       过敏/健康类由页面在提交前二次确认（UI 弹窗先于请求）
// 记忆 type 用 meiliclub ContactMemoryType 六类枚举；status=NEEDS_REVIEW
// 视为 AI 待确认记忆，前端显示状态标。
// ============================================

/** 顾客列表行（手机号一律打码形态；真号只从 mallStaffCustomerPhone 取） */
export interface MallStaffCustomer {
	id: string;
	nickname: string;
	phoneMasked: string;
	levelName: string | null;
	pointsBalance: number | null;
	boundStoreName: string | null;
	boundBeauticianName: string | null;
	lastOrderAt: string | null;
}

export interface MallStaffCustomerPage {
	items: MallStaffCustomer[];
	total: number;
}

/** 近期订单行（金额为分，展示层转元） */
export interface MallStaffCustomerOrder {
	id: string;
	orderNo: string;
	statusLabel: string;
	paidFen: number | null;
	createdAt: string;
	itemSummary: string;
}

export interface MallStaffCustomerCoupon {
	title: string;
	statusLabel: string;
	storeName: string | null;
	redeemedAt: string | null;
}

/** 测肤摘要卡（契约绝不含 photoUrl，前端也不读任何照片字段） */
export interface MallStaffCustomerSkinSummary {
	reportDate: string;
	skinType: string;
	concerns: string[];
	summary: string;
}

export interface MallStaffCustomerMemory {
	id: string;
	type: string;
	subject: string;
	content: string;
	sourceType: string;
	/** ACTIVE=已确认；NEEDS_REVIEW=AI 待确认（显示状态标） */
	status: string;
	createdAt: string;
}

/** 任务历史行（详情页只读列表） */
export interface MallStaffCustomerTaskRef {
	id: string;
	taskType: string;
	title: string;
	status: string;
	createdAt: string;
}

/** 一物一码码记录行；null=无记录（分区隐藏），[] =有分区无行 */
export interface MallStaffCustomerItemcode {
	kind: string;
	soldAt: string;
	productName: string;
	dealerName: string;
}

export interface MallStaffCustomerDetail {
	profile: MallStaffCustomer & { boundAt: string | null };
	recentOrders: MallStaffCustomerOrder[];
	coupons: MallStaffCustomerCoupon[];
	skinSummary: MallStaffCustomerSkinSummary | null;
	memories: MallStaffCustomerMemory[];
	tasks: MallStaffCustomerTaskRef[];
	itemcode: MallStaffCustomerItemcode[] | null;
	contactLinked: boolean;
	/** 顾客企微外部联系人 external_userid；null=未关联企微（不显示「去会话」） */
	externalUserId: string | null;
}

/** 写记忆表单的 type 选项（value=meiliclub ContactMemoryType 枚举）。
 *  sensitive=true 的类型（过敏/健康类）提交前必须二次确认（方案 §七.8）。 */
export interface MallMemoryTypeOption {
	value: string;
	label: string;
	sensitive: boolean;
}

/** 敏感类内容关键词：所选 type 非敏感但内容涉过敏/健康/用药时同样弹确认 */
export const MALL_MEMORY_SENSITIVE_PATTERN = /过敏|健康|疾病|用药|忌口|孕妇|妊娠/;

export const MALL_MEMORY_TYPE_OPTIONS: MallMemoryTypeOption[] = [
	{ value: "PREFERENCE", label: "偏好", sensitive: false },
	{ value: "TABOO", label: "过敏/禁忌", sensitive: true },
	{ value: "CYCLE", label: "复购周期", sensitive: false },
	{ value: "HISTORY", label: "购买历史", sensitive: false },
	{ value: "CONTEXT", label: "背景", sensitive: false },
	{ value: "AUTHORIZATION", label: "授权", sensitive: false },
];

/** 记忆类型显示名；未知枚举原样返回（后端扩类时不至于显示成空） */
export function mallMemoryTypeLabel(type: string): string {
	const hit = MALL_MEMORY_TYPE_OPTIONS.find((t) => t.value === type);
	return hit ? hit.label : type || "";
}

/** 所选类型或内容是否涉敏感（过敏/健康），提交前需弹窗确认 */
export function mallMemoryNeedsConfirm(type: string, content: string): boolean {
	const opt = MALL_MEMORY_TYPE_OPTIONS.find((t) => t.value === type);
	if (opt?.sensitive) return true;
	return MALL_MEMORY_SENSITIVE_PATTERN.test(content || "");
}

/** 可空文本字段：缺失/空串归一为 null（「无此数据」与「空态展示」分离） */
function nullableText(value: any): string | null {
	if (value === null || value === undefined) return null;
	const s = typeof value === "string" ? value.trim() : String(value);
	return s ? s : null;
}

function normalizeCustomer(raw: any): MallStaffCustomer | null {
	if (!raw || typeof raw !== "object") return null;
	const id = text(pickFirst(raw.id, raw.userId, raw.customerId, raw._id, ""));
	if (!id) return null;
	return {
		id,
		nickname: text(pickFirst(raw.nickname, raw.name, raw.customerName, "未命名顾客"), "未命名顾客"),
		phoneMasked: softText(pickFirst(raw.phoneMasked, raw.maskedPhone, raw.phoneMask)),
		levelName: nullableText(pickFirst(raw.levelName, raw.level, raw.memberLevelName)),
		pointsBalance: numOf(raw.pointsBalance),
		boundStoreName: nullableText(pickFirst(raw.boundStoreName, raw.storeName)),
		boundBeauticianName: nullableText(pickFirst(raw.boundBeauticianName, raw.beauticianName)),
		lastOrderAt: nullableText(pickFirst(raw.lastOrderAt, raw.lastOrderTime, raw.lastInteractionAt)),
	};
}

function normalizeCustomerOrder(raw: any): MallStaffCustomerOrder | null {
	if (!raw || typeof raw !== "object") return null;
	const id = text(pickFirst(raw.id, raw.orderId, raw._id, ""));
	if (!id) return null;
	return {
		id,
		orderNo: softText(pickFirst(raw.orderNo, raw.orderNumber, raw.no)),
		statusLabel: text(pickFirst(raw.statusLabel, raw.statusText, raw.status, ""), ""),
		paidFen: numOf(pickFirst(raw.paidFen, raw.amountFen, raw.paidAmountFen)),
		createdAt: text(pickFirst(raw.createdAt, raw.paidAt, raw.orderTime, "")),
		itemSummary: softText(pickFirst(raw.itemSummary, raw.items, raw.productSummary)),
	};
}

function normalizeCustomerCoupon(raw: any): MallStaffCustomerCoupon | null {
	if (!raw || typeof raw !== "object") return null;
	const title = text(pickFirst(raw.title, raw.name, raw.couponName, ""));
	if (!title) return null;
	return {
		title,
		statusLabel: text(pickFirst(raw.statusLabel, raw.statusText, raw.status, ""), ""),
		storeName: nullableText(pickFirst(raw.storeName, raw.store)),
		redeemedAt: nullableText(pickFirst(raw.redeemedAt, raw.redeemTime, raw.usedAt)),
	};
}

function normalizeSkinSummary(raw: any): MallStaffCustomerSkinSummary | null {
	if (!raw || typeof raw !== "object") return null;
	const summary = softText(pickFirst(raw.summary, raw.conclusion, raw.text));
	const skinType = softText(pickFirst(raw.skinType, raw.type));
	const concerns = stringsFrom(pickFirst(raw.concerns, raw.focusPoints, []));
	const reportDate = text(pickFirst(raw.reportDate, raw.date, raw.createdAt, ""));
	// 全空视为无摘要（null → 分区隐藏）
	if (!summary && !skinType && !concerns.length && !reportDate) return null;
	return { reportDate, skinType, concerns, summary };
}

function normalizeCustomerMemory(raw: any): MallStaffCustomerMemory | null {
	if (!raw || typeof raw !== "object") return null;
	const content = softText(pickFirst(raw.content, raw.text));
	const id = text(pickFirst(raw.id, raw.memoryId, raw._id, ""));
	if (!id || !content) return null;
	return {
		id,
		type: softText(pickFirst(raw.type, raw.memoryType)),
		subject: softText(pickFirst(raw.subject, raw.title)),
		content,
		sourceType: softText(pickFirst(raw.sourceType, raw.source)).toUpperCase(),
		status: softText(pickFirst(raw.status, "ACTIVE")).toUpperCase() || "ACTIVE",
		createdAt: text(pickFirst(raw.createdAt, raw.updatedAt, "")),
	};
}

function normalizeCustomerTaskRef(raw: any): MallStaffCustomerTaskRef | null {
	if (!raw || typeof raw !== "object") return null;
	const id = text(pickFirst(raw.id, raw.taskId, raw._id, ""));
	if (!id) return null;
	return {
		id,
		taskType: softText(pickFirst(raw.taskType, raw.kind, raw.type)),
		title: text(pickFirst(raw.title, raw.subject, "任务"), "任务"),
		status: softText(pickFirst(raw.status)).toUpperCase(),
		createdAt: text(pickFirst(raw.createdAt, raw.triggerAt, "")),
	};
}

function normalizeCustomerItemcodes(raw: any): MallStaffCustomerItemcode[] | null {
	// 契约：null = 无码记录（分区隐藏）；仅显式数组才渲染，缺失/null/对象都按 null 处理
	if (!Array.isArray(raw)) return null;
	return raw
		.map((row: any): MallStaffCustomerItemcode | null => {
			if (!row || typeof row !== "object") return null;
			// 契约 productName 可空（如会员扫码领取的 claim 行不带产品）：
			// kind/soldAt/productName 任一有值即渲染，产品名缺省由页面兜底
			const kind = softText(pickFirst(row.kind, row.eventType, row.action));
			const soldAt = text(pickFirst(row.soldAt, row.time, row.createdAt, ""));
			const productName = softText(pickFirst(row.productName, row.product, row.name));
			if (!kind && !soldAt && !productName) return null;
			return {
				kind,
				soldAt,
				productName,
				dealerName: softText(pickFirst(row.dealerName, row.dealer)),
			};
		})
		.filter((r): r is MallStaffCustomerItemcode => !!r);
}

/** 顾客列表（search 按昵称/手机号后 4 位）。total 顶层读照资讯列表先例：外壳与拆包体两处取。 */
export async function mallStaffCustomers(
	search = "",
	page = 1,
	pageSize = 20
): Promise<MallStaffCustomerPage> {
	const params: string[] = [
		`page=${Math.max(Math.floor(page) || 1, 1)}`,
		`pageSize=${Math.min(Math.max(Math.floor(pageSize) || 20, 1), 50)}`,
	];
	if (search) {
		params.unshift(`search=${encodeURIComponent(search.trim())}`);
	}
	const raw = await mallRequest(`/api/staff/customers?${params.join("&")}`, undefined, true, "GET");
	const envelope = raw && typeof raw === "object" ? raw : {};
	const body = unwrapMallBody<any>(raw) || {};
	// 商城外壳 {success, data: 行数组, total, page, ...}：unwrap 后 body 即行数组本身，
	// 兼容再包一层 {data|items|rows: [...]} 的形状
	const rows = Array.isArray(body) ? body : pickFirst(body.data, body.items, body.list, body.rows);
	const items = arrayFrom(rows)
		.map(normalizeCustomer)
		.filter((c): c is MallStaffCustomer => !!c);
	return {
		items,
		total: numOf(pickFirst(envelope.total, body.total, body.count)) ?? items.length,
	};
}

/** 顾客全貌聚合（分区卡渲染源）；itemcode=null 时页面整区隐藏。 */
export async function mallStaffCustomerDetail(id: string): Promise<MallStaffCustomerDetail> {
	const raw = await mallRequest(
		`/api/staff/customers/${encodeURIComponent(id)}`,
		undefined,
		true,
		"GET"
	);
	const body = unwrapMallBody<any>(raw) || {};
	// 兼容 { profile: {...}, ... } 与字段平铺两种形状
	const profileRaw =
		body.profile && typeof body.profile === "object" ? { ...body, ...body.profile } : body;
	const profile = normalizeCustomer(profileRaw) || {
		id,
		nickname: "顾客",
		phoneMasked: "",
		levelName: null,
		pointsBalance: null,
		boundStoreName: null,
		boundBeauticianName: null,
		lastOrderAt: null,
	};
	return {
		profile: { ...profile, boundAt: nullableText(pickFirst(profileRaw.boundAt, profileRaw.boundTime)) },
		recentOrders: arrayFrom(pickFirst(body.recentOrders, body.orders, []))
			.map(normalizeCustomerOrder)
			.filter((o): o is MallStaffCustomerOrder => !!o)
			.slice(0, 10),
		coupons: arrayFrom(pickFirst(body.coupons, []))
			.map(normalizeCustomerCoupon)
			.filter((c): c is MallStaffCustomerCoupon => !!c),
		skinSummary: normalizeSkinSummary(pickFirst(body.skinSummary, body.skinReport, body.skin)),
		memories: arrayFrom(pickFirst(body.memories, []))
			.map(normalizeCustomerMemory)
			.filter((m): m is MallStaffCustomerMemory => !!m),
		tasks: arrayFrom(pickFirst(body.tasks, []))
			.map(normalizeCustomerTaskRef)
			.filter((t): t is MallStaffCustomerTaskRef => !!t)
			.slice(0, 20),
		itemcode: normalizeCustomerItemcodes(pickFirst(body.itemcode, body.itemCodes, body.codes)),
		contactLinked: body.contactLinked === true,
		// 企微外部联系人 external_userid（顾客详情「去会话」用）；缺失/空串归一为 null
		externalUserId: nullableText(
			pickFirst(body.externalUserId, body.external_userid, profileRaw.externalUserId)
		),
	};
}

/**
 * 企微 external_userid → 小程序顾客 id 解析（企微聊天工具栏进入场景）。
 * 契约：GET /api/staff/customers/by-external/:externalUserId
 *   → { userId }（经 TransformInterceptor 包壳 { success, data: { userId } }）
 * 找不到 / 未关联小程序账号 / 不在员工范围 → HTTP 404，统一转成 CUSTOMER_NOT_FOUND。
 */
export async function mallStaffCustomerByExternal(
	externalUserId: string
): Promise<{ userId: string }> {
	const externalId = String(externalUserId || "").trim();
	if (!externalId) {
		throw new MallApiError("缺少外部联系人标识", 0, EXTERNAL_USER_ID_MISSING_CODE);
	}
	let raw: any;
	try {
		raw = await mallRequest(
			`/api/staff/customers/by-external/${encodeURIComponent(externalId)}`,
			undefined,
			true,
			"GET"
		);
	} catch (e: any) {
		if (e?.statusCode === 404 || e?.status === 404) {
			throw new MallApiError(
				"未找到该客户对应的顾客资料，客户可能尚未绑定小程序账号或不在您的顾客范围内",
				404,
				CUSTOMER_NOT_FOUND_CODE
			);
		}
		throw e;
	}
	const body = unwrapMallBody<any>(raw);
	// 兼容剥壳后的 { userId } 与未剥壳/多包一层的 data.userId
	const userId = extractCustomerUserId(body) || extractCustomerUserId(raw);
	if (!userId) {
		throw new MallApiError(
			"未找到该客户对应的顾客资料，客户可能尚未绑定小程序账号或不在您的顾客范围内",
			404,
			CUSTOMER_NOT_FOUND_CODE
		);
	}
	return { userId };
}

/** 拨号取号（真号仅此一处；商城侧写审计行）。失败抛错由页面 toast。 */
export async function mallStaffCustomerPhone(id: string): Promise<string> {
	const raw = await mallRequest(
		`/api/staff/customers/${encodeURIComponent(id)}/phone`,
		undefined,
		true,
		"GET"
	);
	const body = unwrapMallBody<any>(raw) || {};
	const phone = softText(pickFirst(body.phone, body.mobile, body.phoneNumber));
	if (!phone) {
		throw new MallApiError("暂无可拨号码", 0, "PHONE_MISSING");
	}
	return phone;
}

/** 写记忆响应：memory=落库行；tip=敏感类提示文案（后端可回，页面展示用） */
export interface MallStaffMemoryAddResult {
	memory: MallStaffCustomerMemory | null;
	tip: string;
}

/** 手写记忆直落库（sourceType=STAFFAPP）。敏感类（过敏/健康）必须先过页面二次确认再调本函数。 */
export async function mallStaffCustomerMemoryAdd(
	id: string,
	body: { type: string; subject?: string; content: string }
): Promise<MallStaffMemoryAddResult> {
	const payload: Record<string, any> = { type: body.type, content: body.content };
	if (body.subject) payload.subject = body.subject;
	const raw = await mallRequest(
		`/api/staff/customers/${encodeURIComponent(id)}/memories`,
		payload,
		true,
		"POST"
	);
	const data = unwrapMallBody<any>(raw) || {};
	const memoryRaw =
		data.memory && typeof data.memory === "object" ? data.memory : data;
	return {
		memory: normalizeCustomerMemory(memoryRaw),
		// 契约键 cautionHint：TABOO（过敏/健康）类非 null，页面提交成功后展示
		tip: softText(pickFirst(data.cautionHint, data.tip, data.notice)),
	};
}

// ============================================
// 员工积分（D5-B）：销售积分余额/明细（员工端展示）+「去兑换」跳美丽俱乐部小程序
// 后端：GET /api/staff/points、/api/staff/points/ledger（StaffJwtGuard），响应经
// TransformInterceptor 包裹 {success,data}，unwrapMallBody 拆包。
// 兑换（礼品目录/下单/兑换单）在美丽俱乐部商城内完成，员工端只做展示与入口。
// ============================================

/** 余额+账户并集（多身份取并集；无账户 balance=0、hasAccount=false） */
export interface MallStaffPointsSummary {
	balance: number;
	totalEarned: number;
	hasAccount: boolean;
	accounts: Array<{
		identityType: string;
		identityExtId: number;
		name: string;
		brandId: number;
		balance: number;
		totalEarned: number;
	}>;
}

/** 明细行（type: EARN|REVOKE|IMPORT|REDEEM；端点不回传手机号） */
export interface MallStaffPointsLedgerItem {
	id: string;
	type: string;
	amount: number;
	balanceAfter: number;
	sourceType: string | null;
	sourceId: string | null;
	createdAt: string;
}

export interface MallStaffPointsLedgerPage {
	items: MallStaffPointsLedgerItem[];
	total: number;
	page: number;
	pageSize: number;
}

/** 本人余额+累计（多身份并集；无账户返 0+空列表） */
export async function mallStaffPoints(): Promise<MallStaffPointsSummary> {
	return unwrapMallBody<MallStaffPointsSummary>(await mallRequest("/api/staff/points"));
}

/** 明细分页（时间倒序；meiliclub TransformInterceptor 白名单按 items 键包裹） */
export async function mallStaffPointsLedger(
	page = 1,
	pageSize = 20
): Promise<MallStaffPointsLedgerPage> {
	return unwrapMallBody<MallStaffPointsLedgerPage>(
		await mallRequest(`/api/staff/points/ledger?page=${page}&pageSize=${pageSize}`)
	);
}

// 「去兑换」跳美丽俱乐部小程序（员工钱包兑换承接页 pages/staff-points/index）：
// - appId 待发布配置（小程序发布需同时配 navigateToMiniProgramAppIdList）；
//   空串守卫提示，不空才跳。
// - 会话交接走 extraData：{ staffToken: mallToken, expireAt, name }，
//   meiliclub 商城 App.onShow 捕获落本地 staff_session——员工在商城内直调
//   /api/staff/*（Bearer mallToken），过期后回员工端重进即可。
//   （C5 先例核实：staffapp 访问商城接口此前只有 mallRequest 直连，无跨小程序
//   跳转先例；本批为首个 extraData 交接实现，参数形态以此为准。）
const MEILICLUB_MALL_APPID = "";
const MEILICLUB_MALL_POINTS_PATH = "pages/staff-points/index";

// ============================================
// 美导巡店总览（item 103）：经销商看板穿透
// 契约 = meiliclub infra/shared/src/staff-guide-overview.ts：
//   GET /api/staff/guide-overview?days=7|30
//     → { scope:'DEALER'|'HQ', days, dataDate,
//         summary:{guideCount,activeGuideCount,storeCount,visitedStoreCount,visitRate,redStoreCount},
//         guides:[...], stores:[...] }
//   GET /api/staff/guide-overview/guides/:guideExtId?days=
//     → { scope, days, dataDate, guide, stores }
// visitRate 是 0..1 小数，分母 0 时 null。
// 签票/请求/解析失败一律返回 null，由调用方静默兜底（对齐 mallStaffStoreHealth）。
// ============================================

export type MallGuideOwnerType = "DEALER" | "HQ";

export interface MallGuideOverviewGuide {
	guideExtId: number;
	name: string;
	guideCode: string | null;
	phoneTail: string | null;
	status: number | null;
	ownerType: MallGuideOwnerType;
	dealerId: number | null;
	dealerName: string | null;
	storeCount: number;
	visitedStoreCount: number;
	visitRate: number | null;
	lastVisitAt: string | null;
}

export interface MallGuideManagingGuide {
	guideExtId: number;
	name: string;
	ownerType: MallGuideOwnerType;
	visited: boolean;
	lastVisitAt: string | null;
}

export interface MallGuideOverviewStore {
	storeExternalId: number;
	storeName: string;
	dealerId: number | null;
	dealerName: string | null;
	health: { totalScore: number | null; grade: string | null } | null;
	managingGuides: MallGuideManagingGuide[];
	visitCount: number;
	visited: boolean;
	lastVisitAt: string | null;
}

export interface MallGuideOverview {
	scope: MallGuideOwnerType;
	days: number;
	dataDate: string;
	summary: {
		guideCount: number;
		activeGuideCount: number;
		storeCount: number;
		visitedStoreCount: number;
		visitRate: number | null;
		redStoreCount: number;
	};
	guides: MallGuideOverviewGuide[];
	stores: MallGuideOverviewStore[];
}

export interface MallGuideDetail {
	scope: string;
	days: number;
	dataDate: string;
	guide: MallGuideOverviewGuide;
	stores: MallGuideOverviewStore[];
}

function guideOwnerTypeOf(value: any): MallGuideOwnerType {
	return text(value).toUpperCase() === "HQ" ? "HQ" : "DEALER";
}

function normalizeGuideOverviewGuide(raw: any): MallGuideOverviewGuide | null {
	if (!raw || typeof raw !== "object") return null;
	const guideExtId = numOf(pickFirst(raw.guideExtId, raw.guideId, raw.id));
	if (guideExtId == null) return null;
	return {
		guideExtId,
		name: text(pickFirst(raw.name, raw.guideName, "美导"), "美导"),
		guideCode: nullableText(raw.guideCode),
		phoneTail: nullableText(pickFirst(raw.phoneTail, raw.phoneLast4, raw.phone)),
		status: numOf(raw.status),
		ownerType: guideOwnerTypeOf(raw.ownerType),
		dealerId: numOf(raw.dealerId),
		dealerName: nullableText(raw.dealerName),
		storeCount: numOf(raw.storeCount) ?? 0,
		visitedStoreCount: numOf(raw.visitedStoreCount) ?? 0,
		visitRate: numOf(raw.visitRate),
		lastVisitAt: nullableText(raw.lastVisitAt),
	};
}

function normalizeGuideManagingGuide(raw: any): MallGuideManagingGuide | null {
	if (!raw || typeof raw !== "object") return null;
	const guideExtId = numOf(pickFirst(raw.guideExtId, raw.guideId, raw.id));
	const name = text(pickFirst(raw.name, raw.guideName, ""));
	if (guideExtId == null && !name) return null;
	return {
		guideExtId: guideExtId ?? 0,
		name: name || "美导",
		ownerType: guideOwnerTypeOf(raw.ownerType),
		visited: raw.visited === true,
		lastVisitAt: nullableText(raw.lastVisitAt),
	};
}

function normalizeGuideHealth(raw: any): MallGuideOverviewStore["health"] {
	if (!raw || typeof raw !== "object") return null;
	const totalScore = numOf(pickFirst(raw.totalScore, raw.score));
	const grade = nullableText(raw.grade);
	// 两字段皆空视为无健康数据，页面显示「暂无健康数据」
	if (totalScore == null && grade == null) return null;
	return { totalScore, grade };
}

function normalizeGuideStore(raw: any): MallGuideOverviewStore | null {
	if (!raw || typeof raw !== "object") return null;
	const storeExternalId = numOf(pickFirst(raw.storeExternalId, raw.storeId));
	const storeName = text(pickFirst(raw.storeName, raw.name, ""));
	// 两组键皆缺的行无法定位门店，丢弃（宁缺毋错）
	if (storeExternalId == null && !storeName) return null;
	return {
		storeExternalId: storeExternalId ?? 0,
		storeName: storeName || "未命名门店",
		dealerId: numOf(raw.dealerId),
		dealerName: nullableText(raw.dealerName),
		health: normalizeGuideHealth(raw.health),
		managingGuides: arrayFrom(raw.managingGuides)
			.map(normalizeGuideManagingGuide)
			.filter((g): g is MallGuideManagingGuide => !!g),
		visitCount: numOf(raw.visitCount) ?? 0,
		visited: raw.visited === true,
		lastVisitAt: nullableText(raw.lastVisitAt),
	};
}

function normalizeGuideSummary(raw: any): MallGuideOverview["summary"] {
	const body = raw && typeof raw === "object" ? raw : {};
	return {
		guideCount: numOf(body.guideCount) ?? 0,
		activeGuideCount: numOf(body.activeGuideCount) ?? 0,
		storeCount: numOf(body.storeCount) ?? 0,
		visitedStoreCount: numOf(body.visitedStoreCount) ?? 0,
		visitRate: numOf(body.visitRate),
		redStoreCount: numOf(body.redStoreCount) ?? 0,
	};
}

function normalizeGuideDays(days: unknown, fallback = 30): number {
	const n = numOf(days);
	if (n == null) return fallback;
	return Math.min(Math.max(Math.round(n), 1), 90);
}

/** 巡检响应归一（导出供单测）；宽容解析：字段缺失给安全默认，坏数据不抛。 */
export function normalizeGuideOverview(raw: any, fallbackDays = 30): MallGuideOverview {
	const body = unwrapMallBody<any>(raw) || {};
	return {
		scope: guideOwnerTypeOf(body.scope),
		days: numOf(body.days) ?? fallbackDays,
		dataDate: text(body.dataDate, ""),
		summary: normalizeGuideSummary(body.summary),
		guides: arrayFrom(body.guides)
			.map(normalizeGuideOverviewGuide)
			.filter((g): g is MallGuideOverviewGuide => !!g),
		stores: arrayFrom(body.stores)
			.map(normalizeGuideStore)
			.filter((s): s is MallGuideOverviewStore => !!s),
	};
}

/**
 * 美导巡店总览（经销商看板穿透页）：days 默认 30。
 * 失败返回 null，调用方静默兜底（对齐 mallStaffStoreHealth）。
 */
export async function mallStaffGuideOverview(days = 30): Promise<MallGuideOverview | null> {
	try {
		const d = normalizeGuideDays(days, 30);
		const raw = await mallRequest(
			`/api/staff/guide-overview?days=${d}`,
			undefined,
			true,
			"GET"
		);
		return normalizeGuideOverview(raw, d);
	} catch {
		return null;
	}
}

/** 单美导详情响应归一（导出供单测）；guide 缺失/坏数据返回 null。 */
export function normalizeGuideDetail(
	raw: any,
	guideExtId: number,
	fallbackDays = 30
): MallGuideDetail | null {
	const body = unwrapMallBody<any>(raw) || {};
	// 无 guide 对象视为无效响应（页面进可重试错误态），不伪造默认美导
	if (!body.guide || typeof body.guide !== "object") return null;
	const guideRaw = body.guide;
	const guide = normalizeGuideOverviewGuide({
		...guideRaw,
		// 响应缺 guideExtId 时用请求 id 兜底
		guideExtId: pickFirst(guideRaw.guideExtId, guideRaw.guideId, guideExtId),
	});
	if (!guide) return null;
	return {
		scope: text(body.scope, ""),
		days: numOf(body.days) ?? fallbackDays,
		dataDate: text(body.dataDate, ""),
		guide,
		stores: arrayFrom(body.stores)
			.map(normalizeGuideStore)
			.filter((s): s is MallGuideOverviewStore => !!s),
	};
}

/**
 * 单美导详情页：guideExtId 必填，days 默认 30。
 * 失败或响应缺少美导信息返回 null，页面进可重试错误态。
 */
export async function mallStaffGuideDetail(
	guideExtId: number,
	days = 30
): Promise<MallGuideDetail | null> {
	try {
		const id = numOf(guideExtId);
		if (id == null) return null;
		const d = normalizeGuideDays(days, 30);
		const raw = await mallRequest(
			`/api/staff/guide-overview/guides/${encodeURIComponent(String(id))}?days=${d}`,
			undefined,
			true,
			"GET"
		);
		return normalizeGuideDetail(raw, id, d);
	} catch {
		return null;
	}
}

// ============================================
// 下辖门店 & 美导下钻（item 113）
// 契约 = meiliclub 新接口（字段以下层为准）：
//   GET /api/staff/guide-overview/stores?days=7|30
//     → { scope, days, dataDate, healthDate,
//         summary:{guideCount,activeGuideCount,visitRate,visitedStoreCount,boundStoreCount,storeCount,redStoreCount},
//         guides:[...], stores:[...] }
//   PUT /api/staff/guide-overview/guides/:guideExtId/stores { storeExternalIds:number[] }
//     → StaffGuideDetailResponse（同 GET .../guides/:id）
//   PUT /api/staff/guide-overview/stores/:storeExternalId/guides { guideExtIds:number[] }
//     → { ok:true, storeExternalId, guideExtIds }
// 读接口失败返回 null 静默兜底；写接口抛可读 Error 供页面 toast。
// ============================================

export interface MallGuideStoresSummary {
	guideCount: number;
	activeGuideCount: number;
	visitRate: number | null;
	visitedStoreCount: number;
	boundStoreCount: number;
	storeCount: number;
	redStoreCount: number;
}

export interface MallGuideStores {
	scope: MallGuideOwnerType;
	days: number;
	dataDate: string;
	healthDate: string;
	summary: MallGuideStoresSummary;
	guides: MallGuideOverviewGuide[];
	stores: MallGuideOverviewStore[];
}

export interface MallGuideStoreGuidesSaveResult {
	ok: true;
	storeExternalId: number;
	guideExtIds: number[];
}

function normalizeGuideStoresSummary(raw: any): MallGuideStoresSummary {
	const body = raw && typeof raw === "object" ? raw : {};
	return {
		guideCount: numOf(body.guideCount) ?? 0,
		activeGuideCount: numOf(body.activeGuideCount) ?? 0,
		visitRate: numOf(body.visitRate),
		visitedStoreCount: numOf(body.visitedStoreCount) ?? 0,
		boundStoreCount: numOf(body.boundStoreCount) ?? 0,
		storeCount: numOf(body.storeCount) ?? 0,
		redStoreCount: numOf(body.redStoreCount) ?? 0,
	};
}

/** 下辖门店响应归一（导出供单测）；宽容解析：字段缺失给安全默认，坏数据不抛。 */
export function normalizeGuideStores(raw: any, fallbackDays = 30): MallGuideStores {
	const body = unwrapMallBody<any>(raw) || {};
	return {
		scope: guideOwnerTypeOf(body.scope),
		days: numOf(body.days) ?? fallbackDays,
		dataDate: text(body.dataDate, ""),
		healthDate: text(body.healthDate, ""),
		summary: normalizeGuideStoresSummary(body.summary),
		guides: arrayFrom(body.guides)
			.map(normalizeGuideOverviewGuide)
			.filter((g): g is MallGuideOverviewGuide => !!g),
		stores: arrayFrom(body.stores)
			.map(normalizeGuideStore)
			.filter((s): s is MallGuideOverviewStore => !!s),
	};
}

/** 归一 id 数组：去空、去重、只留正整数（导出供单测）。 */
export function normalizeGuideIdList(value: unknown): number[] {
	const out: number[] = [];
	for (const raw of arrayFrom(value)) {
		const n = numOf(raw);
		if (n == null || n <= 0 || !Number.isInteger(n)) continue;
		if (!out.includes(n)) out.push(n);
	}
	return out;
}

/** 保存门店负责美导响应归一（导出供单测）；响应缺字段时用请求值兜底。 */
export function normalizeGuideStoreGuidesResult(
	raw: any,
	storeExternalId: number,
	guideExtIds: number[]
): MallGuideStoreGuidesSaveResult {
	const body = unwrapMallBody<any>(raw) || {};
	const id = numOf(pickFirst(body.storeExternalId, body.storeId));
	const hasList = body.guideExtIds !== undefined || body.guideIds !== undefined;
	return {
		ok: body.ok !== false,
		storeExternalId: id != null && id > 0 ? id : storeExternalId,
		guideExtIds: hasList
			? normalizeGuideIdList(pickFirst(body.guideExtIds, body.guideIds))
			: normalizeGuideIdList(guideExtIds),
	};
}

/**
 * 下辖门店 & 美导下钻数据：days 默认 30。
 * 失败返回 null，调用方静默兜底。
 */
export async function mallStaffGuideStores(days = 30): Promise<MallGuideStores | null> {
	try {
		const d = normalizeGuideDays(days, 30);
		const raw = await mallRequest(
			`/api/staff/guide-overview/stores?days=${d}`,
			undefined,
			true,
			"GET"
		);
		return normalizeGuideStores(raw, d);
	} catch {
		return null;
	}
}

/** 写接口错误：保留后端可读消息，失败时由页面 toast 展示。 */
function guideWriteError(err: any, fallback: string): Error {
	const message = String(err?.message || err?.msg || "").trim();
	return new Error(message || fallback);
}

/**
 * 调整美导管辖门店：PUT .../guides/:guideExtId/stores。
 * 成功返回该美导最新详情；失败抛可读错误。
 */
export async function mallStaffSaveGuideStores(
	guideExtId: number,
	storeExternalIds: number[]
): Promise<MallGuideDetail> {
	const id = numOf(guideExtId);
	if (id == null || id <= 0) throw new Error("缺少美导参数，请返回重试");
	const ids = normalizeGuideIdList(storeExternalIds);
	try {
		const raw = await mallRequest(
			`/api/staff/guide-overview/guides/${encodeURIComponent(String(id))}/stores`,
			{ storeExternalIds: ids },
			true,
			"PUT"
		);
		const detail = normalizeGuideDetail(raw, id);
		if (!detail) throw new Error("美导详情暂不可用，请稍后再试");
		return detail;
	} catch (err) {
		throw guideWriteError(err, "保存管辖门店失败，请稍后重试");
	}
}

/**
 * 指定门店负责美导：PUT .../stores/:storeExternalId/guides。
 * 成功返回归一结果；失败抛可读错误。
 */
export async function mallStaffSaveStoreGuides(
	storeExternalId: number,
	guideExtIds: number[]
): Promise<MallGuideStoreGuidesSaveResult> {
	const id = numOf(storeExternalId);
	if (id == null || id <= 0) throw new Error("缺少门店参数，请返回重试");
	const ids = normalizeGuideIdList(guideExtIds);
	try {
		const raw = await mallRequest(
			`/api/staff/guide-overview/stores/${encodeURIComponent(String(id))}/guides`,
			{ guideExtIds: ids },
			true,
			"PUT"
		);
		const res = normalizeGuideStoreGuidesResult(raw, id, ids);
		if (!res.ok) throw new Error("保存负责美导失败，请稍后重试");
		return res;
	} catch (err) {
		throw guideWriteError(err, "保存负责美导失败，请稍后重试");
	}
}

/** 「去兑换」入口：未配置 appId 时提示待发布；跳转失败（用户取消/环境不支持）静默 */
export function goMeiliclubPointsMall(): void {
	if (isExperienceActive()) {
		uni.showToast({ title: "体验模式：兑换入口仅演示", icon: "none" });
		return;
	}
	if (!MEILICLUB_MALL_APPID) {
		uni.showToast({ title: "兑换入口待发布配置", icon: "none" });
		return;
	}
	const session = getSession();
	if (!session) {
		uni.showToast({ title: "服务暂不可用,请稍后再试", icon: "none" });
		return;
	}
	uni.navigateToMiniProgram({
		appId: MEILICLUB_MALL_APPID,
		path: `/${MEILICLUB_MALL_POINTS_PATH}`,
		extraData: {
			staffToken: session.mallToken,
			expireAt: session.expireAt,
			name: session.staff?.name || ""
		},
		fail: () => {
			// 用户取消跳转/低版本环境不支持：静默，不打断
		}
	});
}

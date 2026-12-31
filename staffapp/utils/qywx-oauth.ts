/**
 * 企业微信 OAuth2 授权页登录状态机（纯逻辑，便于单测）。
 *
 * 背景：企微登录未绑定员工账号时（QYWX_NOT_BOUND），若服务端开启 oauthEnabled，
 * 小程序跳转授权 H5 页（web-view）完成手机号授权后自动返回，登录页需自动重试企微登录；
 * 若重试后仍未匹配员工档案，则停留在登录页展示引导与手动按钮，避免无限自动跳转。
 */
import {
	getQywxBindToken,
	getQywxLoginErrorMessage,
	getQywxOauthEnabled,
	isQywxNotBoundError,
} from "./wx-login";

/** 企业微信授权页路径（pages/user/qywx-oauth） */
export const QYWX_OAUTH_PAGE_PATH = "/pages/user/qywx-oauth";

/** 已发起跳转授权页的一次性标记（在 navigateTo 前写入，兼容返回时 onShow/onUnload 顺序） */
export const QYWX_OAUTH_PENDING_KEY = "qywx_oauth_pending";

/** 从授权页返回的一次性标记（授权页 onUnload 写入） */
export const QYWX_OAUTH_RETURNED_KEY = "qywx_oauth_returned";

/**
 * 短时 bindToken 本地新鲜期：服务端签发有效期 10 分钟（QYWX_BIND_TOKEN_TTL_SECONDS），
 * 预留 30 秒提前量，过期后点「重新授权手机号」先重新走一次 qywxLogin 取新 bindToken。
 */
export const QYWX_BIND_TOKEN_TTL_MS = 10 * 60 * 1000;
export const QYWX_BIND_TOKEN_REFRESH_MARGIN_MS = 30 * 1000;

export type QywxNotBoundAction =
	| "oauth"
	| "oauth-prompt"
	| "wx-fallback"
	| "wx-not-bound-account";

export interface QywxOauthActionInput {
	oauthEnabled: boolean;
	inWorkEnv: boolean;
	bindToken: string;
	/** 本次 qywxLogin 是否由「刚从授权页返回」触发 */
	fromOauthReturn: boolean;
	/**
	 * 本次登录获取普通微信 code 是否失败（视为该企业微信成员未绑定个人微信）：
	 * wx.login 被企微拦截/取不到 code 时置 true，此时不得走微信登录回落。
	 * 缺省按 false 兼容旧调用。
	 */
	wxNotBound?: boolean;
}

/**
 * 未绑定员工账号（QYWX_NOT_BOUND）后的下一步动作：
 * - oauth：企微环境 + 服务端开启授权 + 有 bindToken，且不是刚从授权页返回 → 自动跳授权页
 * - oauth-prompt：刚从授权页返回仍未绑定 → 停留登录页展示引导与手动按钮，不再自动跳转
 * - wx-fallback：oauth 未开启/非企微环境/缺 bindToken → 停留登录页展示引导与手动按钮，
 *   不自动调用 wxLogin（网络回调里自动 getUserProfile 不是用户手势，必然失败）
 * - wx-not-bound-account：同上但成员未绑定个人微信（wxNotBound=true）→ 不得回落微信登录引导，
 *   改为引导使用「账号登录」（账号登录同样携带 qywxCode/bindToken 顺手绑定企微 userid）
 */
export function resolveQywxNotBoundAction(input: QywxOauthActionInput): QywxNotBoundAction {
	const { oauthEnabled, inWorkEnv, bindToken, fromOauthReturn, wxNotBound } = input;
	if (!oauthEnabled || !inWorkEnv || !bindToken) {
		return wxNotBound ? "wx-not-bound-account" : "wx-fallback";
	}
	return fromOauthReturn ? "oauth-prompt" : "oauth";
}

/**
 * 授权页路径（授权页 H5 归属 mono 集团员工企微应用，入口由 web-view 直接打开 config.baseUrl 拼接地址，
 * 小程序侧授权页无需携带 bindToken 查询参数）
 */
export function buildQywxOauthPageUrl(): string {
	return QYWX_OAUTH_PAGE_PATH;
}

/** 最小同步存储接口（与 cool/utils/storage 的 get/set/remove 兼容，便于单测注入） */
export interface QywxOauthStorage {
	get(key: string): any;
	set(key: string, value: any): void;
	remove(key: string): void;
}

/** 跳转授权页前写入等待标记 */
export function markQywxOauthPending(storage: QywxOauthStorage) {
	storage.set(QYWX_OAUTH_PENDING_KEY, "1");
}

/** 授权页 onUnload 写入返回标记 */
export function markQywxOauthReturned(storage: QywxOauthStorage) {
	storage.set(QYWX_OAUTH_RETURNED_KEY, "1");
}

/**
 * 登录页 onShow 消费返回标记（一次性）：
 * 返回标记或等待标记任一存在即视为从授权页返回，并同时清掉两个标记防止循环重试。
 */
export function consumeQywxOauthReturn(storage: QywxOauthStorage): boolean {
	const returned = !!storage.get(QYWX_OAUTH_RETURNED_KEY);
	const pending = !!storage.get(QYWX_OAUTH_PENDING_KEY);
	storage.remove(QYWX_OAUTH_RETURNED_KEY);
	storage.remove(QYWX_OAUTH_PENDING_KEY);
	return returned || pending;
}

/** 清空授权返回相关一次性标记（返回标记晚于 onShow 写入时兜底清理，避免下次误触发） */
export function clearQywxOauthMarkers(storage: QywxOauthStorage) {
	storage.remove(QYWX_OAUTH_RETURNED_KEY);
	storage.remove(QYWX_OAUTH_PENDING_KEY);
}

export interface QywxOauthFlowState {
	/** 当前短时 bindToken（空串表示无） */
	bindToken: string;
	/** bindToken 获取时间（毫秒时间戳，0 表示无） */
	bindTokenAt: number;
	/** 停留态：展示引导文案与「重新授权手机号」「使用微信登录」「账号登录」按钮 */
	promptVisible: boolean;
	/** 已自动跳转授权页、等待返回 */
	redirecting: boolean;
	/** 请求进行中（防重入） */
	busy: boolean;
	/**
	 * 成员未绑定个人微信（wx.login 失败/取不到 code）：
	 * 页面据此隐藏「使用微信登录」按钮，避免引导其从未绑定的微信登录。
	 * 每次企微登录重新探测后刷新，登录成功 clear() 时复位。
	 */
	wxNotBound: boolean;
}

/** 回落引导附加信息：调用方据此区分「微信登录引导」与「账号登录引导」 */
export interface QywxLegacyFallbackMeta {
	/** 本次登录探测到成员未绑定个人微信：不得走任何微信登录回落逻辑 */
	wxNotBound: boolean;
}

export interface QywxOauthFlowDeps {
	/** 是否企业微信客户端环境 */
	inWorkEnv(): boolean;
	/** 获取一次性企微登录 code（wx.qy.login） */
	getCode(): Promise<string>;
	/** 获取普通小程序微信登录 code（uni.login，用于企微登录时统一微信身份；失败置空不阻断） */
	getWxCode?(): Promise<string>;
	/** 调用企业微信登录接口（POST /app/staff/login/qywx），wxCode 可选 */
	loginQywx(code: string, wxCode?: string): Promise<any>;
	/** bindToken 变化同步（供登录页保存/清理，并清掉旧 qywxCode） */
	onBindToken?(bindToken: string): void;
	/** 登录成功（setToken / user.get / checkAdminBinding / finishLogin） */
	onSuccess(result: any): void | Promise<void>;
	/** 非未绑定类失败提示 */
	onError(message: string): void;
	/**
	 * oauthEnabled=false/非企微/缺 bindToken 回落：仅展示引导与手动按钮，不自动调 wxLogin。
	 * meta.wxNotBound=true 时调用方不得引导微信登录，应改为引导「账号登录」。
	 */
	onLegacyFallback(bindToken: string, meta?: QywxLegacyFallbackMeta): void | Promise<void>;
	/** 跳转授权页（实现方需先写 pending 标记再 navigateTo） */
	onOauthRedirect(bindToken: string): void;
	/** 当前时间（单测可注入） */
	now?(): number;
}

/**
 * 创建企微登录状态机：
 * - login()：常规企微登录（菜单/自动重试统一入口）
 * - handleOauthReturn()：从授权页返回后自动重试（fromOauthReturn=true，失败不再自动跳转）
 * - reauthorize()：「重新授权手机号」按钮（bindToken 新鲜则直接跳，过期则先重新登录取新 token）
 * - clear()：登录成功或切换其它登录方式后清空状态
 */
export function createQywxOauthFlow(deps: QywxOauthFlowDeps) {
	const now = deps.now || (() => Date.now());

	let bindToken = "";
	let bindTokenAt = 0;
	let promptVisible = false;
	let redirecting = false;
	let busy = false;
	let wxNotBound = false;

	function snapshot(): QywxOauthFlowState {
		return { bindToken, bindTokenAt, promptVisible, redirecting, busy, wxNotBound };
	}

	function setBindToken(token: string, at = now()) {
		bindToken = token;
		bindTokenAt = token ? at : 0;
		deps.onBindToken?.(bindToken);
	}

	function clear() {
		setBindToken("");
		promptVisible = false;
		redirecting = false;
		busy = false;
		wxNotBound = false;
	}

	function isBindTokenFresh(): boolean {
		if (!bindToken || !bindTokenAt) {
			return false;
		}
		return (
			now() - bindTokenAt <
			QYWX_BIND_TOKEN_TTL_MS - QYWX_BIND_TOKEN_REFRESH_MARGIN_MS
		);
	}

	async function redirectToOauth(token: string) {
		if (redirecting) {
			return;
		}
		redirecting = true;
		deps.onOauthRedirect(token);
	}

	async function login(options: { fromOauthReturn?: boolean } = {}) {
		if (busy) {
			return;
		}
		const fromOauthReturn = !!options.fromOauthReturn;
		busy = true;
		promptVisible = false;
		if (!fromOauthReturn) {
			redirecting = false;
			setBindToken("");
		}
		try {
			// 并发获取企微 code 与普通微信 code；wxCode 失败置空不阻断企微登录，
			// 同时记为「未绑定个人微信」（wxNotBound），供未绑定员工账号时跳过微信登录回落
			const hasWxProbe = !!deps.getWxCode;
			const wxProbe: Promise<{ code: string; notBound: boolean }> = hasWxProbe
				? Promise.resolve()
						.then(() => deps.getWxCode!())
						.then((raw) => {
							const code = typeof raw === "string" ? raw.trim() : "";
							return { code, notBound: !code };
						})
						.catch(() => ({ code: "", notBound: true }))
				: Promise.resolve({ code: "", notBound: false });
			const code = await deps.getCode();
			if (!code) {
				throw { message: "企业微信登录失败，请重试" };
			}
			const wxResult = await wxProbe;
			// 每次登录重新探测并刷新 wxNotBound（未注入 getWxCode 的旧调用保持原值）
			if (hasWxProbe) {
				wxNotBound = wxResult.notBound;
			}
			const result = await deps.loginQywx(code, wxResult.code || undefined);
			clear();
			await deps.onSuccess(result);
		} catch (err: any) {
			if (isQywxNotBoundError(err)) {
				const token = getQywxBindToken(err);
				if (token) {
					setBindToken(token);
				}
				const action = resolveQywxNotBoundAction({
					oauthEnabled: getQywxOauthEnabled(err),
					inWorkEnv: deps.inWorkEnv(),
					bindToken: token,
					fromOauthReturn,
					wxNotBound,
				});
				if (action === "oauth") {
					await redirectToOauth(token);
				} else if (action === "oauth-prompt") {
					redirecting = false;
					promptVisible = true;
				} else {
					redirecting = false;
					promptVisible = false;
					// wx-fallback / wx-not-bound-account 均通过 onLegacyFallback 通知调用方，
					// 由 meta.wxNotBound 区分是否允许展示微信登录回落
					await deps.onLegacyFallback(token, {
						wxNotBound: action === "wx-not-bound-account",
					});
				}
			} else {
				redirecting = false;
				deps.onError(getQywxLoginErrorMessage(err));
			}
		} finally {
			busy = false;
		}
	}

	/** 从授权页返回后自动重试：仍失败则进入停留态，不再自动跳转（防循环） */
	async function handleOauthReturn() {
		redirecting = false;
		await login({ fromOauthReturn: true });
	}

	/** 「重新授权手机号」按钮：每次用当前 bindToken；过期或缺失先重新走一次 qywxLogin 取新 token */
	async function reauthorize() {
		if (busy) {
			return;
		}
		promptVisible = false;
		if (isBindTokenFresh()) {
			redirecting = false;
			await redirectToOauth(bindToken);
			return;
		}
		await login();
	}

	return { snapshot, clear, login, handleOauthReturn, reauthorize };
}

export type QywxOauthFlow = ReturnType<typeof createQywxOauthFlow>;

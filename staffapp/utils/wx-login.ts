/**
 * 登录页微信 / 企业微信登录的纯逻辑工具（便于单测）
 */

/** 企业微信登录未绑定员工账号业务码（与服务端 staff/service/qywx.ts 一致） */
export const QYWX_NOT_BOUND_CODE = "QYWX_NOT_BOUND";

/** 企微未绑定后转入微信登录 + 手机号绑定的引导文案 */
export const QYWX_NOT_BOUND_GUIDE = "首次使用企业微信登录，请先验证手机号完成账号绑定";

/** 企业微信成员未绑定个人微信时的引导文案：跳过微信登录回落，直接引导账号登录 */
export const QYWX_WX_NOT_BOUND_GUIDE =
	"当前企业微信账号未绑定个人微信，请使用账号登录";

/**
 * 每次发起微信登录都重新取一次 uni.login code：
 * code 一次性且有时效，复用 onShow 缓存的旧 code 会导致服务端 jscode2session 失败，
 * 取不到 code 时抛出可读错误（由登录页统一提示）。
 */
/**
 * 企微未绑定员工账号且服务端未开启 OAuth 授权（或非企微环境/缺 bindToken）时，
 * 登录页的回落状态：只切到微信 Tab 并展示引导文案，由用户手动点击「微信登录」/「账号登录」。
 * 注意：不能在网络回调等异步上下文中自动调用 wxLogin —— getUserProfile 必须由用户 tap 手势触发。
 */
export function getQywxLegacyFallbackState(): {
	activeTab: "wx";
	loginStep: number;
	bindError: string;
	qywxOauthPrompt: boolean;
	qywxBindGuide: string;
} {
	return {
		activeTab: "wx",
		loginStep: 1,
		bindError: "",
		qywxOauthPrompt: false,
		qywxBindGuide: QYWX_NOT_BOUND_GUIDE,
	};
}

/**
 * 企微未绑定员工账号 + 成员未绑定个人微信（wx.login 失败/取不到 code）时的回落状态：
 * 不得走任何微信登录回落（页面同时隐藏「使用微信登录」按钮），改为引导使用「账号登录」。
 */
export function getQywxWxNotBoundFallbackState(): {
	activeTab: "wx";
	loginStep: number;
	bindError: string;
	qywxOauthPrompt: boolean;
	qywxBindGuide: string;
} {
	return {
		activeTab: "wx",
		loginStep: 1,
		bindError: "",
		qywxOauthPrompt: false,
		qywxBindGuide: QYWX_WX_NOT_BOUND_GUIDE,
	};
}

/**
 * 微信登录调用顺序：
 * 1) 先同步发起 miniLogin（内部 wx.getUserProfile 需要 tap 手势）；
 * 2) 拿到授权结果后再取企微 code/bindToken；
 * 3) 拼装绑定参数随 mini 登录请求携带。
 */
export async function runWxLoginSequence(deps: {
	miniLogin: () => Promise<{ code: string; [key: string]: any }>;
	ensureQywxCode: () => Promise<void>;
	getBindParams: () => { qywxBindToken?: string; qywxCode?: string };
}): Promise<{
	res: { code: string; [key: string]: any };
	bindParams: { qywxBindToken?: string; qywxCode?: string };
}> {
	const res = await deps.miniLogin();
	await deps.ensureQywxCode();
	return { res, bindParams: deps.getBindParams() };
}

export async function fetchFreshWxLoginCode(
	getCode: () => Promise<string | undefined | null>,
	fallbackMessage = "微信登录失败，请重试"
): Promise<string> {
	const code = await getCode();
	if (typeof code !== "string" || !code.trim()) {
		throw { message: fallbackMessage };
	}
	return code;
}

/**
 * 从业务失败对象提取短时 bindToken（服务端 QYWX_NOT_BOUND 响应 data.bindToken）
 */
export function getQywxBindToken(err: any): string {
	const token = err?.data?.bindToken ?? err?.bindToken;
	return typeof token === "string" ? token : "";
}

/**
 * 企微绑定请求参数：优先携带短时 bindToken（不跨请求复用一次性 qywxCode），
 * 仅在拿不到 bindToken 时回退旧 qywxCode 路径
 */
export function getQywxBindParams(
	qywxBindToken: string,
	qywxCode: string
): { qywxBindToken?: string; qywxCode?: string } {
	if (qywxBindToken) {
		return { qywxBindToken };
	}
	if (qywxCode) {
		return { qywxCode };
	}
	return {};
}

/**
 * 从错误对象中提取可读提示：兼容服务端/请求层 { message } 与微信回调 { msg } 两种字段
 */
export function getLoginErrorMessage(err: any, fallback: string): string {
	const msg = err?.message || err?.msg;
	return typeof msg === "string" && msg.trim() ? msg : fallback;
}

/**
 * 是否企业微信登录未绑定员工账号：
 * 优先按业务码 code 判断；兼容仅带「未绑定员工账号」文案的返回形态
 */
export function isQywxNotBoundError(err: any): boolean {
	if (!err) {
		return false;
	}
	if (err.code === QYWX_NOT_BOUND_CODE) {
		return true;
	}
	const msg = err.message || err.msg;
	return typeof msg === "string" && msg.includes("未绑定员工账号");
}

/**
 * 企业微信登录入口文案：企微客户端内展示「企业微信登录」，普通微信内展示「微信登录」
 */
export function getWxEntryLabel(inWorkEnv: boolean): string {
	return inWorkEnv ? "企业微信登录" : "微信登录";
}

/**
 * 企业微信登录失败提示：未绑定返回专属引导文案，其余错误取 err 字段并兜底
 */
export function getQywxLoginErrorMessage(err: any): string {
	if (isQywxNotBoundError(err)) {
		return getLoginErrorMessage(err, "企业微信账号未绑定员工账号，请使用微信或账号密码登录");
	}
	return getLoginErrorMessage(err, "企业微信登录失败，请重试");
}

/**
 * 微信登录失败提示：企微客户端内微信授权常不可用，兜底引导改用「账号登录」
 * （账号登录同样携带 qywxCode，可顺手绑定企微 userid）
 */
export function getWxLoginErrorMessage(err: any, inWorkEnv: boolean): string {
	const base = getLoginErrorMessage(err, "微信登录失败，请重试");
	if (!inWorkEnv) {
		return base;
	}
	return `${base}，请改用「账号登录」完成登录`;
}

/** 企业微信 OAuth2 授权未返回/无法匹配员工档案时的通用引导文案 */
export const QYWX_OAUTH_GUIDE =
	"当前企业微信账号尚未匹配员工档案，请完成手机号授权以绑定员工账号；若授权失败，可改用其他方式登录";

/**
 * 是否应走企业微信 OAuth2 授权手机号流程（服务端 QYWX_NOT_BOUND 响应 data.oauthEnabled）
 * 缺省或非 true 均按关闭处理，保持旧服务端回落微信登录的兼容行为
 */
export function getQywxOauthEnabled(err: any): boolean {
	const enabled = err?.data?.oauthEnabled ?? err?.oauthEnabled;
	return enabled === true;
}

/**
 * 拼接企业微信 OAuth2 授权 H5 入口地址：
 * <mono API 基址>/app/staff/login/qywx-oauth/start
 * 授权页归属 mono 集团员工企微应用（后端自行生成签名 state → 302 企微授权 → 回调匹配并写入员工档案），
 * 兼容 dev 无 /api 前缀（如 http://127.0.0.1:8082）与 staging/prod 带 /api 前缀（如 https://yima.classmaster.cn/api），
 * 无需 bindToken 参数；bindToken 仅保留给微信/账号登录回落携带绑定。
 */
export function buildQywxOauthStartUrl(apiBaseUrl: string): string {
	const base = String(apiBaseUrl || "")
		.trim()
		.replace(/\/+$/, "");
	if (!base) {
		return "";
	}
	return `${base}/app/staff/login/qywx-oauth/start`;
}

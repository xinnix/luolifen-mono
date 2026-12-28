import { afterEach, describe, expect, it, vi } from "vitest";
import {
	OPEN_CHAT_ENV_UNSUPPORTED_TOAST,
	OPEN_CHAT_FAILED_TOAST,
	OPEN_CHAT_LOGIN_FAILED_TOAST,
	OPEN_CHAT_NO_EXTERNAL_USER_TOAST,
	hasQyOpenChatApi,
	openCustomerChat,
} from "./open-customer-chat";

interface QyCallRecord {
	api: "login" | "openEnterpriseChat";
	options: any;
}

/** 构造可控的 wx.qy 假对象：按 call 顺序记录，并可配置各步成功/失败 */
function makeWx(options: {
	loginFail?: any;
	openFail?: any;
	loginThrow?: any;
	openThrow?: any;
	/** login 挂起，用于验证 in-flight 互斥 */
	loginPending?: boolean;
} = {}) {
	const calls: QyCallRecord[] = [];
	const qy = {
		login: vi.fn((opts: any) => {
			calls.push({ api: "login", options: opts });
			if (options.loginThrow) throw options.loginThrow;
			if (options.loginPending) return;
			if (options.loginFail) opts.fail?.(options.loginFail);
			else opts.success?.({ code: "code-1" });
		}),
		openEnterpriseChat: vi.fn((opts: any) => {
			calls.push({ api: "openEnterpriseChat", options: opts });
			if (options.openThrow) throw options.openThrow;
			if (options.openFail) opts.fail?.(options.openFail);
			else opts.success?.({});
		}),
	};
	return { wx: { qy }, calls, qy };
}

const baseDeps = () => ({
	toast: vi.fn(),
	isExperience: () => false,
	experienceToast: vi.fn(),
	warn: vi.fn(),
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("hasQyOpenChatApi 环境判定", () => {
	it("wx.qy 同时具备 login 与 openEnterpriseChat 才可用", () => {
		const { wx } = makeWx();
		expect(hasQyOpenChatApi(wx)).toBe(true);
	});

	it("缺少 wx / wx.qy 或任一 API 返回 false", () => {
		expect(hasQyOpenChatApi(null)).toBe(false);
		expect(hasQyOpenChatApi(undefined)).toBe(false);
		expect(hasQyOpenChatApi({})).toBe(false);
		expect(hasQyOpenChatApi({ qy: null })).toBe(false);
		expect(hasQyOpenChatApi({ qy: { login: () => undefined } })).toBe(false);
		expect(hasQyOpenChatApi({ qy: { openEnterpriseChat: () => undefined } })).toBe(false);
	});
});

describe("企微内打开顾客单聊", () => {
	it("先 wx.qy.login 再 openEnterpriseChat，参数按契约传空串与字符串", async () => {
		const { wx, calls } = makeWx();
		const deps = baseDeps();

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("opened");
		expect(calls.map((c) => c.api)).toEqual(["login", "openEnterpriseChat"]);
		const openOpts = calls[1].options;
		expect(openOpts.externalUserIds).toBe("wm_ext_001");
		expect(typeof openOpts.externalUserIds).toBe("string");
		expect(openOpts.userIds).toBe("");
		expect(openOpts.groupName).toBe("");
		expect(openOpts.chatId).toBe("");
		// 成功无提示
		expect(deps.toast).not.toHaveBeenCalled();
		expect(deps.experienceToast).not.toHaveBeenCalled();
		expect(deps.warn).not.toHaveBeenCalled();
	});

	it("externalUserId 前后空白会裁掉后再传给企微", async () => {
		const { wx, calls } = makeWx();
		const deps = baseDeps();

		const result = await openCustomerChat("  wm_ext_002  ", { ...deps, wx });

		expect(result).toBe("opened");
		expect(calls[1].options.externalUserIds).toBe("wm_ext_002");
	});

	it("login 失败：提示可读错误、记录 warn、不调用打开会话、不抛错", async () => {
		const { wx, calls } = makeWx({
			loginFail: { errMsg: "qy.login:fail session expired" },
		});
		const deps = baseDeps();

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("login-failed");
		expect(calls.map((c) => c.api)).toEqual(["login"]);
		expect(deps.toast).toHaveBeenCalledWith(OPEN_CHAT_LOGIN_FAILED_TOAST);
		expect(deps.warn).toHaveBeenCalled();
		expect(String(deps.warn.mock.calls[0].join(" "))).toContain(
			"qy.login:fail session expired"
		);
	});

	it("openEnterpriseChat 失败：提示可读错误、记录 warn、不抛错", async () => {
		const { wx, calls } = makeWx({
			openFail: { errMsg: "openEnterpriseChat:fail no permission" },
		});
		const deps = baseDeps();

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("open-failed");
		expect(calls.map((c) => c.api)).toEqual(["login", "openEnterpriseChat"]);
		expect(deps.toast).toHaveBeenCalledWith(OPEN_CHAT_FAILED_TOAST);
		expect(deps.warn).toHaveBeenCalled();
		expect(String(deps.warn.mock.calls[0].join(" "))).toContain(
			"openEnterpriseChat:fail no permission"
		);
	});

	it("wx.qy API 同步抛错也不崩，按对应阶段失败处理", async () => {
		const loginThrowWx = makeWx({ loginThrow: new Error("boom-login") });
		const deps1 = baseDeps();
		expect(
			await openCustomerChat("wm_ext_001", { ...deps1, wx: loginThrowWx.wx })
		).toBe("login-failed");
		expect(deps1.toast).toHaveBeenCalledWith(OPEN_CHAT_LOGIN_FAILED_TOAST);

		const openThrowWx = makeWx({ openThrow: new Error("boom-open") });
		const deps2 = baseDeps();
		expect(
			await openCustomerChat("wm_ext_001", { ...deps2, wx: openThrowWx.wx })
		).toBe("open-failed");
		expect(deps2.toast).toHaveBeenCalledWith(OPEN_CHAT_FAILED_TOAST);
	});

	it("并发重复点击：第二次直接返回 in-flight，不重复调企微 API", async () => {
		const { wx, qy } = makeWx({ loginPending: true });
		const deps = baseDeps();

		const first = openCustomerChat("wm_ext_001", { ...deps, wx });
		const second = await openCustomerChat("wm_ext_001", { ...deps, wx });
		expect(second).toBe("in-flight");

		// 手动放行挂起的 login
		const loginOpts = qy.login.mock.calls[0][0];
		loginOpts.success?.({ code: "code-1" });
		expect(await first).toBe("opened");
		expect(qy.login).toHaveBeenCalledTimes(1);
		expect(qy.openEnterpriseChat).toHaveBeenCalledTimes(1);
	});
});

describe("externalUserId 为空", () => {
	it("企微环境内空串 / 空白：提示未关联企微，不调任何企微 API", async () => {
		for (const empty of ["", "   "]) {
			const { wx, calls } = makeWx();
			const deps = baseDeps();
			const result = await openCustomerChat(empty, { ...deps, wx });
			expect(result).toBe("missing-external-id");
			expect(calls).toHaveLength(0);
			expect(deps.toast).toHaveBeenCalledWith(OPEN_CHAT_NO_EXTERNAL_USER_TOAST);
		}
	});
});

describe("普通微信 / H5 等非企微环境降级", () => {
	it("无 wx 对象或 wx.qy 缺能力：toast 引导在企微客户端内打开，不抛错", async () => {
		for (const wx of [null, undefined, {}, { qy: { login: () => undefined } }]) {
			const deps = baseDeps();
			const result = await openCustomerChat("wm_ext_001", { ...deps, wx });
			expect(result).toBe("env-unsupported");
			expect(deps.toast).toHaveBeenCalledWith(OPEN_CHAT_ENV_UNSUPPORTED_TOAST);
		}
	});
});

describe("体验模式", () => {
	it("体验模式给出体验提示，不调用企微 API，不弹真实错误", async () => {
		const { wx, calls } = makeWx();
		const deps = { ...baseDeps(), isExperience: () => true };

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("experience");
		expect(deps.experienceToast).toHaveBeenCalledTimes(1);
		expect(deps.toast).not.toHaveBeenCalled();
		expect(calls).toHaveLength(0);
	});

	it("体验模式优先于非企微环境判定（H5 体验态也能演示提示）", async () => {
		const deps = { ...baseDeps(), isExperience: () => true };
		const result = await openCustomerChat("wm_ext_001", { ...deps, wx: null });
		expect(result).toBe("experience");
		expect(deps.experienceToast).toHaveBeenCalledTimes(1);
		expect(deps.toast).not.toHaveBeenCalled();
	});
});

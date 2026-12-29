import { afterEach, describe, expect, it, vi } from "vitest";

// 隔离请求封装（qy-session 静态引入 staff-qywx，其依赖链会拉起 uni 运行时）；
// 本文件用例均注入 refreshSession，默认路径由 qy-session.test.ts 覆盖。
vi.mock("/@/cool/service/staff-qywx", () => ({
	staffQywxRefreshSession: vi.fn(async () => ({ ok: true, userid: "zhangsan" })),
}));

import {
	OPEN_CHAT_ENV_UNSUPPORTED_TOAST,
	OPEN_CHAT_FAILED_TOAST,
	OPEN_CHAT_FAIL_MODAL_TITLE,
	OPEN_CHAT_LOGIN_FAILED_TOAST,
	OPEN_CHAT_NO_EXTERNAL_USER_TOAST,
	OPEN_CHAT_SESSION_REFRESH_FAILED_TOAST,
	buildOpenChatDiagnostic,
	hasQyOpenChatApi,
	openCustomerChat,
} from "./open-customer-chat";
import { staffQywxRefreshSession } from "/@/cool/service/staff-qywx";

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

const fakeSystemInfo = () => ({
	environment: "wxwork",
	brand: "iPhone",
	model: "iPhone 13",
	system: "iOS 17.0",
	version: "8.0.50",
	SDKVersion: "3.4.0",
	platform: "ios",
	windowWidth: 390,
});

const baseDeps = () => ({
	toast: vi.fn(),
	isExperience: () => false,
	experienceToast: vi.fn(),
	warn: vi.fn(),
	showModal: vi.fn(),
	setClipboardData: vi.fn((opts: any) => opts?.success?.()),
	systemInfo: vi.fn(fakeSystemInfo),
	refreshSession: vi.fn(async (_code: string) => ({
		ok: true,
		userid: "zhangsan",
	})),
});

/** 取出最近一次 showModal 的配置对象 */
function lastModalOptions(deps: ReturnType<typeof baseDeps>): any {
	return deps.showModal.mock.calls[0]?.[0];
}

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

	it("调用顺序严格为 wx.qy.login → 服务端刷新会话 → openEnterpriseChat", async () => {
		const { wx, calls, qy } = makeWx();
		const deps = baseDeps();

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("opened");
		expect(deps.refreshSession).toHaveBeenCalledTimes(1);
		expect(deps.refreshSession).toHaveBeenCalledWith("code-1");
		expect(calls.map((c) => c.api)).toEqual(["login", "openEnterpriseChat"]);
		const loginAt = qy.login.mock.invocationCallOrder[0];
		const refreshAt = (deps.refreshSession as any).mock.invocationCallOrder[0];
		const openAt = qy.openEnterpriseChat.mock.invocationCallOrder[0];
		expect(loginAt).toBeLessThan(refreshAt);
		expect(refreshAt).toBeLessThan(openAt);
	});

	it("未注入 refreshSession 时走默认封装 staffQywxRefreshSession（静态引入的真实调用路径）", async () => {
		const refreshMock = vi.mocked(staffQywxRefreshSession);
		refreshMock.mockResolvedValueOnce({ ok: true, userid: "zhangsan" });
		const { wx, calls } = makeWx();
		const deps = baseDeps();
		delete (deps as any).refreshSession;

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("opened");
		expect(refreshMock).toHaveBeenCalledWith("code-1");
		expect(calls.map((c) => c.api)).toEqual(["login", "openEnterpriseChat"]);
		expect(deps.showModal).not.toHaveBeenCalled();
	});

	it("服务端刷新会话失败：返回 session-refresh-failed，不调用 openEnterpriseChat，弹诊断弹窗", async () => {
		const { wx, calls, qy } = makeWx();
		const deps = baseDeps();
		deps.refreshSession = vi.fn(async () => {
			throw { message: "企业微信登录凭证无效或已过期，请重试" };
		});

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("session-refresh-failed");
		expect(calls.map((c) => c.api)).toEqual(["login"]);
		expect(qy.openEnterpriseChat).not.toHaveBeenCalled();
		expect(deps.showModal).toHaveBeenCalledTimes(1);
		const modal = lastModalOptions(deps);
		expect(modal.title).toBe(OPEN_CHAT_FAIL_MODAL_TITLE);
		expect(modal.confirmText).toBe("复制");
		expect(modal.cancelText).toBe("关闭");
		expect(modal.content).toContain("刷新企微会话（服务端 code2Session）");
		expect(modal.content).toContain("企业微信登录凭证无效或已过期，请重试");
		expect(modal.content).toContain("wm_ext_001");
		expect(modal.content).toContain("login=有");
		expect(modal.content).toContain("openEnterpriseChat=有");
		expect(modal.content).toContain("系统信息：");
		expect(modal.content).toContain("environment=wxwork");
		expect(deps.warn).toHaveBeenCalled();
		expect(String(deps.warn.mock.calls[0].join(" "))).toContain(
			"企业微信登录凭证无效或已过期，请重试"
		);
	});

	it("服务端刷新返回 ok:false 也按 session-refresh-failed 处理，不打开会话", async () => {
		const { wx, qy } = makeWx();
		const deps = baseDeps();
		deps.refreshSession = vi.fn(async () => ({ ok: false }));

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("session-refresh-failed");
		expect(qy.openEnterpriseChat).not.toHaveBeenCalled();
		expect(deps.showModal).toHaveBeenCalledTimes(1);
		expect(lastModalOptions(deps).content).toContain("刷新企微会话");
	});

	it("wx.qy.login 成功但未返回 code：按 login-failed 处理，不调刷新与打开会话", async () => {
		const calls: string[] = [];
		const wx = {
			qy: {
				login: vi.fn((opts: any) => {
					calls.push("login");
					opts.success?.({});
				}),
				openEnterpriseChat: vi.fn(() => calls.push("open")),
			},
		};
		const deps = baseDeps();

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("login-failed");
		expect(calls).toEqual(["login"]);
		expect(deps.refreshSession).not.toHaveBeenCalled();
		expect(lastModalOptions(deps).content).toContain("企业微信登录未返回凭证");
	});

	it("externalUserId 前后空白会裁掉后再传给企微", async () => {
		const { wx, calls } = makeWx();
		const deps = baseDeps();

		const result = await openCustomerChat("  wm_ext_002  ", { ...deps, wx });

		expect(result).toBe("opened");
		expect(calls[1].options.externalUserIds).toBe("wm_ext_002");
	});

	it("login 失败：弹诊断弹窗（含阶段与 errMsg）、记录 warn、不调用打开会话、不抛错", async () => {
		const { wx, calls } = makeWx({
			loginFail: { errMsg: "qy.login:fail session expired" },
		});
		const deps = baseDeps();

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("login-failed");
		expect(calls.map((c) => c.api)).toEqual(["login"]);
		expect(deps.toast).not.toHaveBeenCalled();
		expect(deps.showModal).toHaveBeenCalledTimes(1);
		const modal = lastModalOptions(deps);
		expect(modal.title).toBe(OPEN_CHAT_FAIL_MODAL_TITLE);
		expect(modal.confirmText).toBe("复制");
		expect(modal.cancelText).toBe("关闭");
		expect(modal.content).toContain("wx.qy.login");
		expect(modal.content).toContain("qy.login:fail session expired");
		expect(modal.content).toContain("wm_ext_001");
		expect(deps.warn).toHaveBeenCalled();
		expect(String(deps.warn.mock.calls[0].join(" "))).toContain(
			"qy.login:fail session expired"
		);
	});

	it("openEnterpriseChat 失败：弹诊断弹窗（含阶段与 errMsg）、记录 warn、不抛错", async () => {
		const { wx, calls } = makeWx({
			openFail: { errMsg: "openEnterpriseChat:fail no permission" },
		});
		const deps = baseDeps();

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("open-failed");
		expect(calls.map((c) => c.api)).toEqual(["login", "openEnterpriseChat"]);
		expect(deps.toast).not.toHaveBeenCalled();
		expect(deps.showModal).toHaveBeenCalledTimes(1);
		const modal = lastModalOptions(deps);
		expect(modal.title).toBe(OPEN_CHAT_FAIL_MODAL_TITLE);
		expect(modal.content).toContain("wx.qy.openEnterpriseChat");
		expect(modal.content).toContain("openEnterpriseChat:fail no permission");
		expect(modal.content).toContain("wm_ext_001");
		expect(deps.warn).toHaveBeenCalled();
		expect(String(deps.warn.mock.calls[0].join(" "))).toContain(
			"openEnterpriseChat:fail no permission"
		);
	});

	it("wx.qy API 同步抛错也不崩，按对应阶段失败处理并弹诊断弹窗", async () => {
		const loginThrowWx = makeWx({ loginThrow: new Error("boom-login") });
		const deps1 = baseDeps();
		expect(
			await openCustomerChat("wm_ext_001", { ...deps1, wx: loginThrowWx.wx })
		).toBe("login-failed");
		expect(deps1.showModal).toHaveBeenCalledTimes(1);
		expect(lastModalOptions(deps1).content).toContain("boom-login");

		const openThrowWx = makeWx({ openThrow: new Error("boom-open") });
		const deps2 = baseDeps();
		expect(
			await openCustomerChat("wm_ext_001", { ...deps2, wx: openThrowWx.wx })
		).toBe("open-failed");
		expect(deps2.showModal).toHaveBeenCalledTimes(1);
		expect(lastModalOptions(deps2).content).toContain("boom-open");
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

describe("失败诊断弹窗内容与复制", () => {
	it("弹窗内容包含阶段、errMsg、externalUserId、体验模式、wx.qy 能力与系统信息", async () => {
		const { wx } = makeWx({
			loginFail: { errMsg: "qy.login:fail session expired" },
		});
		const deps = baseDeps();

		await openCustomerChat("wm_ext_009", { ...deps, wx });

		const modal = lastModalOptions(deps);
		expect(modal.title).toBe(OPEN_CHAT_FAIL_MODAL_TITLE);
		expect(modal.content).toContain("企微登录 wx.qy.login");
		expect(modal.content).toContain("qy.login:fail session expired");
		expect(modal.content).toContain("wm_ext_009");
		expect(modal.content).toContain("体验模式：否");
		expect(modal.content).toContain("login=有");
		expect(modal.content).toContain("openEnterpriseChat=有");
		expect(modal.content).toContain("environment=wxwork");
		expect(modal.content).toContain("brand=iPhone");
		expect(modal.content).toContain("model=iPhone 13");
		expect(modal.content).toContain("system=iOS 17.0");
		expect(modal.content).toContain("version=8.0.50");
		expect(modal.content).toContain("SDKVersion=3.4.0");
		expect(modal.content).toContain("platform=ios");
		expect(deps.systemInfo).toHaveBeenCalled();
	});

	it("点「复制」把整段诊断信息写入剪贴板并 toast 已复制；点「关闭」不复制", async () => {
		const { wx } = makeWx({
			openFail: { errMsg: "openEnterpriseChat:fail no permission" },
		});
		const deps = baseDeps();

		await openCustomerChat("wm_ext_001", { ...deps, wx });
		const modal = lastModalOptions(deps);

		// 点取消（关闭）：不写剪贴板
		modal.success?.({ confirm: false, cancel: true });
		expect(deps.setClipboardData).not.toHaveBeenCalled();

		// 点确认（复制）：写入完整诊断并 toast 已复制
		modal.success?.({ confirm: true, cancel: false });
		expect(deps.setClipboardData).toHaveBeenCalledTimes(1);
		const clipboardArg = deps.setClipboardData.mock.calls[0][0];
		expect(clipboardArg.data).toContain("打开会话 wx.qy.openEnterpriseChat");
		expect(clipboardArg.data).toContain("openEnterpriseChat:fail no permission");
		expect(clipboardArg.data).toContain("wm_ext_001");
		expect(deps.toast).toHaveBeenCalledWith("已复制");
	});

	it("复制失败静默不阻塞，不 toast 也不抛错", async () => {
		const { wx } = makeWx({ loginFail: { errMsg: "qy.login:fail" } });
		const deps = baseDeps();
		deps.setClipboardData = vi.fn((opts: any) => opts?.fail?.({ errMsg: "clipboard:fail" }));

		await openCustomerChat("wm_ext_001", { ...deps, wx });
		expect(() => lastModalOptions(deps).success?.({ confirm: true })).not.toThrow();
		expect(deps.setClipboardData).toHaveBeenCalledTimes(1);
		expect(deps.toast).not.toHaveBeenCalled();
	});

	it("errMsg 规范化支持 {errMsg} / {message} / {msg} / 字符串", () => {
		const { wx } = makeWx();
		const base = {
			stage: "login" as const,
			externalUserId: "wm_ext_001",
			wxObj: wx,
			experience: false,
			systemInfo: fakeSystemInfo,
		};
		expect(buildOpenChatDiagnostic({ ...base, err: { errMsg: "e-errMsg" } })).toContain(
			"原始错误：e-errMsg"
		);
		expect(buildOpenChatDiagnostic({ ...base, err: { message: "e-message" } })).toContain(
			"原始错误：e-message"
		);
		expect(buildOpenChatDiagnostic({ ...base, err: { msg: "e-msg" } })).toContain(
			"原始错误：e-msg"
		);
		expect(buildOpenChatDiagnostic({ ...base, err: "e-string" })).toContain(
			"原始错误：e-string"
		);
	});

	it("系统信息读取异常不崩，诊断中降级显示", async () => {
		const { wx } = makeWx({ loginFail: { errMsg: "qy.login:fail" } });
		const deps = baseDeps();
		deps.systemInfo = vi.fn(() => {
			throw new Error("sysinfo-boom");
		});

		const result = await openCustomerChat("wm_ext_001", { ...deps, wx });

		expect(result).toBe("login-failed");
		expect(lastModalOptions(deps).content).toContain("系统信息：读取失败");
	});

	it("弹窗本身无法打开时降级回原 toast，不阻塞返回结果", async () => {
		const { wx } = makeWx({ loginFail: { errMsg: "qy.login:fail" } });
		const deps = baseDeps();
		deps.showModal = vi.fn((opts: any) => opts?.fail?.({ errMsg: "showModal:fail" }));

		const loginRes = await openCustomerChat("wm_ext_001", { ...deps, wx });
		expect(loginRes).toBe("login-failed");
		expect(deps.toast).toHaveBeenCalledWith(OPEN_CHAT_LOGIN_FAILED_TOAST);

		const openWx = makeWx({ openFail: { errMsg: "openEnterpriseChat:fail" } });
		const openDeps = baseDeps();
		openDeps.showModal = vi.fn(() => {
			throw new Error("showModal-throw");
		});
		const openRes = await openCustomerChat("wm_ext_001", { ...openDeps, wx: openWx.wx });
		expect(openRes).toBe("open-failed");
		expect(openDeps.toast).toHaveBeenCalledWith(OPEN_CHAT_FAILED_TOAST);

		const refreshDeps = baseDeps();
		refreshDeps.refreshSession = vi.fn(async () => {
			throw new Error("refresh-boom");
		});
		refreshDeps.showModal = vi.fn((opts: any) => opts?.fail?.({ errMsg: "showModal:fail" }));
		const refreshRes = await openCustomerChat("wm_ext_001", {
			...refreshDeps,
			wx: makeWx().wx,
		});
		expect(refreshRes).toBe("session-refresh-failed");
		expect(refreshDeps.toast).toHaveBeenCalledWith(
			OPEN_CHAT_SESSION_REFRESH_FAILED_TOAST
		);
	});

	it("体验模式 / 非企微环境 / externalUserId 为空 / in-flight 均不弹诊断弹窗", async () => {
		// 体验模式
		const expDeps = { ...baseDeps(), isExperience: () => true };
		expect(
			await openCustomerChat("wm_ext_001", { ...expDeps, wx: makeWx().wx })
		).toBe("experience");
		expect(expDeps.showModal).not.toHaveBeenCalled();

		// 非企微环境
		const envDeps = baseDeps();
		expect(await openCustomerChat("wm_ext_001", { ...envDeps, wx: null })).toBe(
			"env-unsupported"
		);
		expect(envDeps.showModal).not.toHaveBeenCalled();

		// externalUserId 为空
		const emptyDeps = baseDeps();
		expect(
			await openCustomerChat("  ", { ...emptyDeps, wx: makeWx().wx })
		).toBe("missing-external-id");
		expect(emptyDeps.showModal).not.toHaveBeenCalled();

		// in-flight
		const { wx, qy } = makeWx({ loginPending: true });
		const flightDeps = baseDeps();
		const first = openCustomerChat("wm_ext_001", { ...flightDeps, wx });
		expect(await openCustomerChat("wm_ext_001", { ...flightDeps, wx })).toBe("in-flight");
		expect(flightDeps.showModal).not.toHaveBeenCalled();
		qy.login.mock.calls[0][0].success?.({ code: "code-1" });
		expect(await first).toBe("opened");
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

import { beforeEach, describe, expect, it, vi } from "vitest";

// 只替换最底层 service.request 与体验模式分支：staff-qywx、qy-session 本体均走真实代码，
// 覆盖「默认 refreshSession → staffQywxRefreshSession → service.request」整条调用链，
// 防止再次出现动态 import 被降级成路径字符串导致方法不存在的线上故障。
const { requestMock, experienceLegacyRequestMock } = vi.hoisted(() => ({
	requestMock: vi.fn(),
	experienceLegacyRequestMock: vi.fn(),
}));

vi.mock("/@/cool/service/index", () => ({
	service: { request: requestMock },
}));
vi.mock("/@/mock/experience/state", () => ({
	isExperienceActive: () => false,
}));
vi.mock("/@/cool/service/experience", () => ({
	experienceLegacyRequest: experienceLegacyRequestMock,
}));

import {
	STAFF_QYWX_SESSION_PATH,
	staffQywxRefreshSession,
} from "/@/cool/service/staff-qywx";
import {
	QY_SESSION_REFRESH_FAILED_MESSAGE,
	QySessionError,
	refreshQySession,
} from "/@/utils/qy-session";

/** 构造可控的 wx.qy 假对象：记录 login 调用顺序，可配置失败 */
function makeWx(options: { loginFail?: any; code?: string } = {}) {
	const order: string[] = [];
	const qy = {
		login: vi.fn((opts: any) => {
			order.push("login");
			if (options.loginFail) opts.fail?.(options.loginFail);
			else opts.success?.({ code: options.code ?? "code-1" });
		}),
	};
	return { wx: { qy }, qy, order };
}

beforeEach(() => {
	requestMock.mockReset();
	experienceLegacyRequestMock.mockReset();
});

describe("staffQywxRefreshSession 接口封装", () => {
	it("POST app/staff/qywx/session，body 带 code，不带前导斜杠（避免 //app 双斜杠）", async () => {
		requestMock.mockResolvedValueOnce({ ok: true, userid: "  zhangsan  " });

		const res = await staffQywxRefreshSession("code-abc");

		expect(STAFF_QYWX_SESSION_PATH).toBe("app/staff/qywx/session");
		expect(requestMock).toHaveBeenCalledTimes(1);
		expect(requestMock).toHaveBeenCalledWith({
			url: "app/staff/qywx/session",
			method: "POST",
			data: { code: "code-abc" },
		});
		expect(res).toEqual({ ok: true, userid: "zhangsan" });
	});

	it("响应归一：缺 ok 视为成功，ok:false 保持 false，空 userid 归一为 undefined", async () => {
		requestMock.mockResolvedValueOnce({ userid: "  " });
		await expect(staffQywxRefreshSession("code-1")).resolves.toEqual({
			ok: true,
			userid: undefined,
		});

		requestMock.mockResolvedValueOnce({ ok: false });
		await expect(staffQywxRefreshSession("code-1")).resolves.toEqual({
			ok: false,
			userid: undefined,
		});

		requestMock.mockResolvedValueOnce(null);
		await expect(staffQywxRefreshSession("code-1")).resolves.toEqual({
			ok: true,
			userid: undefined,
		});
	});

	it("体验模式走 experienceLegacyRequest，不触碰真实请求", async () => {
		vi.resetModules();
		// 单独验证体验分支：重新加载模块并把 isExperienceActive 置为 true
		vi.doMock("/@/mock/experience/state", () => ({ isExperienceActive: () => true }));
		experienceLegacyRequestMock.mockResolvedValueOnce({ ok: true, userid: "exp-user" });
		const mod = await import("/@/cool/service/staff-qywx");

		await expect(mod.staffQywxRefreshSession("code-exp")).resolves.toEqual({
			ok: true,
			userid: "exp-user",
		});
		expect(experienceLegacyRequestMock).toHaveBeenCalledWith(
			"app/staff/qywx/session",
			{ code: "code-exp" },
			"POST"
		);
		expect(requestMock).not.toHaveBeenCalled();
		vi.doUnmock("/@/mock/experience/state");
		vi.resetModules();
	});
});

describe("refreshQySession 默认路径（不注入 refreshSession）", () => {
	it("wx.qy.login 取 code 后调用默认封装 → 真实发出 POST app/staff/qywx/session", async () => {
		const { wx, order } = makeWx({ code: "code-real" });
		const loginSpy = wx.qy.login;
		requestMock.mockImplementationOnce(async () => {
			order.push("request");
			return { ok: true, userid: "zhangsan" };
		});

		const res = await refreshQySession({ wx });

		expect(loginSpy).toHaveBeenCalledTimes(1);
		expect(order).toEqual(["login", "request"]);
		expect(requestMock).toHaveBeenCalledWith({
			url: "app/staff/qywx/session",
			method: "POST",
			data: { code: "code-real" },
		});
		expect(res.code).toBe("code-real");
		expect(res.userid).toBe("zhangsan");
	});

	it("服务端请求 reject（如 401/业务错误）包装为 session-refresh 阶段 QySessionError", async () => {
		requestMock.mockRejectedValueOnce({
			message: "企业微信登录凭证无效或已过期，请重试",
		});
		const { wx } = makeWx();
		const warn = vi.fn();

		const err: any = await refreshQySession({ wx, warn }).catch((e) => e);

		expect(err).toBeInstanceOf(QySessionError);
		expect(err.stage).toBe("session-refresh");
		expect(err.errMsg).toBe("企业微信登录凭证无效或已过期，请重试");
		expect(warn).toHaveBeenCalled();
	});

	it("服务端响应 ok:false 视为刷新失败，给出兜底文案", async () => {
		requestMock.mockResolvedValueOnce({ ok: false });
		const { wx } = makeWx();

		const err: any = await refreshQySession({ wx, warn: vi.fn() }).catch((e) => e);

		expect(err).toBeInstanceOf(QySessionError);
		expect(err.stage).toBe("session-refresh");
		expect(err.errMsg).toBe(QY_SESSION_REFRESH_FAILED_MESSAGE);
	});

	it("wx.qy.login 失败时不发服务端请求", async () => {
		const { wx } = makeWx({ loginFail: { errMsg: "qy.login:fail system error" } });

		const err: any = await refreshQySession({ wx }).catch((e) => e);

		expect(err).toBeInstanceOf(QySessionError);
		expect(err.stage).toBe("qy-login");
		expect(requestMock).not.toHaveBeenCalled();
	});
});

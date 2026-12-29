import { describe, expect, it, vi } from "vitest";

// 隔离请求封装（qy-session 静态引入 staff-qywx，其依赖链会拉起 uni 运行时）；
// 本文件用例均注入 refreshSession，默认路径由 qy-session.test.ts 覆盖。
vi.mock("/@/cool/service/staff-qywx", () => ({
	staffQywxRefreshSession: vi.fn(async () => ({ ok: true, userid: "zhangsan" })),
}));

import {
	CUSTOMER_DETAIL_PATH,
	CUSTOMER_LIST_PATH,
	CUSTOMER_NOT_FOUND_CODE,
	classifyFromChatError,
	detailUrlForCustomer,
	extractCustomerUserId,
	fromChatView,
	hasQyChatToolbarApi,
	isCustomerNotFoundError,
	isExternalContactContextError,
	resolveChatExternalUserId,
} from "./from-chat";
import { QySessionError } from "./qy-session";

describe("hasQyChatToolbarApi 运行环境判定", () => {
	it("wx.qy 同时具备 login 与 getCurExternalContact 才可用", () => {
		const qy = {
			login: () => undefined,
			getCurExternalContact: () => undefined,
		};
		expect(hasQyChatToolbarApi({ qy })).toBe(true);
	});

	it("缺少 wx / wx.qy 或任一 API 返回 false", () => {
		expect(hasQyChatToolbarApi(null)).toBe(false);
		expect(hasQyChatToolbarApi(undefined)).toBe(false);
		expect(hasQyChatToolbarApi({})).toBe(false);
		expect(hasQyChatToolbarApi({ qy: null })).toBe(false);
		expect(hasQyChatToolbarApi({ qy: { login: () => undefined } })).toBe(false);
		expect(hasQyChatToolbarApi({ qy: { getCurExternalContact: () => undefined } })).toBe(false);
	});
});

describe("extractCustomerUserId 响应归一", () => {
	it("兼容剥壳后的 body.userId", () => {
		expect(extractCustomerUserId({ userId: "cust-1" })).toBe("cust-1");
	});

	it("兼容未剥壳 / 多包一层的 data.userId", () => {
		expect(extractCustomerUserId({ data: { userId: "cust-2" } })).toBe("cust-2");
		expect(extractCustomerUserId({ data: { data: { userId: "cust-3" } } })).toBe("cust-3");
	});

	it("数字 id 归一为字符串，前后空白裁掉", () => {
		expect(extractCustomerUserId({ userId: "  cust-4  " })).toBe("cust-4");
		expect(extractCustomerUserId({ userId: 12345 })).toBe("12345");
		expect(extractCustomerUserId("  cust-5 ")).toBe("cust-5");
	});

	it("空值 / 缺失 / 非法形状返回空串", () => {
		expect(extractCustomerUserId(null)).toBe("");
		expect(extractCustomerUserId(undefined)).toBe("");
		expect(extractCustomerUserId({})).toBe("");
		expect(extractCustomerUserId({ userId: "" })).toBe("");
		expect(extractCustomerUserId({ userId: "   " })).toBe("");
		expect(extractCustomerUserId({ data: {} })).toBe("");
	});
});

describe("错误分支判定", () => {
	it("聊天上下文缺失：stage=context 或微信 errMsg 文案", () => {
		expect(isExternalContactContextError({ stage: "context" })).toBe(true);
		expect(
			isExternalContactContextError({
				errMsg: "getCurExternalContact:fail without context of external contact",
			})
		).toBe(true);
		expect(isExternalContactContextError({ message: "without context of external contact" })).toBe(
			true
		);
		expect(isExternalContactContextError({ errMsg: "getCurExternalContact:fail" })).toBe(true);
	});

	it("顾客未匹配：HTTP 404 或 CUSTOMER_NOT_FOUND 错误码", () => {
		expect(isCustomerNotFoundError({ statusCode: 404 })).toBe(true);
		expect(isCustomerNotFoundError({ status: 404 })).toBe(true);
		expect(
			isCustomerNotFoundError({ statusCode: 404, code: CUSTOMER_NOT_FOUND_CODE })
		).toBe(true);
		expect(isCustomerNotFoundError({ code: "customer_not_found" })).toBe(true);
	});

	it("其它错误（网络/500/未知）不误判", () => {
		expect(isExternalContactContextError({ statusCode: 500, message: "boom" })).toBe(false);
		expect(isCustomerNotFoundError({ statusCode: 500 })).toBe(false);
		expect(isCustomerNotFoundError({ statusCode: 401, code: "STAFF_SESSION_EXPIRED" })).toBe(false);
		expect(isCustomerNotFoundError(null)).toBe(false);
		expect(classifyFromChatError({ statusCode: 500 })).toBe("other");
	});

	it("classifyFromChatError 区分上下文缺失 / 未匹配 / 其它", () => {
		expect(classifyFromChatError({ stage: "context" })).toBe("context");
		expect(classifyFromChatError({ statusCode: 404 })).toBe("not-found");
		expect(classifyFromChatError({ message: "网络异常" })).toBe("other");
		expect(classifyFromChatError(null)).toBe("other");
	});
});

describe("detailUrlForCustomer 跳转地址", () => {
	it("拼接到现有顾客详情页并编码 id", () => {
		expect(detailUrlForCustomer("10001")).toBe(`${CUSTOMER_DETAIL_PATH}?id=10001`);
		expect(detailUrlForCustomer("a/b?c")).toBe(`${CUSTOMER_DETAIL_PATH}?id=a%2Fb%3Fc`);
	});
});

describe("fromChatView 页面文案与按钮", () => {
	it("非企微环境：提示从企微聊天工具栏打开 + 去顾客列表", () => {
		const v = fromChatView("env-unsupported");
		expect(v.title).toContain("请在企微客户聊天中从工具栏打开");
		expect(v.primaryLabel).toBe("去顾客列表");
		expect(v.primaryAction).toBe("go-list");
		expect(CUSTOMER_LIST_PATH).toBe("/pages/customer/list");
	});

	it("上下文缺失：提示未获取到当前聊天客户 + 去顾客列表", () => {
		const v = fromChatView("context-error");
		expect(v.title).toContain("未获取到当前聊天客户");
		expect(v.title).toContain("请从客户聊天工具栏打开");
		expect(v.primaryLabel).toBe("去顾客列表");
		expect(v.primaryAction).toBe("go-list");
	});

	it("404 未匹配：明确文案 + 去顾客列表按钮", () => {
		const v = fromChatView("not-found");
		expect(v.title).toBe("未找到对应顾客");
		expect(v.text).toContain("绑定小程序账号");
		expect(v.primaryLabel).toBe("去顾客列表");
		expect(v.primaryAction).toBe("go-list");
	});

	it("其它错误：展示具体错误并给出重试按钮", () => {
		const v = fromChatView("error", "服务暂不可用");
		expect(v.primaryLabel).toBe("重试");
		expect(v.primaryAction).toBe("retry");
		expect(v.text).toBe("服务暂不可用");
		expect(fromChatView("error").text).toBe("请稍后重试。");
	});

	it("加载中只展示轻量 loading 文案，无按钮", () => {
		const v = fromChatView("loading");
		expect(v.text).toContain("正在打开");
		expect(v.primaryAction).toBe("none");
		expect(v.secondaryAction).toBe("none");
	});

	it("未登录：引导去登录", () => {
		const v = fromChatView("need-login");
		expect(v.primaryAction).toBe("login");
	});
});

describe("resolveChatExternalUserId 刷新会话后取当前聊天客户", () => {
	/** 构造可控 wx.qy 假对象：记录调用顺序并可配置各步失败 */
	function makeWx(
		options: {
			loginFail?: any;
			loginRes?: any;
			contactFail?: any;
			contactUserId?: string;
		} = {}
	) {
		const order: string[] = [];
		const qy = {
			login: vi.fn((opts: any) => {
				order.push("login");
				if (options.loginFail) opts.fail?.(options.loginFail);
				else opts.success?.(options.loginRes ?? { code: "code-1" });
			}),
			getCurExternalContact: vi.fn((opts: any) => {
				order.push("getCurExternalContact");
				if (options.contactFail) opts.fail?.(options.contactFail);
				else opts.success?.({ userId: options.contactUserId ?? "wm_ext_001" });
			}),
		};
		return { wx: { qy }, qy, order };
	}

	it("顺序为 wx.qy.login → 服务端刷新会话 → getCurExternalContact，返回 external_userid", async () => {
		const { wx, order, qy } = makeWx();
		const refreshSession = vi.fn(async (_code: string) => {
			order.push("refresh");
			return { ok: true, userid: "zhangsan" };
		});

		await expect(
			resolveChatExternalUserId({ wx, refreshSession })
		).resolves.toBe("wm_ext_001");
		expect(order).toEqual(["login", "refresh", "getCurExternalContact"]);
		expect(refreshSession).toHaveBeenCalledWith("code-1");
		expect(qy.getCurExternalContact).toHaveBeenCalledTimes(1);
	});

	it("服务端刷新会话失败：抛 session-refresh 阶段可读错误，不调用 getCurExternalContact", async () => {
		const { wx, qy } = makeWx();
		const refreshSession = vi.fn(async () => {
			throw { message: "企业微信登录凭证无效或已过期，请重试" };
		});

		const err: any = await resolveChatExternalUserId({
			wx,
			refreshSession,
			warn: vi.fn(),
		}).catch((e) => e);

		expect(err).toBeInstanceOf(QySessionError);
		expect(err.stage).toBe("session-refresh");
		expect(err.errMsg).toContain("企业微信登录凭证无效或已过期，请重试");
		expect(qy.getCurExternalContact).not.toHaveBeenCalled();
		expect(classifyFromChatError(err)).toBe("other");
	});

	it("服务端刷新返回 ok:false 同样失败，给出可读兜底文案且不取联系人", async () => {
		const { wx, qy } = makeWx();
		const err: any = await resolveChatExternalUserId({
			wx,
			refreshSession: vi.fn(async () => ({ ok: false })),
			warn: vi.fn(),
		}).catch((e) => e);

		expect(err.stage).toBe("session-refresh");
		expect(err.errMsg).toBe("刷新企业微信会话失败，请稍后重试");
		expect(qy.getCurExternalContact).not.toHaveBeenCalled();
	});

	it("wx.qy.login 失败：抛 qy-login 阶段错误，不调刷新与 getCurExternalContact", async () => {
		const { wx, qy } = makeWx({
			loginFail: { errMsg: "qy.login:fail system error" },
		});
		const refreshSession = vi.fn();

		const err: any = await resolveChatExternalUserId({
			wx,
			refreshSession,
		}).catch((e) => e);

		expect(err.stage).toBe("qy-login");
		expect(err.errMsg).toBe("qy.login:fail system error");
		expect(refreshSession).not.toHaveBeenCalled();
		expect(qy.getCurExternalContact).not.toHaveBeenCalled();
	});

	it("刷新成功后 getCurExternalContact 上下文缺失仍归为 context", async () => {
		const { wx } = makeWx({
			contactFail: { errMsg: "getCurExternalContact:fail without context of external contact" },
		});
		const err: any = await resolveChatExternalUserId({
			wx,
			refreshSession: vi.fn(async () => ({ ok: true })),
		}).catch((e) => e);

		expect(classifyFromChatError(err)).toBe("context");
	});
});

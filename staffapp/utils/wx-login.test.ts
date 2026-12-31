import { describe, expect, it, vi } from "vitest";
import {
	QYWX_NOT_BOUND_GUIDE,
	QYWX_WX_NOT_BOUND_GUIDE,
	buildQywxOauthStartUrl,
	fetchFreshWxLoginCode,
	getLoginErrorMessage,
	getQywxBindParams,
	getQywxBindToken,
	getQywxLegacyFallbackState,
	getQywxLoginErrorMessage,
	getQywxOauthEnabled,
	getQywxWxNotBoundFallbackState,
	getWxEntryLabel,
	getWxLoginErrorMessage,
	isQywxNotBoundError,
	runWxLoginSequence,
} from "./wx-login";

describe("登录入口文案", () => {
	it("企微内展示企业微信登录，普通微信展示微信登录", () => {
		expect(getWxEntryLabel(true)).toBe("企业微信登录");
		expect(getWxEntryLabel(false)).toBe("微信登录");
	});
});

describe("企微未绑定判定", () => {
	it("按业务码 QYWX_NOT_BOUND 判定", () => {
		expect(isQywxNotBoundError({ code: "QYWX_NOT_BOUND" })).toBe(true);
		expect(
			isQywxNotBoundError({
				code: "QYWX_NOT_BOUND",
				message: "企业微信账号未绑定员工账号，请使用微信或账号密码登录",
				status: 200,
			})
		).toBe(true);
	});

	it("仅有 message/msg 含「未绑定员工账号」时兼容判定", () => {
		expect(
			isQywxNotBoundError({
				message: "企业微信账号未绑定员工账号，请使用微信或账号密码登录",
			})
		).toBe(true);
		expect(isQywxNotBoundError({ msg: "当前企业微信未绑定员工账号" })).toBe(true);
	});

	it("其他错误不触发引导", () => {
		expect(
			isQywxNotBoundError({ message: "企业微信登录不可用，请使用微信或账号密码登录" })
		).toBe(false);
		expect(isQywxNotBoundError({ code: 1001, message: "服务异常" })).toBe(false);
		expect(isQywxNotBoundError({ msg: "qy.login:fail" })).toBe(false);
		expect(isQywxNotBoundError("未绑定员工账号")).toBe(false);
		expect(isQywxNotBoundError(null)).toBe(false);
		expect(isQywxNotBoundError(undefined)).toBe(false);
	});

	it("引导文案明确提示先验证手机号完成绑定", () => {
		expect(QYWX_NOT_BOUND_GUIDE).toContain("手机号");
		expect(QYWX_NOT_BOUND_GUIDE).toContain("绑定");
	});
});

describe("登录错误提示", () => {
	it("优先取 message，其次 msg，最后兜底", () => {
		expect(getLoginErrorMessage({ message: "服务异常" }, "兜底")).toBe("服务异常");
		expect(getLoginErrorMessage({ msg: "getUserProfile:fail auth deny" }, "兜底")).toBe(
			"getUserProfile:fail auth deny"
		);
		expect(getLoginErrorMessage({}, "兜底")).toBe("兜底");
		expect(getLoginErrorMessage({ message: "   " }, "兜底")).toBe("兜底");
		expect(getLoginErrorMessage(null, "兜底")).toBe("兜底");
	});

	it("企微未绑定返回服务端 message，无 message 时使用引导兜底", () => {
		expect(
			getQywxLoginErrorMessage({
				code: "QYWX_NOT_BOUND",
				message: "手机号未匹配到员工",
			})
		).toBe("手机号未匹配到员工");
		expect(getQywxLoginErrorMessage({ code: "QYWX_NOT_BOUND" })).toBe(
			"企业微信账号未绑定员工账号，请使用微信或账号密码登录"
		);
	});

	it("企微其他失败使用通用兜底", () => {
		expect(
			getQywxLoginErrorMessage({ message: "企业微信登录不可用，请使用微信或账号密码登录" })
		).toBe("企业微信登录不可用，请使用微信或账号密码登录");
		expect(getQywxLoginErrorMessage({ msg: "qy.login:fail" })).toBe("qy.login:fail");
		expect(getQywxLoginErrorMessage(null)).toBe("企业微信登录失败，请重试");
	});

	it("微信登录失败在企微内兜底引导改用账号登录，普通环境保持原提示", () => {
		expect(getWxLoginErrorMessage({ message: "登录授权失败" }, true)).toBe(
			"登录授权失败，请改用「账号登录」完成登录"
		);
		expect(getWxLoginErrorMessage({}, true)).toBe(
			"微信登录失败，请重试，请改用「账号登录」完成登录"
		);
		expect(getWxLoginErrorMessage({ message: "登录授权失败" }, false)).toBe("登录授权失败");
		expect(getWxLoginErrorMessage(null, false)).toBe("微信登录失败，请重试");
	});
});

describe("企微 bindToken 提取与请求参数", () => {
	it("从业务失败对象 data.bindToken 提取短时令牌", () => {
		expect(
			getQywxBindToken({
				code: "QYWX_NOT_BOUND",
				message: "未绑定员工账号",
				data: { bindToken: "token-abc" },
			})
		).toBe("token-abc");
		expect(getQywxBindToken({ bindToken: "token-top" })).toBe("token-top");
		expect(getQywxBindToken({ code: "QYWX_NOT_BOUND" })).toBe("");
		expect(getQywxBindToken(null)).toBe("");
		expect(getQywxBindToken({ data: { bindToken: 123 } })).toBe("");
	});

	it("优先携带 bindToken，无 bindToken 时回退旧 qywxCode，均无则空对象", () => {
		expect(getQywxBindParams("token-abc", "code-old")).toEqual({
			qywxBindToken: "token-abc",
		});
		expect(getQywxBindParams("", "code-old")).toEqual({ qywxCode: "code-old" });
		expect(getQywxBindParams("", "")).toEqual({});
	});
});

describe("微信登录 code 每次重新获取", () => {
	it("每次调用都触发 getCode 并返回最新 code", async () => {
		let n = 0;
		const getCode = async () => `code-${++n}`;
		await expect(fetchFreshWxLoginCode(getCode)).resolves.toBe("code-1");
		await expect(fetchFreshWxLoginCode(getCode)).resolves.toBe("code-2");
		expect(n).toBe(2);
	});

	it("取不到 code 或空白时抛出可读错误", async () => {
		await expect(fetchFreshWxLoginCode(async () => "")).rejects.toMatchObject({
			message: "微信登录失败，请重试",
		});
		await expect(fetchFreshWxLoginCode(async () => "   ")).rejects.toMatchObject({
			message: "微信登录失败，请重试",
		});
		await expect(
			fetchFreshWxLoginCode(async () => undefined, "登录授权失败")
		).rejects.toMatchObject({ message: "登录授权失败" });
	});
});

describe("企微未绑定回落不自动触发微信登录", () => {
	it("回落状态只展示引导与手动按钮，不含自动登录动作", () => {
		const state = getQywxLegacyFallbackState();
		expect(state).toEqual({
			activeTab: "wx",
			loginStep: 1,
			bindError: "",
			qywxOauthPrompt: false,
			qywxBindGuide: QYWX_NOT_BOUND_GUIDE,
		});
	});

	it("成员未绑定个人微信：回落状态改为引导账号登录，不提示微信登录", () => {
		const state = getQywxWxNotBoundFallbackState();
		expect(state).toEqual({
			activeTab: "wx",
			loginStep: 1,
			bindError: "",
			qywxOauthPrompt: false,
			qywxBindGuide: QYWX_WX_NOT_BOUND_GUIDE,
		});
		expect(QYWX_WX_NOT_BOUND_GUIDE).toContain("未绑定个人微信");
		expect(QYWX_WX_NOT_BOUND_GUIDE).toContain("账号登录");
	});
});

describe("微信登录调用顺序", () => {
	it("先同步发起 miniLogin，再取企微 code/bindToken，最后拼装参数", async () => {
		const order: string[] = [];
		let miniLoginInvokedSync = false;
		const miniRes = {
			code: "wx-code",
			encryptedData: "enc",
			iv: "iv",
			signature: "sig",
		};
		const promise = runWxLoginSequence({
			miniLogin: () => {
				miniLoginInvokedSync = true;
				order.push("miniLogin");
				return Promise.resolve(miniRes);
			},
			ensureQywxCode: async () => {
				order.push("ensureQywxCode");
			},
			getBindParams: () => {
				order.push("getBindParams");
				return { qywxBindToken: "bind-1" };
			},
		});
		// miniLogin（内部 getUserProfile）必须在调用当下同步发起，保留 tap 手势上下文
		expect(miniLoginInvokedSync).toBe(true);

		const result = await promise;
		expect(order).toEqual(["miniLogin", "ensureQywxCode", "getBindParams"]);
		expect(result.res).toBe(miniRes);
		expect(result.bindParams).toEqual({ qywxBindToken: "bind-1" });
	});

	it("miniLogin 失败时不继续取企微 code", async () => {
		const ensureQywxCode = vi.fn(async () => {});
		await expect(
			runWxLoginSequence({
				miniLogin: async () => {
					throw { message: "登录授权失败" };
				},
				ensureQywxCode,
				getBindParams: () => ({}),
			})
		).rejects.toMatchObject({ message: "登录授权失败" });
		expect(ensureQywxCode).not.toHaveBeenCalled();
	});
});

describe("企微 OAuth2 授权响应解析与授权地址", () => {
	it("从 QYWX_NOT_BOUND 失败体读取 oauthEnabled，缺省/非布尔 true 视为关闭", () => {
		expect(
			getQywxOauthEnabled({
				code: "QYWX_NOT_BOUND",
				data: { bindToken: "token-abc", oauthEnabled: true },
			})
		).toBe(true);
		expect(
			getQywxOauthEnabled({
				code: "QYWX_NOT_BOUND",
				data: { bindToken: "token-abc" },
			})
		).toBe(false);
		expect(
			getQywxOauthEnabled({
				code: "QYWX_NOT_BOUND",
				data: { bindToken: "token-abc", oauthEnabled: false },
			})
		).toBe(false);
		expect(getQywxOauthEnabled({ code: "QYWX_NOT_BOUND" })).toBe(false);
		expect(getQywxOauthEnabled({ data: { oauthEnabled: "true" } })).toBe(false);
		expect(getQywxOauthEnabled(null)).toBe(false);
	});

	it("拼接 mono 集团员工企微应用授权 H5 入口地址，兼容 dev/staging/prod、尾斜杠与空值", () => {
		expect(buildQywxOauthStartUrl("http://127.0.0.1:8082")).toBe(
			"http://127.0.0.1:8082/app/staff/login/qywx-oauth/start"
		);
		expect(buildQywxOauthStartUrl("http://127.0.0.1:8082///")).toBe(
			"http://127.0.0.1:8082/app/staff/login/qywx-oauth/start"
		);
		expect(buildQywxOauthStartUrl("https://yima.classmaster.cn/api/")).toBe(
			"https://yima.classmaster.cn/api/app/staff/login/qywx-oauth/start"
		);
		expect(buildQywxOauthStartUrl("  https://staging-yima.luolifen.cn/api///  ")).toBe(
			"https://staging-yima.luolifen.cn/api/app/staff/login/qywx-oauth/start"
		);
		expect(buildQywxOauthStartUrl("")).toBe("");
		expect(buildQywxOauthStartUrl("   ")).toBe("");
	});
});

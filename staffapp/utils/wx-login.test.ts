import { describe, expect, it } from "vitest";
import {
	getLoginErrorMessage,
	getQywxLoginErrorMessage,
	getWxEntryLabel,
} from "./wx-login";

describe("登录入口文案", () => {
	it("企微内展示企业微信登录，普通微信展示微信登录", () => {
		expect(getWxEntryLabel(true)).toBe("企业微信登录");
		expect(getWxEntryLabel(false)).toBe("微信登录");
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
});

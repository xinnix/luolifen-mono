import { describe, expect, it } from "vitest";
import {
	QYWX_BIND_GUIDE_MODAL_CONFIRM,
	QYWX_BIND_GUIDE_MODAL_CONTENT,
	QYWX_BIND_HINT_ACTION,
	QYWX_BIND_HINT_TEXT,
	isQywxBindingComplete,
	resolveQywxBindEntryAction,
	shouldShowQywxBindHint,
} from "./qywx-bind-status";

describe("qywxUserId 绑定完成判定", () => {
	it("非空字符串视为已绑定", () => {
		expect(isQywxBindingComplete("zhangsan")).toBe(true);
	});

	it("空白字符串、null、undefined 视为未绑定", () => {
		expect(isQywxBindingComplete("")).toBe(false);
		expect(isQywxBindingComplete("   ")).toBe(false);
		expect(isQywxBindingComplete(null)).toBe(false);
		expect(isQywxBindingComplete(undefined)).toBe(false);
	});
});

describe("未绑定提示条展示判定", () => {
	it("qywxUserId 为空且非体验模式：展示", () => {
		expect(
			shouldShowQywxBindHint({ qywxUserId: "", experienceActive: false })
		).toBe(true);
		expect(
			shouldShowQywxBindHint({ qywxUserId: undefined, experienceActive: false })
		).toBe(true);
	});

	it("qywxUserId 有值：不展示", () => {
		expect(
			shouldShowQywxBindHint({ qywxUserId: "zhangsan", experienceActive: false })
		).toBe(false);
	});

	it("体验模式不展示（即使 qywxUserId 为空）", () => {
		expect(
			shouldShowQywxBindHint({ qywxUserId: "", experienceActive: true })
		).toBe(false);
	});

	it("本次启动内关闭后不再展示，绑定后也不展示", () => {
		expect(
			shouldShowQywxBindHint({
				qywxUserId: "",
				experienceActive: false,
				dismissed: true,
			})
		).toBe(false);
		expect(
			shouldShowQywxBindHint({
				qywxUserId: "zhangsan",
				experienceActive: false,
				dismissed: false,
			})
		).toBe(false);
	});
});

describe("点击去绑定入口分流", () => {
	it("企业微信内走企微登录绑定流程", () => {
		expect(resolveQywxBindEntryAction({ inWorkEnv: true })).toBe("qywx-login");
	});

	it("普通微信内只弹引导弹窗，不尝试拉起企微登录", () => {
		expect(resolveQywxBindEntryAction({ inWorkEnv: false })).toBe("guide-modal");
	});
});

describe("提示与引导文案常量", () => {
	it("提示文案与按钮文案固定", () => {
		expect(QYWX_BIND_HINT_TEXT).toBe(
			"企业微信未绑定：无法下挂客户进行业绩分成，也无法及时收到关键事项通知"
		);
		expect(QYWX_BIND_HINT_ACTION).toBe("去绑定");
	});

	it("普通微信内只给企微打开引导，不含「管理端填写企业微信用户ID」等第二条路径", () => {
		expect(QYWX_BIND_GUIDE_MODAL_CONTENT).toBe(
			"请在企业微信中打开员工端，使用「企业微信登录」一次完成绑定"
		);
		expect(QYWX_BIND_GUIDE_MODAL_CONFIRM).toBe("我知道了");
		expect(QYWX_BIND_GUIDE_MODAL_CONTENT).not.toContain("管理端");
		expect(QYWX_BIND_GUIDE_MODAL_CONTENT).not.toContain("用户ID");
	});
});

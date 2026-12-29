import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	confirmLogout,
	LOGOUT_CONFIRM_CONTENT,
	LOGOUT_CONFIRM_TITLE,
} from "/@/utils/logout";

const showModal = vi.fn();

(globalThis as any).uni = { showModal };

beforeEach(() => {
	showModal.mockReset();
});

describe("confirmLogout 二次确认", () => {
	it("点击确认返回 true", async () => {
		showModal.mockImplementation((opts: any) => opts.success({ confirm: true, cancel: false }));
		await expect(confirmLogout()).resolves.toBe(true);
		const opts = showModal.mock.calls[0][0];
		expect(opts.title).toBe(LOGOUT_CONFIRM_TITLE);
		expect(opts.content).toBe(LOGOUT_CONFIRM_CONTENT);
	});

	it("点击取消返回 false", async () => {
		showModal.mockImplementation((opts: any) => opts.success({ confirm: false, cancel: true }));
		await expect(confirmLogout()).resolves.toBe(false);
	});

	it("弹窗失败返回 false", async () => {
		showModal.mockImplementation((opts: any) => opts.fail({ errMsg: "showModal:fail" }));
		await expect(confirmLogout()).resolves.toBe(false);
	});
});

import { performLogout, shouldShowLogoutEntry } from "/@/utils/logout";

describe("performLogout 退出流程", () => {
	it("确认后调用 logout 并返回 true", async () => {
		showModal.mockImplementation((opts: any) => opts.success({ confirm: true, cancel: false }));
		const logout = vi.fn();
		await expect(performLogout(logout)).resolves.toBe(true);
		expect(logout).toHaveBeenCalledTimes(1);
	});

	it("取消时不调用 logout 并返回 false", async () => {
		showModal.mockImplementation((opts: any) => opts.success({ confirm: false, cancel: true }));
		const logout = vi.fn();
		await expect(performLogout(logout)).resolves.toBe(false);
		expect(logout).not.toHaveBeenCalled();
	});

	it("弹窗失败时不调用 logout 并返回 false", async () => {
		showModal.mockImplementation((opts: any) => opts.fail({ errMsg: "showModal:fail" }));
		const logout = vi.fn();
		await expect(performLogout(logout)).resolves.toBe(false);
		expect(logout).not.toHaveBeenCalled();
	});
});

describe("shouldShowLogoutEntry 入口显隐", () => {
	it("真实登录态显示", () => {
		expect(shouldShowLogoutEntry({ mock: false, experienceActive: false })).toBe(true);
	});

	it("体验模式不显示", () => {
		expect(shouldShowLogoutEntry({ mock: false, experienceActive: true })).toBe(false);
	});

	it("MOCK 演示分支不显示", () => {
		expect(shouldShowLogoutEntry({ mock: true, experienceActive: false })).toBe(false);
	});
});

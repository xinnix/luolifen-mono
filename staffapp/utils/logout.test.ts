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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("/@/cool/service/index", () => ({
	service: {
		staff: {
			ticket: {
				issue: vi.fn(),
			},
		},
	},
}));

import {
	isMallAbortError,
	mallAbort,
	mallChatStream,
	mallChatSync,
	mallUpload,
	type MallChatEvent,
} from "/@/cool/service/mall";
import { __resetExperienceStateForTest, startExperience } from "/@/mock/experience/state";

const storageMap = new Map<string, any>();

beforeEach(() => {
	storageMap.clear();
	storageMap.set("mall_session", {
		mallBaseUrl: "https://mall.example.com",
		mallToken: "jwt-token",
		expireAt: Date.now() + 3600_000,
		staff: { name: "陈立", scope: "STORE", identities: [] },
	});
	(globalThis as any).uni = {
		getStorageSync: (k: string) => (storageMap.has(k) ? storageMap.get(k) : ""),
		setStorageSync: (k: string, v: any) => storageMap.set(k, v),
		removeStorageSync: (k: string) => storageMap.delete(k),
		request: vi.fn(),
		uploadFile: vi.fn(),
	};
	delete (globalThis as any).wx;
	__resetExperienceStateForTest();
});

afterEach(() => {
	mallAbort();
	vi.useRealTimers();
});

describe("mallChatStream 零事件透明降级与 mallAbort 双向中断", () => {
	it("wx.request enableChunked 0 事件就 success 时自动补发 mallChatSync 并透出事件", async () => {
		const events: MallChatEvent[] = [];

		(globalThis as any).wx = {
			request: vi.fn((opts: any) => {
				setTimeout(() => opts.success?.({ statusCode: 200 }), 0);
				return {
					onHeadersReceived: vi.fn(),
					onChunkReceived: vi.fn(),
					abort: vi.fn(),
				};
			}),
		};

		(globalThis as any).uni.request = vi.fn((opts: any) => {
			opts.success?.({
				statusCode: 200,
				data: {
					success: true,
					data: {
						reply: "同步回落结果",
						actions: [{ key: "go_receive_list", label: "收货列表" }],
					},
				},
			});
			return { abort: vi.fn() };
		});

		await mallChatStream("/api/staff/chat/stream", { messages: [] }, (e) => events.push(e));

		expect((globalThis as any).uni.request).toHaveBeenCalledWith(
			expect.objectContaining({ url: "https://mall.example.com/api/staff/chat" })
		);
		expect(events).toEqual([
			{ type: "delta", text: "同步回落结果" },
			{
				type: "done",
				attachments: undefined,
				actions: [{ key: "go_receive_list", label: "收货列表" }],
			},
		]);
	});

	it("mallChatSync 可被 mallAbort() 真正中断并抛出 MallAbortError", async () => {
		const abortSpy = vi.fn();
		let failCb: ((err: any) => void) | null = null;

		(globalThis as any).uni.request = vi.fn((opts: any) => {
			failCb = opts.fail;
			return {
				abort: () => {
					abortSpy();
					failCb?.({ errMsg: "request:fail abort" });
				},
			};
		});

		const promise = mallChatSync("/api/staff/chat", { messages: [] });
		await Promise.resolve();
		mallAbort();

		await expect(promise).rejects.toSatisfy((err: any) => isMallAbortError(err));
		expect(abortSpy).toHaveBeenCalledTimes(1);
	});

	it("体验模式 ASR 上传不再报错且返回贴合角色的模拟转写文本", async () => {
		startExperience("manager");
		const res: any = await mallUpload("/api/staff/asr", "/tmp/demo.mp3");
		expect(res?.data?.text).toBeTruthy();

		const res2: any = await mallUpload("/api/assistant/asr", "/tmp/demo2.mp3");
		expect(res2?.data?.text).toBeTruthy();
	});

	it("体验模式流式输出支持逐段流式与 mallAbort 中途停止", async () => {
		vi.useFakeTimers();
		startExperience("expert");
		const events: MallChatEvent[] = [];

		const p = mallChatStream(
			"/api/staff/chat/stream",
			{ messages: [{ role: "user", content: "我的积分有多少" }] },
			(e) => events.push(e)
		);
		// 捕住潜在 rejection 避免 unhandled rejection，稍后显式断言
		const caught = p.catch((err) => err);

		await vi.advanceTimersByTimeAsync(500);
		expect(events.some((e) => e.type === "stage")).toBe(true);
		expect(events.some((e) => e.type === "tool_start")).toBe(true);
		expect(events.some((e) => e.type === "delta")).toBe(true);

		mallAbort();
		const err = await caught;
		expect(isMallAbortError(err)).toBe(true);
		expect(events.some((e) => e.type === "done")).toBe(false);
	});
});

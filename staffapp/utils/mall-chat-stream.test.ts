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

	it("体验模式 ASR 按角色轮播多句不重复口述，且首次优先贴合当前页面上下文", async () => {
		vi.useFakeTimers();
		(globalThis as any).getCurrentPages = () => [{ route: "pages/store/health" }];
		startExperience("manager");

		const p1 = mallUpload<{ data?: { text?: string } }>("/api/staff/asr", "/tmp/1.mp3");
		await vi.advanceTimersByTimeAsync(500);
		const t1 = (await p1)?.data?.text || "";
		expect(t1).toContain("健康");

		const p2 = mallUpload<{ data?: { text?: string } }>("/api/staff/asr", "/tmp/2.mp3");
		await vi.advanceTimersByTimeAsync(500);
		const t2 = (await p2)?.data?.text || "";

		const p3 = mallUpload<{ data?: { text?: string } }>("/api/assistant/asr", "/tmp/3.mp3");
		await vi.advanceTimersByTimeAsync(500);
		const t3 = (await p3)?.data?.text || "";

		expect(new Set([t1, t2, t3]).size).toBe(3);

		// 切到美容师角色后，口述切到美容师专属话题
		(globalThis as any).getCurrentPages = () => [{ route: "pages/points/index" }];
		startExperience("expert");
		const p4 = mallUpload<{ data?: { text?: string } }>("/api/staff/asr", "/tmp/4.mp3");
		await vi.advanceTimersByTimeAsync(500);
		const t4 = (await p4)?.data?.text || "";
		expect(t4).toContain("积分");
		delete (globalThis as any).getCurrentPages;
	});

	it("体验模式流式输出含业务工具名与 Markdown，支持中途停止与自由提问自然兜底", async () => {
		vi.useFakeTimers();
		startExperience("expert");
		const events: MallChatEvent[] = [];

		const p = mallChatStream(
			"/api/staff/chat/stream",
			{ messages: [{ role: "user", content: "我的积分有多少" }] },
			(e) => events.push(e)
		);
		const caught = p.catch((err) => err);

		await vi.advanceTimersByTimeAsync(500);
		expect(events.some((e) => e.type === "stage")).toBe(true);
		const toolStart = events.find((e) => e.type === "tool_start");
		const toolEnd = events.find((e) => e.type === "tool_end");
		expect(toolStart?.label).toBe("查个人销售积分");
		expect(toolEnd?.ms).toBeGreaterThan(0);
		expect(events.some((e) => e.type === "delta")).toBe(true);

		mallAbort();
		const err = await caught;
		expect(isMallAbortError(err)).toBe(true);
		expect(events.some((e) => e.type === "done")).toBe(false);

		// 未命中关键词的自由提问返回自然角色化兜底，而非生硬重复第 0 条
		const fallbackEvents: MallChatEvent[] = [];
		const fp = mallChatStream(
			"/api/staff/chat/stream",
			{ messages: [{ role: "user", content: "明天天气适合做推广吗" }] },
			(e) => fallbackEvents.push(e)
		);
		await vi.advanceTimersByTimeAsync(4000);
		await fp;
		const fullReply = fallbackEvents
			.filter((e) => e.type === "delta")
			.map((e) => e.text || "")
			.join("");
		expect(fullReply).toContain("明天天气适合做推广吗");
		expect(fullReply).toContain("美容师·陈静 体验视角");
		expect(fallbackEvents.some((e) => e.type === "done")).toBe(true);
	});
});

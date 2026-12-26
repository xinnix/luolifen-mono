import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { reactive } from "vue";

const storageMap = new Map<string, any>();
const navigateToMock = vi.fn();
const reLaunchMock = vi.fn();

const {
	mallChatStreamMock,
	mallChatSyncMock,
	mallAbortMock,
	ensureMallSessionMock,
	getMallStaffMock,
	userStoreState,
} = vi.hoisted(() => ({
	mallChatStreamMock: vi.fn(),
	mallChatSyncMock: vi.fn(),
	mallAbortMock: vi.fn(),
	ensureMallSessionMock: vi.fn(),
	getMallStaffMock: vi.fn(),
	userStoreState: { info: { id: 101, dealerId: 3, admin: { dealer: { isStore: 1 } } } as any },
}));

vi.mock("/@/cool/store/user", () => ({
	useUserStore: () => reactive(userStoreState),
}));

vi.mock("/@/cool/service/mall", () => ({
	ensureMallSession: (...args: any[]) => ensureMallSessionMock(...args),
	getMallStaff: (...args: any[]) => getMallStaffMock(...args),
	mallAbort: (...args: any[]) => mallAbortMock(...args),
	mallChatStream: (...args: any[]) => mallChatStreamMock(...args),
	mallChatSync: (...args: any[]) => mallChatSyncMock(...args),
	isMallAbortError: (err: any) => !!(err && (err.aborted || err.name === "MallAbortError")),
}));

import { MAX_AI_SESSIONS, useAiChatStore } from "./ai-chat";
import { __resetExperienceStateForTest, startExperience } from "/@/mock/experience/state";

beforeEach(() => {
	storageMap.clear();
	navigateToMock.mockReset();
	reLaunchMock.mockReset();
	mallChatStreamMock.mockReset();
	mallChatSyncMock.mockReset();
	mallAbortMock.mockReset();
	ensureMallSessionMock.mockReset();
	getMallStaffMock.mockReset();

	ensureMallSessionMock.mockResolvedValue({ staff: { name: "陈立", scope: "STORE", identities: [] } });
	getMallStaffMock.mockReturnValue({ name: "陈立", scope: "STORE", identities: [] });

	(globalThis as any).uni = {
		getStorageSync: (k: string) => (storageMap.has(k) ? storageMap.get(k) : ""),
		setStorageSync: (k: string, v: any) => storageMap.set(k, v),
		removeStorageSync: (k: string) => storageMap.delete(k),
		navigateTo: navigateToMock,
		reLaunch: reLaunchMock,
		showToast: vi.fn(),
	};

	userStoreState.info = { id: 101, dealerId: 3, admin: { dealer: { isStore: 1 } } };
	__resetExperienceStateForTest();
	setActivePinia(createPinia());
});

describe("useAiChatStore Pinia 全局会话与持久化", () => {
	it("流式发送完整落地阶段、工具耗时、正文、卡片与动作，并持久化标题", async () => {
		mallChatStreamMock.mockImplementation(async (_path: string, _data: any, onEvent: any) => {
			onEvent({ type: "stage", text: "正在查询库存…" });
			onEvent({ type: "tool_start", name: "stock", label: "查询门店库存" });
			onEvent({ type: "tool_end", name: "stock", ms: 420, ok: true });
			onEvent({ type: "delta", text: "以下 2 款" });
			onEvent({ type: "delta", text: "即将缺货。" });
			onEvent({
				type: "done",
				attachments: [{ type: "list", rows: [["修护精华", "剩 2 瓶"]] }],
				actions: [{ key: "go_receive_list", label: "去收货" }],
			});
		});

		const store = useAiChatStore();
		await store.send("店里哪些货快没了请帮我整理一份清单谢谢");

		expect(store.sessions).toHaveLength(1);
		expect(store.sessions[0].title).toBe("店里哪些货快没了请帮我整理一份清单谢…");
		expect(store.messages).toHaveLength(2);
		expect(store.messages[1].content).toBe("以下 2 款即将缺货。");
		expect(store.messages[1].tools?.[0]).toMatchObject({ label: "查询门店库存", ms: 420, done: true });
		expect(store.messages[1].cards).toHaveLength(1);
		expect(store.messages[1].actions?.[0].key).toBe("go_receive_list");

		// 新建 Pinia 实例模拟跨页面/重启恢复持久化
		setActivePinia(createPinia());
		const restored = useAiChatStore();
		expect(restored.sessions).toHaveLength(1);
		expect(restored.messages[1].content).toBe("以下 2 款即将缺货。");
	});

	it("按账号与体验模式角色严格分命名空间隔离，切换时中止在途请求", async () => {
		mallChatStreamMock.mockImplementation(async (_p: string, _d: any, onEvent: any) => {
			onEvent({ type: "delta", text: "账号101回复" });
			onEvent({ type: "done" });
		});

		const store = useAiChatStore();
		await store.send("账号101的问题");
		expect(store.namespace).toBe("staff:101");
		expect(store.sessions).toHaveLength(1);

		// 切到体验模式（美导）
		startExperience("guide");
		store.ensureNamespace();
		expect(mallAbortMock).toHaveBeenCalled();
		expect(store.namespace).toBe("exp:guide");
		expect(store.sessions).toHaveLength(0);

		await store.send("美导体验问题");
		expect(store.sessions).toHaveLength(1);

		// 切到体验模式（美容师）
		startExperience("expert");
		store.ensureNamespace();
		expect(store.namespace).toBe("exp:expert");
		expect(store.sessions).toHaveLength(0);

		// 切回美导仍保留原会话
		startExperience("guide");
		store.ensureNamespace();
		expect(store.sessions).toHaveLength(1);
		expect(store.sessions[0].title).toBe("美导体验问题");
	});

	it("最多保留 20 个历史会话", async () => {
		mallChatStreamMock.mockImplementation(async (_p: string, _d: any, onEvent: any) => {
			onEvent({ type: "delta", text: "ok" });
			onEvent({ type: "done" });
		});

		const store = useAiChatStore();
		for (let i = 1; i <= MAX_AI_SESSIONS + 3; i++) {
			store.createSession();
			await store.send(`第 ${i} 个会话`);
		}
		expect(store.sessions).toHaveLength(MAX_AI_SESSIONS);
		expect(store.sessions[0].title).toBe(`第 ${MAX_AI_SESSIONS + 3} 个会话`);
	});

	it("流式 0 事件失败时自动降级 mallChatSync", async () => {
		mallChatStreamMock.mockRejectedValueOnce(new Error("不支持流式"));
		mallChatSyncMock.mockResolvedValueOnce({
			reply: "同步兜底回复",
			actions: [{ key: "go_tasks", label: "看任务" }],
		});

		const store = useAiChatStore();
		await store.send("今天有什么待办");

		expect(mallChatSyncMock).toHaveBeenCalledWith("/api/staff/chat", expect.any(Object));
		expect(store.messages[1].content).toBe("同步兜底回复");
		expect(store.messages[1].isError).toBeFalsy();
		expect(store.messages[1].actions?.[0].key).toBe("go_tasks");
	});

	it("停止生成立即调 mallAbort，保留已生成内容并标记 stopped=true", async () => {
		let resolveStream!: () => void;
		mallChatStreamMock.mockImplementation(
			(_p: string, _d: any, onEvent: any) =>
				new Promise<void>((resolve) => {
					onEvent({ type: "delta", text: "已经输出的一半" });
					resolveStream = resolve;
				})
		);

		const store = useAiChatStore();
		const p = store.send("长回答测试");
		await Promise.resolve();
		expect(store.sending).toBe(true);

		store.stopGeneration();
		expect(mallAbortMock).toHaveBeenCalledTimes(1);
		expect(store.sending).toBe(false);
		expect(store.messages[1].content).toBe("已经输出的一半");
		expect(store.messages[1].stopped).toBe(true);

		resolveStream();
		await p;
		expect(store.messages[1].content).toBe("已经输出的一半");
	});

	it("重新生成 / 错误重试不重复插入用户气泡", async () => {
		mallChatStreamMock
			.mockRejectedValueOnce(new Error("网络异常"))
			.mockImplementationOnce(async (_p: string, _d: any, onEvent: any) => {
				onEvent({ type: "delta", text: "重试成功" });
				onEvent({ type: "done" });
			});
		mallChatSyncMock.mockRejectedValueOnce(new Error("网络异常"));

		const store = useAiChatStore();
		await store.send("查一下门店健康");
		expect(store.messages[1].isError).toBe(true);

		store.retryMessage(store.messages[1].id);
		await Promise.resolve();
		await Promise.resolve();
		await Promise.resolve();

		expect(store.messages).toHaveLength(2);
		expect(store.messages[0].role).toBe("user");
		expect(store.messages[1].content).toBe("重试成功");
		expect(store.messages[1].isError).toBeFalsy();
	});

	it("动作跳转先自动收起弹层再 navigateTo，白名单外静默忽略", () => {
		const store = useAiChatStore();
		store.open("half");
		expect(store.visible).toBe(true);

		expect(store.goAction({ key: "unknown_key", label: "非法" })).toBe(false);
		expect(store.visible).toBe(true);
		expect(navigateToMock).not.toHaveBeenCalled();

		expect(store.goAction({ key: "go_store_health", label: "看门店健康" })).toBe(true);
		expect(store.visible).toBe(false);
		expect(navigateToMock).toHaveBeenCalledWith(
			expect.objectContaining({ url: "/pages/store/health" })
		);
	});
});

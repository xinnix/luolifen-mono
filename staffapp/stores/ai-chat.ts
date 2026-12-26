import { defineStore } from "pinia";
import { computed, nextTick, ref, watch } from "vue";
import { useUserStore } from "/@/cool/store/user";
import {
	ensureMallSession,
	getMallStaff,
	isMallAbortError,
	mallAbort,
	mallChatStream,
	mallChatSync,
	type MallChatCard,
	type MallChatEvent,
} from "/@/cool/service/mall";
import { experience } from "/@/mock/experience/state";
import {
	buildSessionTitle,
	groupSessionsByTime,
	resolveAiActionPath,
	resolveAiRoleConfig,
	type AiRoleConfig,
} from "/@/utils/ai-chat-helpers";

/**
 * 小芬全局 Pinia 会话 Store（跨 uni.reLaunch 切 Tab / 进出二级页不丢对话）:
 * - 本地持久化多会话（按账号 / 体验角色命名空间隔离，保留最近 20 个会话，首条用户消息前 18 字作标题）；
 * - 统一管理弹层开关、半屏/全屏模式、历史抽屉开关、悬浮球停靠位置；
 * - 主发送走真流式 mallChatStream（含 0 事件透明降级与不支持时降级 mallChatSync），支持 gen 防竞态、停止生成、重试与动作跳转自动收起。
 */

export const MAX_AI_SESSIONS = 20;
const SESSION_STORAGE_PREFIX = "ai_chat_sessions_v1:";
const FAB_POS_STORAGE_KEY = "ai_fab_pos_v1";

export interface AiChatTool {
	name: string;
	label: string;
	ms?: number;
	ok?: boolean;
	done?: boolean;
}

export interface AiChatMessage {
	id: number;
	role: "user" | "assistant";
	content: string;
	stage?: string;
	tools?: AiChatTool[];
	toolsExpanded?: boolean;
	cards?: MallChatCard[];
	actions?: Array<{ key: string; label: string }>;
	typing?: boolean;
	streaming?: boolean;
	stopped?: boolean;
	isError?: boolean;
}

export interface AiChatSession {
	id: string;
	title: string;
	createdAt: number;
	updatedAt: number;
	messages: AiChatMessage[];
}

export interface AiFabPosition {
	side: "left" | "right";
	topPx: number;
}

function readStorage<T>(key: string, fallback: T): T {
	try {
		if (typeof uni === "undefined" || typeof uni.getStorageSync !== "function") return fallback;
		const raw = uni.getStorageSync(key);
		if (raw === "" || raw === undefined || raw === null) return fallback;
		if (typeof raw === "string") {
			try {
				return JSON.parse(raw) as T;
			} catch {
				return fallback;
			}
		}
		return raw as T;
	} catch {
		return fallback;
	}
}

function writeStorage(key: string, value: any) {
	try {
		if (typeof uni !== "undefined" && typeof uni.setStorageSync === "function") {
			uni.setStorageSync(key, value);
		}
	} catch {
		// 存储配额不足或环境不可用时静默降级为纯内存
	}
}

/** 落盘前剥离瞬态字段（避免下次打开出现卡住的“正在思考”） */
function sanitizeSessionsForStorage(list: AiChatSession[]): AiChatSession[] {
	return list.slice(0, MAX_AI_SESSIONS).map((s) => ({
		id: s.id,
		title: s.title,
		createdAt: s.createdAt,
		updatedAt: s.updatedAt,
		messages: s.messages.map((m) => ({
			id: m.id,
			role: m.role,
			content: m.content,
			tools: m.tools?.map((t) => ({
				name: t.name,
				label: t.label,
				ms: t.ms,
				ok: t.ok,
				done: true,
			})),
			cards: m.cards,
			actions: m.actions,
			stopped: m.stopped,
			isError: m.isError,
		})),
	}));
}

export const useAiChatStore = defineStore("ai-chat", () => {
	const user = useUserStore();

	// ── UI 状态（跨页面持久化在进程内存） ──
	const visible = ref(false);
	const mode = ref<"half" | "full">("half");
	const drawerOpen = ref(false);
	const input = ref("");
	const inputFocus = ref(false);
	const sending = ref(false);
	const scrollTick = ref(0);
	const anchorId = ref("chat-bottom");
	const fabPos = ref<AiFabPosition | null>(readStorage<AiFabPosition | null>(FAB_POS_STORAGE_KEY, null));

	// ── 会话数据 ──
	const sessions = ref<AiChatSession[]>([]);
	const activeSessionId = ref<string>("");
	const sessionStaff = ref<{ name?: string; scope?: string; identities?: string[] } | null>(null);

	let loadedNamespace = "";
	let msgSeq = Date.now();
	let gen = 0;

	/** 当前命名空间：按体验角色或登录账号严格隔离 */
	const namespace = computed(() => {
		if (experience.active && experience.role) {
			return `exp:${experience.role}`;
		}
		const staffId = user.info?.id;
		if (staffId !== undefined && staffId !== null && staffId !== "") {
			return `staff:${staffId}`;
		}
		return "guest";
	});

	function storageKeyOf(ns: string) {
		return `${SESSION_STORAGE_PREFIX}${ns}`;
	}

	function persistSessions() {
		if (!loadedNamespace) return;
		writeStorage(storageKeyOf(loadedNamespace), sanitizeSessionsForStorage(sessions.value));
	}

	function nextMsgId() {
		msgSeq += 1;
		return msgSeq;
	}

	/** 同步当前命名空间：账号/体验角色切换时自动中止在途请求并切换会话集合 */
	function ensureNamespace(force = false) {
		const target = namespace.value;
		if (!force && loadedNamespace === target) return;

		if (loadedNamespace && loadedNamespace !== target) {
			gen += 1;
			mallAbort();
			sending.value = false;
			drawerOpen.value = false;
			sessionStaff.value = null;
		}

		loadedNamespace = target;
		const stored = readStorage<AiChatSession[]>(storageKeyOf(target), []);
		const valid = Array.isArray(stored)
			? stored
					.filter((s) => s && typeof s.id === "string" && Array.isArray(s.messages))
					.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
					.slice(0, MAX_AI_SESSIONS)
			: [];

		sessions.value = valid;
		activeSessionId.value = valid[0]?.id || "";

		// 同步自增序列，避免加载旧消息后 id 冲突
		let maxId = msgSeq;
		for (const s of valid) {
			for (const m of s.messages) {
				if (typeof m.id === "number" && m.id > maxId) maxId = m.id;
			}
		}
		msgSeq = maxId;
	}

	// 初始化即加载当前命名空间；监听账号/体验角色变更实时隔离
	ensureNamespace(true);
	watch(namespace, () => {
		ensureNamespace();
	});

	const activeSession = computed<AiChatSession | null>(() => {
		if (!activeSessionId.value) return null;
		return sessions.value.find((s) => s.id === activeSessionId.value) || null;
	});

	const messages = computed<AiChatMessage[]>(() => activeSession.value?.messages || []);

	const groupedSessions = computed(() => groupSessionsByTime(sessions.value));

	/** 角色化视角配置（接入 resolveStaffForma 准确区分 5 类角色） */
	const roleConfig = computed<AiRoleConfig>(() => {
		const cachedStaff = sessionStaff.value || getMallStaff();
		const dealer = user.info?.admin?.dealer;
		return resolveAiRoleConfig({
			scope: cachedStaff?.scope,
			identities: cachedStaff?.identities,
			dealerId: user.info?.dealerId,
			isStore: dealer?.isStore,
		});
	});

	function scrollToBottom() {
		scrollTick.value += 1;
		anchorId.value = "";
		nextTick(() => {
			anchorId.value = "chat-bottom";
		});
	}

	/** 静默预热商城会话并更新身份 */
	function warmSession() {
		ensureMallSession()
			.then((s) => {
				if (s?.staff) {
					sessionStaff.value = s.staff;
				}
			})
			.catch(() => {
				// 静默兜底，发问时统一提示
			});
	}

	function open(targetMode?: "half" | "full") {
		ensureNamespace();
		if (targetMode) mode.value = targetMode;
		visible.value = true;
		warmSession();
		scrollToBottom();
	}

	function close() {
		visible.value = false;
		drawerOpen.value = false;
	}

	function setMode(target: "half" | "full") {
		mode.value = target;
		if (target === "half") {
			drawerOpen.value = false;
		}
		scrollToBottom();
	}

	function toggleDrawer(val?: boolean) {
		drawerOpen.value = typeof val === "boolean" ? val : !drawerOpen.value;
	}

	function saveFabPos(pos: AiFabPosition) {
		fabPos.value = pos;
		writeStorage(FAB_POS_STORAGE_KEY, pos);
	}

	/** 新建空白对话：中止在途请求，重置到空态（发第一条消息再落入历史列表） */
	function createSession() {
		ensureNamespace();
		if (sending.value) {
			stopGeneration();
		} else {
			gen += 1;
			mallAbort();
		}
		activeSessionId.value = "";
		drawerOpen.value = false;
		input.value = "";
	}

	function switchSession(id: string) {
		ensureNamespace();
		if (id === activeSessionId.value) {
			drawerOpen.value = false;
			return;
		}
		if (sending.value) {
			stopGeneration();
		} else {
			gen += 1;
			mallAbort();
		}
		const target = sessions.value.find((s) => s.id === id);
		if (!target) return;
		activeSessionId.value = target.id;
		drawerOpen.value = false;
		scrollToBottom();
	}

	function deleteSession(id: string) {
		ensureNamespace();
		const isCurrent = activeSessionId.value === id;
		if (isCurrent && sending.value) {
			stopGeneration();
		}
		sessions.value = sessions.value.filter((s) => s.id !== id);
		if (isCurrent) {
			activeSessionId.value = sessions.value[0]?.id || "";
		}
		persistSessions();
	}

	function toggleMessageTools(msgId: number) {
		const session = activeSession.value;
		if (!session) return;
		const msg = session.messages.find((m) => m.id === msgId);
		if (msg) {
			msg.toolsExpanded = !msg.toolsExpanded;
		}
	}

	/** 确保存在活跃会话（仅在真正发送首条消息时建档，最多保留 20 条） */
	function ensureActiveSession(firstQuestion: string): AiChatSession {
		let session = activeSession.value;
		const now = Date.now();
		if (!session) {
			const created: AiChatSession = {
				id: `s_${now}_${Math.random().toString(36).slice(2, 7)}`,
				title: buildSessionTitle(firstQuestion),
				createdAt: now,
				updatedAt: now,
				messages: [],
			};
			sessions.value.unshift(created);
			if (sessions.value.length > MAX_AI_SESSIONS) {
				sessions.value.splice(MAX_AI_SESSIONS);
			}
			activeSessionId.value = created.id;
			session = sessions.value[0];
		} else {
			if (!session.title || session.title === "新对话") {
				session.title = buildSessionTitle(firstQuestion);
			}
			session.updatedAt = now;
			// 活跃会话置顶
			const idx = sessions.value.findIndex((s) => s.id === session!.id);
			if (idx > 0) {
				sessions.value.splice(idx, 1);
				sessions.value.unshift(session);
			}
		}
		return session;
	}

	/** 构造最近纯文本上下文（≤10 条，单条 ≤2000 字符） */
	function buildHistory(session: AiChatSession) {
		return session.messages
			.filter((m) => !!m.content && !m.isError)
			.slice(-10)
			.map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
	}

	/** 停止当前生成：立即中止流式/同步请求，保留已输出内容并标记“已停止生成” */
	function stopGeneration() {
		if (!sending.value) return;
		gen += 1;
		sending.value = false;
		mallAbort();

		const session = activeSession.value;
		const last = session?.messages[session.messages.length - 1];
		if (last && last.role === "assistant") {
			last.typing = false;
			last.streaming = false;
			last.stage = "";
			last.stopped = true;
			if (last.tools?.length) {
				last.tools = last.tools.map((t) => ({ ...t, done: true }));
			}
		}
		persistSessions();
		scrollToBottom();
	}

	/** 发送消息（默认真流式 mallChatStream，不支持或 0 事件透明降级 mallChatSync） */
	async function send(text?: string, options?: { reuseLastUser?: boolean }) {
		ensureNamespace();
		const question = (text ?? input.value).trim();
		if (!question || sending.value) return;
		if (text === undefined) {
			input.value = "";
		}

		const session = ensureActiveSession(question);
		if (!options?.reuseLastUser) {
			session.messages.push({
				id: nextMsgId(),
				role: "user",
				content: question,
			});
		}

		const history = buildHistory(session);

		session.messages.push({
			id: nextMsgId(),
			role: "assistant",
			content: "",
			typing: true,
			streaming: true,
		});
		const assistant = session.messages[session.messages.length - 1];
		session.updatedAt = Date.now();
		persistSessions();

		const myGen = ++gen;
		sending.value = true;
		scrollToBottom();

		let receivedEvents = 0;

		const onEvent = (e: MallChatEvent) => {
			if (myGen !== gen) return;
			receivedEvents += 1;
			switch (e.type) {
				case "stage":
					assistant.typing = false;
					assistant.stage = e.text || "";
					break;
				case "tool_start":
					assistant.typing = false;
					assistant.tools = [
						...(assistant.tools || []),
						{
							name: e.name || "",
							label: e.label || e.name || "查询业务数据",
							done: false,
						},
					];
					break;
				case "tool_end": {
					const tools = [...(assistant.tools || [])];
					const idx = tools.map((t) => t.name).lastIndexOf(e.name || "");
					if (idx >= 0) {
						tools[idx] = { ...tools[idx], ms: e.ms, ok: e.ok, done: true };
					}
					assistant.tools = tools;
					break;
				}
				case "delta":
					assistant.typing = false;
					assistant.stage = "";
					assistant.content += e.text || "";
					break;
				case "done":
					assistant.typing = false;
					assistant.streaming = false;
					assistant.stage = "";
					if (assistant.tools?.length) {
						assistant.tools = assistant.tools.map((t) => ({ ...t, done: true }));
					}
					if (e.attachments?.length) assistant.cards = e.attachments;
					if (e.actions?.length) assistant.actions = e.actions;
					break;
				case "error":
					assistant.typing = false;
					assistant.streaming = false;
					assistant.stage = "";
					if (!assistant.content) {
						assistant.content = e.message || "这次没能查完，请稍后再试";
						assistant.isError = true;
					}
					break;
			}
			scrollToBottom();
		};

		const finalize = () => {
			if (myGen !== gen) return;
			assistant.typing = false;
			assistant.streaming = false;
			assistant.stage = "";
			if (assistant.tools?.length) {
				assistant.tools = assistant.tools.map((t) => ({ ...t, done: true }));
			}
			if (!assistant.content && !assistant.cards?.length && !assistant.stopped) {
				assistant.content = "这次没能查完，请缩小问题再试";
				assistant.isError = true;
			}
			session.updatedAt = Date.now();
			sending.value = false;
			persistSessions();
			scrollToBottom();
		};

		const handleError = (err: any) => {
			if (myGen !== gen) return;
			if (isMallAbortError(err)) {
				assistant.stopped = true;
				finalize();
				return;
			}
			const raw = err?.message || "";
			if (!assistant.content) {
				assistant.content = raw.includes("服务暂不可用")
					? "小芬还在搭建中，请稍后再试"
					: raw || "这次没能查完，请缩小问题再试";
				assistant.isError = true;
			}
			finalize();
		};

		try {
			await mallChatStream("/api/staff/chat/stream", { messages: history }, onEvent);
			finalize();
		} catch (streamErr: any) {
			if (myGen !== gen) return;
			if (isMallAbortError(streamErr)) {
				assistant.stopped = true;
				finalize();
				return;
			}
			// 流式未收到任何事件且非主动中止：自动降级同步接口
			if (receivedEvents === 0) {
				try {
					const result = await mallChatSync<{
						reply: string;
						attachments?: MallChatCard[];
						actions?: Array<{ key: string; label: string }>;
					}>("/api/staff/chat", { messages: history });
					if (myGen !== gen) return;
					assistant.content = result?.reply || "";
					assistant.cards = result?.attachments;
					assistant.actions = result?.actions;
					finalize();
					return;
				} catch (syncErr: any) {
					handleError(syncErr);
					return;
				}
			}
			handleError(streamErr);
		}
	}

	/** 重新生成 / 出错一键重试 */
	function retryMessage(assistantMsgId: number) {
		ensureNamespace();
		if (sending.value) return;
		const session = activeSession.value;
		if (!session) return;
		const idx = session.messages.findIndex((m) => m.id === assistantMsgId);
		if (idx < 0) return;

		// 向前找最近一条用户消息
		let userIdx = -1;
		for (let i = idx - 1; i >= 0; i--) {
			if (session.messages[i].role === "user") {
				userIdx = i;
				break;
			}
		}
		if (userIdx < 0) return;
		const question = session.messages[userIdx].content;

		// 移除该条助手消息及其之后的尾部重答（保证对话顺序干净）
		session.messages.splice(userIdx + 1);
		persistSessions();
		void send(question, { reuseLastUser: true });
	}

	/** 点击消息动作按钮：先自动收起弹层再跳转（白名单外静默忽略） */
	function goAction(action: { key: string; label: string }) {
		const path = resolveAiActionPath(action?.key, experience.active);
		if (!path) return false;
		close();
		uni.navigateTo({
			url: path,
			fail: () => {
				uni.reLaunch({ url: path });
			},
		});
		return true;
	}

	/** 供单测复位用 */
	function __resetForTest() {
		gen += 1;
		mallAbort();
		visible.value = false;
		mode.value = "half";
		drawerOpen.value = false;
		input.value = "";
		inputFocus.value = false;
		sending.value = false;
		sessions.value = [];
		activeSessionId.value = "";
		sessionStaff.value = null;
		loadedNamespace = "";
		ensureNamespace(true);
	}

	return {
		visible,
		mode,
		drawerOpen,
		input,
		inputFocus,
		sending,
		scrollTick,
		anchorId,
		fabPos,
		sessions,
		activeSessionId,
		activeSession,
		messages,
		groupedSessions,
		namespace,
		roleConfig,
		sessionStaff,
		ensureNamespace,
		warmSession,
		open,
		close,
		setMode,
		toggleDrawer,
		saveFabPos,
		createSession,
		switchSession,
		deleteSession,
		toggleMessageTools,
		send,
		stopGeneration,
		retryMessage,
		goAction,
		scrollToBottom,
		__resetForTest,
	};
});

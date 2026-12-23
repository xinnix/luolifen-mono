import { computed, nextTick, ref } from "vue";
import { useUserStore } from "/@/cool/store/user";
import {
	ensureMallSession,
	mallAbort,
	mallChatSync,
	type MallChatCard,
	type MallChatEvent,
} from "/@/cool/service/mall";
import {
	experience,
	getExperienceChatChips,
	getExperiencePersona,
} from "/@/mock/experience/state";

/**
 * 问小芬会话逻辑（自 pages/ai/chat.vue 抽出，整页与半屏弹层共用）。
 *
 * 链路:本仓签票换会话(mall.ts)→ 美丽俱乐部 staff_chat(SSE 流式)→
 * 服务端按登录身份解析数据范围查一物一码(只读)。
 * 交互范式照 demo:阶段提示 → 工具标签带耗时 → 正文 + 数据卡 → 跳转。
 * 流式不可用(低版本微信)自动降级同步一问一答。
 *
 * 只管状态与请求;布局(整页/弹层)、chips 显隐策略、页面生命周期由调用方处理
 * (页面 onUnload 里调 dispose() 中断流与兜底请求)。
 */

export function useAiChat() {
	const user = useUserStore();

	interface ChatTool {
		/** 工具名(tool_start/tool_end 按 name 对齐;tool_end 契约无 label) */
		name: string;
		label: string;
		ms?: number;
		ok?: boolean;
	}

	interface ChatMessage {
		id: number;
		role: "user" | "assistant";
		/** 用户提问 / 助手正文 */
		content: string;
		/** 阶段提示(「正在查询数据…」) */
		stage?: string;
		/** 工具标签行(带耗时) */
		tools?: ChatTool[];
		/** 数据卡 */
		cards?: MallChatCard[];
		/** 跳转动作 */
		actions?: Array<{ key: string; label: string }>;
		/** 打字中指示 */
		typing?: boolean;
		/** 错误样式 */
		isError?: boolean;
	}

	let msgSeq = 0;
	const messages = ref<ChatMessage[]>([]);
	const input = ref("");
	const inputFocus = ref(false);
	const sending = ref(false);
	/** scroll-into-view 锚点(空↔chat-bottom 切换触发滚动) */
	const anchorId = ref("chat-bottom");
	/** 页面已离开/会话已重置:中断流后不再补发同步兜底 */
	let disposed = false;
	/** 换会话返回的员工身份(优先于本地 user.info 做角色化) */
	const sessionStaff = ref<{ name?: string; scope?: string } | null>(null);

	/** 角色判定:优先 exchange 返回 scope,兜底本地 user.info(总部铁律 dealerId==1) */
	const dealer = computed(() => user.info?.admin?.dealer);
	const expPersona = computed(() =>
		experience.active ? getExperiencePersona(experience.role) : null
	);
	const isStoreScope = computed(() => {
		if (expPersona.value) return expPersona.value.scope === "STORE";
		if (sessionStaff.value?.scope) return sessionStaff.value.scope === "STORE";
		return dealer.value?.isStore === 1;
	});
	const isHqScope = computed(() => {
		if (expPersona.value) return expPersona.value.scope === "HQ";
		if (sessionStaff.value?.scope) return sessionStaff.value.scope === "HQ";
		return user.info?.dealerId === 1;
	});

	/** 角色化副标题(demo 范式:店长「店里的事,问我就行」) */
	const subtitle = computed(() => {
		if (expPersona.value) return `体验模式 · ${expPersona.value.roleLabel}视角`;
		if (isStoreScope.value) return "店里的事，问我就行";
		if (isHqScope.value) return "全辖区的事，问我就行";
		return "辖区的事，问我就行";
	});

	/** 开场白(照 demo「先看…,或者…」句式,只承诺真能力:库存/收发货查询) */
	const greeting = computed(() => {
		if (expPersona.value) {
			return `体验模式：我是${expPersona.value.name}（${expPersona.value.roleLabel}），可以问我今天的任务、顾客、门店和积分。`;
		}
		if (isStoreScope.value) {
			return "先看店里哪些货快没了，或者让我帮你查库存、看收发货。";
		}
		if (isHqScope.value) {
			return "先看全辖区哪些门店的货快没了，或者让我帮你查库存、看收发货。";
		}
		return "先看辖区哪些门店的货快没了，或者让我帮你查库存、看收发货。";
	});

	/** 预设问题 chips(P0 只放库存/收发货两类,全部可答;prefill 型引导带产品名输入) */
	interface ChatChip {
		label: string;
		/** 直接发送的问题;省略则预填输入框 */
		q?: string;
		/** 预填内容 */
		prefill?: string;
	}

	/** chips 清单(常量;何时显示由调用方决定:整页仅空会话,弹层常驻) */
	const chips = computed<ChatChip[]>(() => {
		if (expPersona.value) {
			return getExperienceChatChips().map((c) => ({ label: c, q: c }));
		}
		return [
			{
				label: isStoreScope.value ? "店里哪些货快没了" : "辖区哪些门店的货快没了",
				q: isStoreScope.value ? "店里哪些货快没了" : "辖区哪些门店的货快没了",
			},
			{ label: "帮我看看最近的在途单", q: "帮我看看最近的在途单" },
			{ label: "最近有哪些待收货", q: "最近有哪些待收货" },
			{ label: "帮我查一下 XX 还有多少货", prefill: "帮我查一下" },
		];
	});

	/** chips 点击:prefill 型预填输入框并聚焦(引导补产品名),其余直接发 */
	function tapChip(c: ChatChip) {
		if (c.prefill !== undefined) {
			input.value = c.prefill;
			inputFocus.value = false;
			nextTick(() => {
				inputFocus.value = true;
			});
			return;
		}
		send(c.q || c.label);
	}

	/** 跳转白名单(服务端只发语义 key,URL 映射在客户端;白名单外忽略) */
	const ACTION_PATHS: Record<string, string> = {
		go_receive_list: "/pages/transfer/inBoundList",
		go_deliver_list: "/pages/transfer/outBoundList",
	};

	/** 体验模式动作白名单：指向演示数据可用的真实页面 */
	const EXP_ACTION_PATHS: Record<string, string> = {
		go_task_list: "/pages/index/tasks",
		go_store_health: "/pages/store/health",
		go_customer_list: "/pages/customer/list",
		go_guide_list: "/pages/guide/list",
		go_performance: "/pages/performance/register",
		go_points: "/pages/points/index",
		go_customer_wyy: "/pages/customer/detail?id=wyy",
	};

	function goAction(a: { key: string; label: string }) {
		const path = experience.active
			? EXP_ACTION_PATHS[a.key]
			: ACTION_PATHS[a.key];
		if (!path) {
			// 白名单外的动作键忽略(契约外 key 不引导用户)
			return;
		}
		uni.navigateTo({ url: path });
	}

	/** 滚到底:锚点置空再 nextTick 挂回,保证每次都触发 */
	function scrollToBottom() {
		anchorId.value = "";
		nextTick(() => {
			anchorId.value = "chat-bottom";
		});
	}

	/** 取最近纯文本历史(卡片/工具行不回传;P0 无状态,前端携带;2000 字符与 ≤20 条是服务端硬限) */
	function buildHistory() {
		return messages.value
			.filter((m) => !!m.content && !m.isError)
			.slice(-10)
			.map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
	}

	async function send(text?: string) {
		const question = (text ?? input.value).trim();
		if (!question || sending.value) return;
		input.value = "";

		// 用户气泡 + 助手占位;占位取数组尾部代理引用,后续直接改它才走响应式
		messages.value.push({ id: ++msgSeq, role: "user", content: question });
		messages.value.push({ id: ++msgSeq, role: "assistant", content: "", typing: true });
		const assistant = messages.value[messages.value.length - 1];
		sending.value = true;
		scrollToBottom();

		const onEvent = (e: MallChatEvent) => {
			if (disposed) return;
			switch (e.type) {
				case "stage":
					// 第一拍:阶段提示替换打字指示
					assistant.typing = false;
					assistant.stage = e.text || "";
					break;
				case "tool_start":
					assistant.tools = [
						...(assistant.tools || []),
						{ name: e.name || "", label: e.label || e.name || "查询" },
					];
					break;
				case "tool_end": {
					// 工具行按 name 对齐补耗时(tool_end 契约无 label)
					const tools = [...(assistant.tools || [])];
					const idx = tools.map((t) => t.name).lastIndexOf(e.name || "");
					if (idx >= 0) tools[idx] = { ...tools[idx], ms: e.ms, ok: e.ok };
					assistant.tools = tools;
					break;
				}
				case "delta":
					// 第三拍:正文增量拼装
					assistant.typing = false;
					assistant.stage = "";
					assistant.content += e.text || "";
					break;
				case "done":
					// 收尾拍:数据卡 + 跳转动作
					assistant.typing = false;
					assistant.stage = "";
					if (e.attachments?.length) assistant.cards = e.attachments;
					if (e.actions?.length) assistant.actions = e.actions;
					break;
				case "error":
					assistant.typing = false;
					assistant.stage = "";
					if (!assistant.content) {
						assistant.content = e.message || "这次没能查完,请缩小问题再试";
						assistant.isError = true;
					}
					break;
			}
			scrollToBottom();
		};

		const finish = () => {
			if (disposed) return;
			assistant.typing = false;
			assistant.stage = "";
			if (!assistant.content && !assistant.cards?.length) {
				assistant.content = "这次没能查完,请缩小问题再试";
				assistant.isError = true;
			}
			sending.value = false;
			scrollToBottom();
		};

		// 主路径走同步一问一答(参照美丽俱乐部 miniapp 的成熟方案):
		// 开发者工具 enableChunked/onChunkReceived 常不触发,SSE 事件收不到但
		// success 正常 resolve,不进降级分支 → 表面「没能查完」实际服务端已答。
		// onEvent 流式渲染逻辑保留,真机验证流式可用后再切回 mallChatStream。
		try {
			const result = await mallChatSync<{
				reply: string;
				attachments?: MallChatCard[];
				actions?: Array<{ key: string; label: string }>;
			}>("/api/staff/chat", { messages: buildHistory() });
			if (disposed) return;
			assistant.content = result.reply;
			assistant.cards = result.attachments;
			assistant.actions = result.actions;
			finish();
		} catch (e2: any) {
			if (disposed) return;
			// 未就绪/网络不通统一口径(方案 D8 降级文案)
			const raw = e2?.message || "";
			assistant.content = raw.includes("服务暂不可用")
				? "小芬还在搭建中,请稍后再试"
				: raw || "这次没能查完,请缩小问题再试";
			assistant.isError = true;
			finish();
		}
	}

	/** 静默建会话(打开入口时调用一次);成功记录员工身份做角色化 */
	function warmSession() {
		ensureMallSession()
			.then((s) => {
				sessionStaff.value = s.staff || null;
			})
			.catch(() => {
				// 静默:未就绪不影响浏览,发问时统一报「小芬还在搭建中」
			});
	}

	/** 页面卸载:中断流式(防后台持续收流与离页兜底请求) */
	function dispose() {
		disposed = true;
		mallAbort();
	}

	return {
		messages,
		input,
		inputFocus,
		sending,
		anchorId,
		subtitle,
		greeting,
		chips,
		sessionStaff,
		send,
		tapChip,
		goAction,
		scrollToBottom,
		warmSession,
		dispose,
	};
}

export type AiChatChip = ReturnType<typeof useAiChat>["chips"]["value"][number];
export type AiChatMessage = ReturnType<typeof useAiChat>["messages"]["value"][number];

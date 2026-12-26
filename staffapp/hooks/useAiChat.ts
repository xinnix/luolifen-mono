import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useAiChatStore, type AiChatMessage } from "/@/stores/ai-chat";

/**
 * 问小芬会话组合函数（薄适配层，统一代理到全局 Pinia Store `stores/ai-chat.ts`）。
 * 保留原有导出符号名，确保历史引用与单测兼容。
 */
export function useAiChat() {
	const store = useAiChatStore();
	const {
		messages,
		input,
		inputFocus,
		sending,
		anchorId,
		sessionStaff,
		roleConfig,
	} = storeToRefs(store);

	const subtitle = computed(() => roleConfig.value.roleBadge);
	const greeting = computed(() => roleConfig.value.greeting);
	const chips = computed(() =>
		roleConfig.value.suggestions.map((q) => ({ label: q, q }))
	);

	function tapChip(c: { label: string; q?: string; prefill?: string }) {
		if (c.prefill !== undefined) {
			store.input = c.prefill;
			store.inputFocus = true;
			return;
		}
		void store.send(c.q || c.label);
	}

	return {
		store,
		messages,
		input,
		inputFocus,
		sending,
		anchorId,
		subtitle,
		greeting,
		chips,
		sessionStaff,
		send: store.send,
		stopGeneration: store.stopGeneration,
		retryMessage: store.retryMessage,
		tapChip,
		goAction: store.goAction,
		scrollToBottom: store.scrollToBottom,
		warmSession: store.warmSession,
		dispose: () => {
			// 全局会话由 Pinia 跨页保留，页面卸载不再清空消息
		},
	};
}

export type AiChatChip = { label: string; q?: string; prefill?: string };
export type { AiChatMessage };

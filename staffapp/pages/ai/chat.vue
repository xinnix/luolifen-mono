<template>
	<cl-page fullscreen hide-ai-fab background-color="#FFFFFF" status-bar-background="#FFFFFF">
		<experience-bar />
		<ai-chat-panel standalone />
	</cl-page>
</template>

<script lang="ts" setup>
import { onLoad } from "@dcloudio/uni-app";
import ExperienceBar from "/@/components/experience-bar.vue";
import AiChatPanel from "/@/components/ai-chat-panel.vue";
import { useAiChatStore } from "/@/stores/ai-chat";

/**
 * 问小芬独立全屏页（薄壳复用统一豆包风对话组件 AiChatPanel，并与 Pinia 全局会话同步）。
 */
const store = useAiChatStore();

onLoad(() => {
	store.ensureNamespace();
	store.warmSession();
	store.scrollToBottom();
});
</script>

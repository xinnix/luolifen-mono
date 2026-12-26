<template>
	<ai-sheet-demo v-if="MOCK" v-model="visible" />
</template>

<script lang="ts" setup>
import { computed, watch } from "vue";
import AiSheetDemo from "/@/components/ai-sheet-demo.vue";
import { MOCK } from "/@/config/mock";
import { useAiChatStore } from "/@/stores/ai-chat";

/**
 * 兼容旧入口的薄适配壳：产线统一由 cl-page 内的 AiFloatingAssistant 托管，
 * 若遗留页面通过 v-model 打开，则同步到 Pinia 全局对话状态。
 */
const props = defineProps({
	modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue"]);
const store = useAiChatStore();

const visible = computed({
	get: () => (MOCK ? props.modelValue : store.visible),
	set: (v: boolean) => {
		emit("update:modelValue", v);
		if (!MOCK) {
			if (v) store.open("half");
			else store.close();
		}
	},
});

watch(
	() => props.modelValue,
	(v) => {
		if (MOCK) return;
		if (v && !store.visible) store.open("half");
		if (!v && store.visible) store.close();
	}
);
</script>

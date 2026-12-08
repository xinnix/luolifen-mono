<template>
	<ai-chat-sheet v-if="!MOCK" v-model="visible" />
	<ai-sheet-demo v-else v-model="visible" />
</template>

<script lang="ts" setup>
import { computed } from "vue";
import AiChatSheet from "/@/components/ai-chat-sheet.vue";
import AiSheetDemo from "/@/components/ai-sheet-demo.vue";
import { MOCK } from "/@/config/mock";

/**
 * 问小芬弹层入口(分发器):各页面挂 <ai-sheet v-model>,由 __MOCK__ 决定渲染哪一层。
 * - 产线:ai-chat-sheet.vue,半屏弹层接真接口(交互对齐 1204 设计稿)。
 * - 演示:ai-sheet-demo.vue,脚本化四拍 + 角色切换;编排代码虽随包编译,
 *   产线运行时由 v-if 隔离,演示数据(mock/context)在其内部按 __MOCK__
 *   动态导入,产线包不会加载。
 * 注:两端都需静态注册(uni-app 小程序端不会给异步组件生成 usingComponents)。
 * 外部契约只有 v-model,页面侧零感知。
 */

const props = defineProps({
	modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue"]);

const visible = computed({
	get: () => props.modelValue,
	set: (v: boolean) => emit("update:modelValue", v),
});
</script>

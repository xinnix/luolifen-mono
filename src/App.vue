<template>
	<router-view />
	<cool />
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import Cool from '/@/cool/index.vue';

// 禁用浏览器原生右键菜单,防止通过右键"检查元素/编辑"等操作页面
function onContextMenu(e: MouseEvent) {
	e.preventDefault();
}

onMounted(() => {
	window.addEventListener('contextmenu', onContextMenu);
});

onUnmounted(() => {
	window.removeEventListener('contextmenu', onContextMenu);
});
</script>

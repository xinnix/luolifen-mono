<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<view class="doc mp-html">
		<mp-html :content="content"></mp-html>
	</view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { onReady } from "@dcloudio/uni-app";
import { ref } from "vue";
import { useCool } from "/@/cool";

const themeStore = useThemeStore();

const { router, service } = useCool();

const content = ref("");

onReady(() => {
	const { title, key } = router.query;

	uni.setNavigationBarTitle({
		title,
	});

	service.base.comm
		.param({
			key,
		})
		.then((res) => {
			content.value = res;
		});
});
</script>

<style lang="scss" scoped>
.doc {
	padding: $app-page-padding;
}
</style>

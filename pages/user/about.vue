<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
	<cl-page>
		<view class="page-about">
			<view class="logo">
				<image src="/static/logo-full.png" mode="aspectFit" />
			</view>

			<!-- 版本 -->
			<cl-version-about />

			<cl-list>
				<cl-list-item :label="t('联系我们')" />
			</cl-list>

			<cl-text block align="center" :size="24" color="info" :line-height="1.2" :margin="[80, 0, 0, 0]">
				{{ app.info.desc }}
			</cl-text>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { useThemeStore } from "/@/cool/store/theme";
import { onReady } from "@dcloudio/uni-app";
import { useApp } from "/@/cool";
import { useI18n } from "vue-i18n";

const themeStore = useThemeStore();

const app = useApp();
const { t } = useI18n();

onReady(() => {
	uni.setNavigationBarTitle({
		title: `${t("关于")} ${app.info.name}`,
	});
});
</script>

<style lang="scss" scoped>
.page-about {
	.logo {
		display: flex;
		justify-content: center;
		padding: 100rpx 0;

		image {
			height: 160rpx;
			width: 160rpx;
			border-radius: $app-radius-lg;
			/* 品牌大投影为特殊样式，无对应 token，保留原值 */
			box-shadow: 0 25rpx 30rpx -25rpx #666666;
		}
	}
}
</style>

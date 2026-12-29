<template>
	<cl-page>
		<view class="page-about">
			<view class="logo">
				<image src="/static/logo.png" />
			</view>

			<!-- 真实构建版本（构建期由 git 提交数自动生成） -->
			<view class="version">
				<text class="version-name">v{{ APP_VERSION.version }}</text>
				<text class="version-meta">
					{{ APP_VERSION.builtAt }}<text v-if="APP_VERSION.sha"> · {{ APP_VERSION.sha }}</text>
				</text>
				<text v-if="APP_VERSION.dirty" class="version-dirty">
					当前构建包含未提交改动
				</text>
			</view>

			<cl-list>
				<cl-list-item :label="t('联系我们')" />
			</cl-list>

			<cl-text
				block
				align="center"
				:size="24"
				color="info"
				:line-height="1.2"
				:margin="[80, 0, 0, 0]"
			>
				{{ app.info.desc }}
			</cl-text>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { onReady } from "@dcloudio/uni-app";
import { useApp } from "/@/cool";
import { useI18n } from "vue-i18n";
import { APP_VERSION } from "/@/utils/app-version";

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
	.version {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin-bottom: 32rpx;

		.version-name {
			font-size: 32rpx;
			font-weight: 600;
			color: $lf-ink;
		}

		.version-meta {
			margin-top: 8rpx;
			font-size: 24rpx;
			color: $lf-mute;
		}

		.version-dirty {
			margin-top: 8rpx;
			font-size: 22rpx;
			color: $lf-ink-2;
		}
	}

	.logo {
		display: flex;
		justify-content: center;
		padding: 100rpx 0;

		image {
			height: 160rpx;
			width: 160rpx;
			border-radius: 24rpx;
			box-shadow: 0 25rpx 30rpx -25rpx #666666;
		}
	}
}
</style>

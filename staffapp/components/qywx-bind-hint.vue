<template>
	<view v-if="visible" class="qywx-bind-hint">
		<view class="qywx-bind-hint__main">
			<text class="qywx-bind-hint__text">{{ QYWX_BIND_HINT_TEXT }}</text>
			<view
				class="qywx-bind-hint__btn"
				:class="{ 'is-loading': loading }"
				@tap.stop="onBind"
			>
				{{ loading ? "绑定中…" : QYWX_BIND_HINT_ACTION }}
			</view>
		</view>
		<view class="qywx-bind-hint__close" @tap.stop="onDismiss">
			<ui-icon name="close" :size="24" color="#8A8A92" />
		</view>
	</view>
</template>

<script lang="ts" setup>
import UiIcon from "/@/components/ui-icon.vue";
import { QYWX_BIND_HINT_ACTION, QYWX_BIND_HINT_TEXT } from "/@/utils/qywx-bind-status";

/**
 * 企业微信未绑定提示条（首页「今天」与「我的」页共用）：
 * 紫色系轻提醒卡，展示未绑定提示 + 「去绑定」按钮 + 关闭（本次启动内暂时收起）。
 */
const props = defineProps<{
	visible: boolean;
	loading?: boolean;
}>();

const emit = defineEmits<{
	(e: "bind"): void;
	(e: "dismiss"): void;
}>();

function onBind() {
	if (props.loading) return;
	emit("bind");
}

function onDismiss() {
	emit("dismiss");
}
</script>

<style lang="scss" scoped>
.qywx-bind-hint {
	position: relative;
	box-sizing: border-box;
	margin: 16rpx 0 24rpx;
	padding: 22rpx 20rpx 22rpx 24rpx;
	border-radius: 24rpx;
	background: linear-gradient(180deg, #f7f2fb 0%, #efe8f7 100%);
	border: 1rpx solid #d2c2e8;
	box-shadow: 0 8rpx 24rpx rgba(110, 71, 176, 0.08);
}

.qywx-bind-hint__main {
	display: flex;
	align-items: center;
	gap: 18rpx;
	padding-right: 40rpx;
}

.qywx-bind-hint__text {
	flex: 1;
	min-width: 0;
	font-size: 23rpx;
	line-height: 1.5;
	color: #5b3f8f;
}

.qywx-bind-hint__btn {
	flex: none;
	padding: 12rpx 26rpx;
	border-radius: 999rpx;
	background: #6e47b0;
	color: #fff;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
}

.qywx-bind-hint__btn.is-loading {
	opacity: 0.6;
}

.qywx-bind-hint__close {
	position: absolute;
	top: 10rpx;
	right: 10rpx;
	padding: 10rpx;
	display: flex;
	align-items: center;
	justify-content: center;
}
</style>

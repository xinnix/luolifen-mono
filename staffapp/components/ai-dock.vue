<template>
	<!-- 整条可点:点输入区域即展开问小芬,「问一问」按钮同为视觉入口(冒泡触发同一事件) -->
	<view class="ai-dock" @tap="$emit('open')">
		<view class="ai-dock__spark">
			<ui-icon name="spark" :size="32" color="#2A2A2E" />
		</view>
		<text class="ai-dock__prompt">{{ placeholder }}</text>
		<view class="ai-dock__btn">问一问</view>
	</view>
</template>

<script lang="ts" setup>
import UiIcon from "/@/components/ui-icon.vue";

defineProps({
	placeholder: {
		type: String,
		default: "问小芬：今天该做什么？",
	},
});

defineEmits(["open"]);
</script>

<style lang="scss" scoped>
.ai-dock {
	position: fixed;
	left: 32rpx;
	right: 32rpx;
	bottom: calc(130rpx + constant(safe-area-inset-bottom));
	bottom: calc(130rpx + env(safe-area-inset-bottom));
	z-index: 390;
	display: flex;
	align-items: center;
	gap: 20rpx;
	padding: 18rpx 20rpx;
	border-radius: 44rpx;
	background: rgba(255, 255, 255, 0.95);
	border: 1rpx solid #e6e6ec;
	box-shadow: 0 24rpx 60rpx rgba(42, 42, 46, 0.09);
	backdrop-filter: blur(16px);
	-webkit-backdrop-filter: blur(16px);
	box-sizing: border-box;
}

.ai-dock:active {
	opacity: 0.94;
}

.ai-dock__spark {
	width: 56rpx;
	height: 56rpx;
	border-radius: 50%;
	background: #e8edc8;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.ai-dock__prompt {
	flex: 1;
	min-width: 0;
	font-size: 25rpx;
	color: #8a8a92;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ai-dock__btn {
	flex: none;
	padding: 15rpx 26rpx;
	border-radius: 999rpx;
	background: #1c1c22;
	color: #fff;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
}
</style>

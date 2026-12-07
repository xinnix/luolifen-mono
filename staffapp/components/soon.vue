<template>
	<view class="lf-card soon">
		<view class="soon__icon">
			<ui-icon :name="icon" :size="46" color="#6E47B0" />
		</view>
		<text class="soon__title">即将上线</text>
		<text class="soon__desc">{{ desc }}</text>
		<text class="soon__tag">COMING SOON</text>
	</view>
</template>

<script lang="ts" setup>
import UiIcon from "/@/components/ui-icon.vue";

withDefaults(
	defineProps<{
		desc?: string;
		icon?: string;
	}>(),
	{
		desc: "内容能力建设中，敬请期待。",
		icon: "spark",
	}
);
</script>

<style lang="scss" scoped>
.soon {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 72rpx 36rpx 60rpx;
	text-align: center;
}

.soon__icon {
	width: 104rpx;
	height: 104rpx;
	border-radius: 52rpx;
	background: #efe8f7;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 26rpx;
}

.soon__title {
	display: block;
	font-family: $lf-serif;
	font-size: 42rpx;
	line-height: 1.3;
	color: #2a2a2e;
}

.soon__desc {
	display: block;
	margin-top: 12rpx;
	font-size: 24rpx;
	line-height: 1.6;
	color: #8a8a92;
}

.soon__tag {
	display: block;
	margin-top: 28rpx;
	padding: 7rpx 18rpx;
	border-radius: 999rpx;
	background: #f0f0f4;
	font-size: 19rpx;
	letter-spacing: 2rpx;
	color: #8a8a92;
}
</style>

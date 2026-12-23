<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="ph">
				<text class="ph__mark">体验模式</text>
				<text class="ph__title">{{ title }}</text>
				<text class="ph__desc">体验模式不含此功能，真实环境登录后可正常使用。</text>
				<view class="ph__btn" @tap="back">返回</view>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import ExperienceBar from "/@/components/experience-bar.vue";

const title = ref("体验模式不含此功能");

onLoad((query) => {
	const t = query?.title ? decodeURIComponent(String(query.title)) : "";
	if (t) {
		title.value = t;
	}
});

function back() {
	uni.navigateBack({
		fail: () => {
			uni.reLaunch({ url: "/pages/index/today" });
		},
	});
}
</script>

<style lang="scss" scoped>
.ph {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 240rpx 60rpx 0;
	text-align: center;
}

.ph__mark {
	padding: 6rpx 20rpx;
	border-radius: 999rpx;
	background: $lf-lime;
	color: $lf-ink;
	font-size: 22rpx;
	font-weight: 600;
}

.ph__title {
	margin-top: 30rpx;
	font-family: $lf-serif;
	font-size: 42rpx;
	color: $lf-ink;
}

.ph__desc {
	margin-top: 18rpx;
	font-size: 25rpx;
	line-height: 1.65;
	color: $lf-mute;
}

.ph__btn {
	margin-top: 60rpx;
	padding: 20rpx 70rpx;
	border-radius: 999rpx;
	background: $lf-cta;
	color: #ffffff;
	font-size: 26rpx;
}
</style>

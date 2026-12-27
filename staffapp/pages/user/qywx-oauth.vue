<template>
	<view class="qywx-oauth-page">
		<!-- #ifdef MP-WEIXIN -->
		<view v-if="canAuthorize" class="loading-hint">
			<text class="loading-hint__text">正在前往企业微信授权…</text>
		</view>
		<web-view v-if="canAuthorize" :src="startUrl"></web-view>
		<!-- #endif -->

		<!-- H5 / 体验模式 / 非企微环境 / 缺少 bindToken：降级提示 -->
		<view v-if="!canAuthorize" class="fallback">
			<text class="fallback__title">暂无法进行企业微信授权</text>
			<text class="fallback__desc">{{ fallbackReason }}</text>
			<button class="fallback__btn" @tap="backToLogin">返回登录</button>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { onLoad, onUnload } from "@dcloudio/uni-app";
import { storage, useWx } from "/@/cool";
import { config } from "/@/config";
import { STAFF_LOGIN_URL, isExperienceActive } from "/@/mock/experience/state";
import { buildQywxOauthStartUrl } from "/@/utils/wx-login";
import { markQywxOauthReturned } from "/@/utils/qywx-oauth";

const wx = useWx();

// 当前短时 bindToken（由登录页跳转时通过查询参数传入）
const bindToken = ref("");

// 授权 H5 入口：沿用 service 请求的 API 基址（config.baseUrl），不写死域名
const startUrl = computed(() => buildQywxOauthStartUrl(config.baseUrl, bindToken.value));

// 仅微信小程序 + 企微环境 + 非体验模式 + 有 bindToken 时拉起 web-view
const canAuthorize = computed(
	() => !isExperienceActive() && wx.isWorkEnv() && !!bindToken.value && !!startUrl.value
);

const fallbackReason = computed(() => {
	if (isExperienceActive()) {
		return "体验模式下不支持企业微信手机号授权，请返回登录后使用账号密码或微信登录";
	}
	// #ifndef MP-WEIXIN
	return "请在微信小程序（企业微信客户端内）打开，以完成企业微信手机号授权";
	// #endif
	// #ifdef MP-WEIXIN
	if (!wx.isWorkEnv()) {
		return "当前不在企业微信客户端内，无法使用企业微信授权，请返回登录使用微信登录或账号登录";
	}
	if (!bindToken.value) {
		return "授权凭证缺失，请返回登录页重新点击「企业微信登录」";
	}
	return "当前环境暂不支持企业微信授权，请返回登录使用其他方式登录";
	// #endif
});

onLoad((options: any) => {
	const token = options?.bindToken;
	bindToken.value = typeof token === "string" ? token : token ? String(token) : "";
});

// 离开授权页（web-view 结果页自动返回或用户手动返回）时写入一次性标记，
// 登录页 onShow 据此自动重试企微登录（失败则停留展示手动按钮，不自动循环跳转）
onUnload(() => {
	markQywxOauthReturned(storage);
});

function backToLogin() {
	const pages = getCurrentPages();
	if (pages.length > 1) {
		uni.navigateBack();
	} else {
		uni.reLaunch({ url: STAFF_LOGIN_URL });
	}
}
</script>

<style lang="scss" scoped>
.qywx-oauth-page {
	min-height: 100vh;
	background: #f6f5f8;
}

.loading-hint {
	padding: 80rpx 44rpx;
	display: flex;
	justify-content: center;

	&__text {
		font-size: 28rpx;
		color: $lf-mute;
	}
}

.fallback {
	min-height: 100vh;
	box-sizing: border-box;
	padding: 200rpx 60rpx 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;

	&__title {
		font-size: 36rpx;
		font-weight: 500;
		color: $lf-ink;
		margin-bottom: 24rpx;
	}

	&__desc {
		font-size: 26rpx;
		line-height: 1.6;
		color: $lf-mute;
		margin-bottom: 64rpx;
	}

	&__btn {
		width: 100%;
		height: 88rpx;
		line-height: 88rpx;
		background: $lf-cta;
		color: #fff;
		font-size: 30rpx;
		font-weight: 500;
		border-radius: 999rpx;
		border: none;

		&::after {
			border: none;
		}
	}
}
</style>

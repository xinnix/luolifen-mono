<template>
	<view v-if="active" class="exp-bar" :style="barStyle">
		<view class="exp-bar__main">
			<view class="exp-bar__badge">体验模式</view>
			<text class="exp-bar__text">演示数据 · 当前角色：{{ persona?.roleLabel }}·{{ persona?.name }}</text>
		</view>
		<view class="exp-bar__actions">
			<text class="exp-bar__btn" @tap="toRoles">切换角色</text>
			<text class="exp-bar__btn exp-bar__btn--exit" @tap="onExit">退出体验</text>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import {
	EXPERIENCE_ROLES_URL,
	exitExperience,
	experience,
	getExperiencePersona,
} from "/@/mock/experience/state";

const active = computed(() => experience.active);
const persona = computed(() => getExperiencePersona(experience.role));

/** 微信小程序右上角胶囊安全区：右侧预留胶囊宽度 + 间距，避免「切换角色 / 退出体验」被遮挡 */
const barStyle = computed(() => {
	// #ifdef MP-WEIXIN
	try {
		const rect = (uni as any).getMenuButtonBoundingClientRect?.();
		const windowWidth = uni.getSystemInfoSync().windowWidth || 0;
		if (rect && rect.left > 0 && windowWidth > 0) {
			return { paddingRight: `${Math.ceil(windowWidth - rect.left + 8)}px` };
		}
	} catch (e) {
		// 读取失败时退回默认样式
	}
	// #endif
	return {};
});

function toRoles() {
	// 回到角色选择页时默认重置 demo store（startExperience 会触发 reset）
	uni.navigateTo({ url: "/pages/experience/index?from=bar" });
}

function onExit() {
	// 退出体验：只清体验态（不触碰真实登录态），回到角色选择页便于现场多人轮换，
	// 需要真实登录可从角色选择页底部「返回登录」进入
	exitExperience();
	uni.reLaunch({ url: EXPERIENCE_ROLES_URL });
}
</script>

<style lang="scss" scoped>
.exp-bar {
	position: sticky;
	top: 0;
	z-index: 95;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8rpx;
	padding: 12rpx 18rpx;
	background: #2a2a2e;
	color: #ffffff;
	font-size: 19rpx;
	line-height: 1.4;
}

.exp-bar__main {
	display: flex;
	align-items: center;
	gap: 8rpx;
	flex: 1;
	min-width: 0;
}

.exp-bar__badge {
	flex: none;
	padding: 2rpx 10rpx;
	border-radius: 999rpx;
	background: $lf-lime;
	color: #2a2a2e;
	font-size: 18rpx;
	font-weight: 600;
	letter-spacing: 0;
	white-space: nowrap;
}

.exp-bar__text {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: rgba(255, 255, 255, 0.86);
}

.exp-bar__actions {
	display: flex;
	align-items: center;
	gap: 10rpx;
	flex: none;
}

.exp-bar__btn {
	padding: 3rpx 10rpx;
	border-radius: 999rpx;
	border: 1rpx solid rgba(255, 255, 255, 0.38);
	color: #ffffff;
	font-size: 18rpx;
	white-space: nowrap;
}

.exp-bar__btn--exit {
	border-color: rgba(255, 255, 255, 0.2);
	color: rgba(255, 255, 255, 0.7);
}
</style>

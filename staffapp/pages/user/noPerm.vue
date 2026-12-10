<template>
	<view class="no-perm-page">
		<!-- 品牌字标（与登录页一致） -->
		<view class="brand">
			<text class="brand__wordmark">LUOLIH-FEN</text>
			<text class="brand__sub">罗丽芬经销商助手</text>
		</view>

		<!-- 主要内容区域 -->
		<view class="main-content">
			<!-- 权限徽标：紫丁香圆形底 + 锁形图标 -->
			<view class="perm-badge">
				<ui-icon name="lock" :size="56" color="#6E47B0" />
			</view>

			<!-- 提示文字 -->
			<view class="perm-text">
				<text class="perm-title">您暂无访问权限</text>
				<text class="perm-desc">如需申请，请联系经销商管理员</text>
			</view>
		</view>

		<!-- 底部操作区域 -->
		<view class="bottom-section">
			<button class="back-btn" @click="goToLogin">返回登录</button>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { useStore } from "/@/cool";
import UiIcon from "/@/components/ui-icon.vue";

const { user } = useStore();

// 返回登录：走统一的登出逻辑，避免裸删 token 留下 refreshToken 等残留
const goToLogin = () => {
	user.logout();
};
</script>

<style lang="scss" scoped>
.no-perm-page {
	min-height: 100vh;
	background: linear-gradient(180deg, #f7f2fb 0%, #f6f5f8 42%);
	display: flex;
	flex-direction: column;
	position: relative;
	padding: 0;
	box-sizing: border-box;
}

/* 顶部字标（与登录页一致） */
.brand {
	padding: 28rpx 44rpx 0;
	padding-top: calc(var(--status-bar-height) + 28rpx);
	display: flex;
	flex-direction: column;
	gap: 8rpx;

	.brand__wordmark {
		display: block;
		font-family: $lf-serif;
		font-size: 35rpx;
		letter-spacing: 8rpx;
		line-height: 1.1;
		color: $lf-ink;
	}

	.brand__sub {
		display: block;
		font-size: 23rpx;
		letter-spacing: 1rpx;
		color: $lf-mute;
	}
}

.main-content {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	padding: 0 60rpx;
}

/* 权限徽标 */
.perm-badge {
	width: 168rpx;
	height: 168rpx;
	border-radius: 50%;
	background: $lf-lilac;
	border: 1rpx solid $lf-lilac-line;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 48rpx;
}

.perm-text {
	text-align: center;

	.perm-title {
		display: block;
		font-family: $lf-serif;
		font-size: 40rpx;
		color: $lf-ink;
		letter-spacing: 3rpx;
		line-height: 1.3;
	}

	.perm-desc {
		display: block;
		margin-top: 18rpx;
		font-size: 24rpx;
		color: $lf-mute;
		letter-spacing: 1rpx;
		line-height: 1.6;
	}
}

/* 底部操作（与登录页主按钮一致） */
.bottom-section {
	padding: 40rpx 44rpx 0;
	padding-bottom: calc(40rpx + constant(safe-area-inset-bottom));
	padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
}

.back-btn {
	width: 100%;
	height: 96rpx;
	line-height: 96rpx;
	background: $lf-cta;
	color: #fff;
	font-size: 32rpx;
	font-weight: 500;
	border-radius: 999rpx;
	border: none;
	box-shadow: 0 16rpx 40rpx rgba(28, 28, 34, 0.16);
	transition: all 0.2s ease;

	&::after {
		border: none;
	}

	&:active {
		transform: translateY(2rpx);
		box-shadow: 0 8rpx 20rpx rgba(28, 28, 34, 0.2);
	}
}
</style>

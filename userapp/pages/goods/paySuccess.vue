<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="success-page">
        <!-- 成功图标：渐变圆 + 手绘对勾 + 呼吸光晕 -->
        <view class="success-icon-wrapper">
            <view class="success-halo"></view>
            <view class="success-circle">
                <view class="success-ring"></view>
                <view class="success-check"></view>
            </view>
        </view>

        <!-- 成功标题 -->
        <view class="success-title">兑换成功</view>
        <view class="success-subtitle">订单已生成，请在订单中查看详情</view>

        <!-- 底部按钮 -->
        <view class="button-group">
            <button class="primary-btn" @click="goHome">返回首页</button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { router } from '/@/cool';

const themeStore = useThemeStore();

function goHome() {
    router.push({
        path: '/pages/index/index',
        mode: 'redirectTo'
    });
}
</script>

<style lang="scss" scoped>
.success-page {
    min-height: 90vh;
    background: $app-bg-page;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60rpx 48rpx;
}

.success-icon-wrapper {
    position: relative;
    width: 200rpx;
    height: 200rpx;
    margin-bottom: 48rpx;
    display: flex;
    align-items: center;
    justify-content: center;
}

// 呼吸光晕：品牌色径向渐变，缓慢缩放呼吸
.success-halo {
    position: absolute;
    top: 0;
    left: 0;
    width: 200rpx;
    height: 200rpx;
    border-radius: 50%;
    background: radial-gradient(circle, rgba($app-color-primary-rgb, 0.28) 0%, rgba($app-color-primary-rgb, 0) 70%);
    animation: halo-breathe 2.4s ease-in-out infinite;
}

@keyframes halo-breathe {
    0%,
    100% {
        transform: scale(1);
        opacity: 0.7;
    }

    50% {
        transform: scale(1.25);
        opacity: 1;
    }
}

// 渐变主圆：弹性放大出场
.success-circle {
    position: relative;
    width: 168rpx;
    height: 168rpx;
    border-radius: 50%;
    background: $app-gradient-primary;
    box-shadow: 0 12rpx 32rpx rgba($app-color-primary-rgb, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    animation: circle-in 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

@keyframes circle-in {
    from {
        transform: scale(0);
        opacity: 0;
    }

    to {
        transform: scale(1);
        opacity: 1;
    }
}

// 内圈细环：增加层次感
.success-ring {
    position: absolute;
    top: 12rpx;
    left: 12rpx;
    right: 12rpx;
    bottom: 12rpx;
    border-radius: 50%;
    border: 2rpx solid rgba(255, 255, 255, 0.35);
}

// CSS 手绘对勾：L 形边框旋转 -45°，圆出现后弹性画出
.success-check {
    width: 72rpx;
    height: 38rpx;
    border-left: 10rpx solid #fff;
    border-bottom: 10rpx solid #fff;
    border-radius: 2rpx;
    transform: rotate(-45deg);
    margin-top: -6rpx;
    animation: check-in 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) 0.3s both;
}

@keyframes check-in {
    from {
        transform: rotate(-45deg) scale(0);
        opacity: 0;
    }

    to {
        transform: rotate(-45deg) scale(1);
        opacity: 1;
    }
}

.success-title {
    font-size: $app-font-title-lg;
    font-weight: bold;
    color: $app-text-1;
    margin-bottom: 24rpx;
    text-align: center;
}

.success-subtitle {
    font-size: $app-font-caption;
    color: $app-text-3;
    text-align: center;
    margin-bottom: 80rpx;
    line-height: 1.6;
}

.button-group {
    width: 100%;
    margin-top: auto;
}

// 主按钮：统一 CTA 规格（88rpx 胶囊 + 主渐变 + 品牌投影）
.primary-btn {
    width: 100%;
    height: $app-btn-height;
    background: $app-gradient-primary;
    color: $app-text-inverse;
    border: none;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: bold;
    box-shadow: $app-shadow-primary;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.3s;

    &:active {
        opacity: 0.8;
        transform: scale(0.98);
    }
}

.primary-btn::after {
    border: none;
}
</style>

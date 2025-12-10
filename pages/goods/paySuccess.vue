<template>
    <view class="success-page">
        <!-- 成功图标 -->
        <view class="success-icon-wrapper">
            <view class="success-circle">
                <uni-icons type="checkbox-filled" size="80" color="#fff" />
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
import { router } from '/@/cool';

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
    background: #fff;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60rpx 48rpx;
}

.success-icon-wrapper {
    margin-bottom: 48rpx;
}

.success-circle {
    width: 200rpx;
    height: 200rpx;
    background: #C67C5C;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: scaleIn 0.4s ease-out;
}

@keyframes scaleIn {
    0% {
        transform: scale(0);
    }

    50% {
        transform: scale(1.1);
    }

    100% {
        transform: scale(1);
    }
}

.success-title {
    font-size: 48rpx;
    font-weight: bold;
    color: #333;
    margin-bottom: 24rpx;
    text-align: center;
}

.success-subtitle {
    font-size: 28rpx;
    color: #999;
    text-align: center;
    margin-bottom: 80rpx;
    line-height: 1.6;
}

.button-group {
    width: 100%;
    margin-top: auto;
}

.primary-btn {
    width: 100%;
    height: 96rpx;
    background: #C67C5C;
    color: #fff;
    border: none;
    border-radius: 12rpx;
    font-size: 32rpx;
    font-weight: bold;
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

<template>
    <view class="pay-fail-page">
        <!-- 状态展示区域 -->
        <view class="status-section">
            <view class="fail-icon">
                <uni-icons type="closeempty" size="50" color="#FF4444" />
            </view>
            <text class="status-title">兑换失败</text>
            <text class="status-desc">很抱歉，您的兑换未能成功完成</text>
        </view>

        <!-- 可能的失败原因提示 -->
        <view class="tips-section">
            <text class="tips-title">可能的原因：</text>
            <view class="tips-list">
                <text class="tips-item">• 积分余额不足</text>
                <text class="tips-item">• 商品库存不足</text>
                <text class="tips-item">• 网络连接异常</text>
            </view>
        </view>

        <!-- 底部操作按钮 -->
        <view class="action-section">
            <button class="retry-btn" @click="goBack">返回首页</button>

        </view>
    </view>
</template>

<script setup lang="ts">
import { router } from '/@/cool';

// 重新兑换
function retryExchange() {
    // 返回到商品详情页重新兑换
    uni.navigateBack({
        delta: 1
    });
}

// 返回首页
function goBack() {
    router.push({
        path: '/pages/index/index',
        mode: 'redirectTo'
    });
}
</script>

<style lang="scss" scoped>
.pay-fail-page {
    min-height: 100vh;
    background: #F8F8F8;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0 60rpx;
}

.status-section {
    background: #fff;
    border-radius: 16rpx;
    padding: 80rpx 60rpx 60rpx 60rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    margin-bottom: 40rpx;
    width: 100%;
    box-sizing: border-box;
}

.fail-icon {
    width: 120rpx;
    height: 120rpx;
    background: #FFF5F5;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 32rpx;
}

.status-title {
    font-size: 40rpx;
    font-weight: bold;
    color: #FF4444;
    margin-bottom: 16rpx;
}

.status-desc {
    font-size: 28rpx;
    color: #666;
    line-height: 1.4;
}

.tips-section {
    background: #fff;
    border-radius: 16rpx;
    padding: 40rpx;
    margin-bottom: 80rpx;
    width: 100%;
    box-sizing: border-box;
}

.tips-title {
    font-size: 28rpx;
    color: #333;
    font-weight: 500;
    margin-bottom: 24rpx;
    display: block;
}

.tips-list {
    display: flex;
    flex-direction: column;
    gap: 16rpx;
}

.tips-item {
    font-size: 26rpx;
    color: #666;
    line-height: 1.4;
}

.action-section {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 24rpx;
}

.retry-btn {
    width: 100%;
    height: 96rpx;
    background: #C67C5C;
    color: #fff;
    border: none;
    border-radius: 8rpx;
    font-size: 32rpx;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
}

.retry-btn::after {
    border: none;
}

.back-btn {
    width: 100%;
    height: 96rpx;
    background: #F8F8F8;
    color: #666;
    border: none;
    border-radius: 8rpx;
    font-size: 32rpx;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
}

.back-btn::after {
    border: none;
}
</style>

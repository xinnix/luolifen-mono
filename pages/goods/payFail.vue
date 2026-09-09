<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="pay-fail-page">
        <!-- 状态展示区域 -->
        <view class="status-section">
            <view class="fail-icon">
                <uni-icons type="closeempty" size="50" :color="THEME.error" />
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
import { useThemeStore } from "/@/cool/store/theme";
import { router } from '/@/cool';
import { THEME } from '/@/styles/theme';

const themeStore = useThemeStore();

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
    background: $app-bg-page;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0 60rpx;
}

.status-section {
    background: $app-bg-card;
    border-radius: $app-radius-md;
    padding: 80rpx 60rpx 60rpx 60rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    margin-bottom: 40rpx;
    width: 100%;
    box-sizing: border-box;
    box-shadow: $app-shadow-sm;
}

.fail-icon {
    width: 120rpx;
    height: 120rpx;
    background: $app-color-error-bg;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 32rpx;
}

.status-title {
    font-size: $app-font-title-lg;
    font-weight: bold;
    color: $app-color-error;
    margin-bottom: 16rpx;
}

.status-desc {
    font-size: $app-font-caption;
    color: $app-text-3;
    line-height: 1.4;
}

.tips-section {
    background: $app-bg-card;
    border-radius: $app-radius-md;
    padding: 40rpx;
    margin-bottom: 80rpx;
    width: 100%;
    box-sizing: border-box;
    box-shadow: $app-shadow-sm;
}

.tips-title {
    font-size: $app-font-body-lg;
    color: $app-text-1;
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
    font-size: $app-font-body;
    color: $app-text-2;
    line-height: 1.4;
}

.action-section {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 24rpx;
}

// 主按钮：与支付成功页完全同规格（88rpx 胶囊 + 主渐变 + 品牌投影）
.retry-btn {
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
}

.retry-btn::after {
    border: none;
}
</style>

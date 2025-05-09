<template>
    <view class="pay-result-modal">
        <uni-icons type="close" size="28" class="close-btn" @click="close" />
        <view class="result-title fail">支付失败</view>
        <image class="result-icon" src="/static/pay-fail.png" mode="aspectFit" />
        <view class="result-tip">支付未完成</view>
        <view class="result-divider"></view>
    </view>
</template>

<script setup lang="ts">
function close() {
    uni.navigateBack();
}
</script>

<style scoped>
.pay-result-modal {
    background: #fff;
    border-radius: 12rpx;
    width: 80vw;
    margin: 60rpx auto 0 auto;
    box-shadow: 0 8rpx 32rpx rgba(0, 0, 0, 0.08);
    position: relative;
    padding: 48rpx 0 32rpx 0;
    display: flex;
    flex-direction: column;
    align-items: center;
}

.close-btn {
    position: absolute;
    right: 32rpx;
    top: 24rpx;
    color: #bbb;
}

.result-title {
    font-size: 32rpx;
    font-weight: 500;
    margin-top: 8rpx;
    margin-bottom: 32rpx;
}

.result-title.fail {
    color: #c00;
}

.result-icon {
    width: 96rpx;
    height: 96rpx;
    margin-bottom: 32rpx;
}

.result-tip {
    font-size: 28rpx;
    color: #888;
    margin-bottom: 24rpx;
}

.result-divider {
    width: 60%;
    height: 2rpx;
    background: #eee;
    border-radius: 2rpx;
    margin-top: 8rpx;
}
</style>

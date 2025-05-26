<template>
    <view v-if="show" class="score-dialog-mask">
        <view class="score-dialog">
            <view class="score-dialog-icon">
                <template v-if="iconType === 'uni'">
                    <uni-icons :type="icon" size="48" color="#e06a2b" />
                </template>
                <template v-else>
                    <image :src="icon" class="icon-img" mode="aspectFit" />
                </template>
            </view>
            <view class="score-dialog-title">{{ title }}</view>
            <view class="score-dialog-desc">{{ desc }}</view>
            <view v-if="amount !== undefined" class="score-dialog-amount">+{{ amount }}</view>
            <button class="score-dialog-btn" @click="$emit('confirm')">{{ buttonText }}</button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps({
    show: Boolean,
    icon: { type: String, default: '' }, // 支持图片路径或uni-icons类型
    iconType: { type: String, default: 'uni' }, // 'uni' 或 'img'
    title: { type: String, default: '积分到账' },
    desc: { type: String, default: '您的商品积分已到账' },
    amount: [String, Number],
    buttonText: { type: String, default: '我知道了' }
});
</script>

<style lang="scss" scoped>
.score-dialog-mask {
    position: fixed;
    left: 0;
    top: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.35);
    z-index: 9999;
    display: flex;
    align-items: center;
    justify-content: center;
}

.score-dialog {
    width: 520rpx;
    background: #fff;
    border-radius: 24rpx;
    box-shadow: 0 8rpx 32rpx rgba(0, 0, 0, 0.08);
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 56rpx 32rpx 40rpx 32rpx;
    box-sizing: border-box;
}

.score-dialog-icon {
    width: 96rpx;
    height: 96rpx;
    background: #fff6ef;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 24rpx;

    .icon-img {
        width: 48rpx;
        height: 48rpx;
    }
}

.score-dialog-title {
    font-size: 32rpx;
    font-weight: bold;
    color: #222;
    margin-bottom: 8rpx;
    text-align: center;
}

.score-dialog-desc {
    font-size: 24rpx;
    color: #aaa;
    margin-bottom: 24rpx;
    text-align: center;
}

.score-dialog-amount {
    font-size: 48rpx;
    color: #111;
    font-weight: bold;
    margin-bottom: 32rpx;
    text-align: center;
}

.score-dialog-btn {
    width: 100%;
    height: 80rpx;
    background: #111;
    color: #fff;
    font-size: 26rpx;
    line-height: 80rpx;
    font-weight: bold;
    border-radius: 16rpx;
    margin-top: 8rpx;
}
</style>

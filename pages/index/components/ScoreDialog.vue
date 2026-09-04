<template>
    <view v-if="show" class="score-dialog-mask">
        <view class="score-dialog">
            <view class="score-dialog-icon">
                <template v-if="iconType === 'uni'">
                    <uni-icons :type="icon" size="48" :color="THEME.primary" />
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
import { THEME } from '/@/styles/theme';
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
    background: $app-bg-mask;
    z-index: 9999;
    display: flex;
    align-items: center;
    justify-content: center;
}

.score-dialog {
    width: 520rpx;
    background: $app-bg-card;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-md;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 56rpx $app-page-padding 40rpx $app-page-padding;
    box-sizing: border-box;
}

// 图标衬底圆改为主色浅底
.score-dialog-icon {
    width: 96rpx;
    height: 96rpx;
    background: $app-color-primary-bg;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: $app-space-md;

    .icon-img {
        width: 48rpx;
        height: 48rpx;
    }
}

.score-dialog-title {
    font-size: $app-font-title;
    font-weight: bold;
    color: $app-text-1;
    margin-bottom: $app-space-xs;
    text-align: center;
}

.score-dialog-desc {
    font-size: $app-font-caption;
    color: $app-text-3;
    margin-bottom: $app-space-md;
    text-align: center;
}

// 积分到账数字：本组件焦点，积分色 + 数字字族
.score-dialog-amount {
    font-size: $app-font-display;
    font-family: $app-font-number;
    color: $app-color-points;
    font-weight: bold;
    margin-bottom: $app-space-lg;
    text-align: center;
}

.score-dialog-btn {
    width: 100%;
    height: $app-btn-height;
    background: $app-gradient-primary;
    color: $app-text-inverse;
    font-size: $app-font-body-lg;
    line-height: $app-btn-height;
    font-weight: bold;
    border-radius: $app-radius-pill;
    box-shadow: $app-shadow-primary;
    margin-top: $app-space-xs;
}
</style>

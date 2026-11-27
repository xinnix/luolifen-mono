<template>
    <view v-if="show" class="brand-picker-overlay" @click="$emit('close')">
        <view class="brand-picker-dialog" @click.stop>
            <view class="dialog-header">
                <view class="dialog-icon">
                    <uni-icons type="headphones" size="32" color="#ffffff" />
                </view>
                <text class="dialog-title">选择品牌客服</text>
                <text class="dialog-subtitle">未能识别您的品牌，请选择要咨询的品牌</text>
            </view>

            <view class="brand-picker-list">
                <view class="brand-picker-item" v-for="item in brands" :key="item.id" @click="$emit('pick', item)">
                    <image class="brand-picker-logo" :src="item.logo || '/static/logo.png'" mode="aspectFit" />
                    <text class="brand-picker-name">{{ item.name }}</text>
                    <uni-icons type="right" size="14" :color="THEME.text3" />
                </view>
            </view>

            <view class="brand-picker-footer">
                <uni-icons type="info-filled" size="14" :color="THEME.text3" />
                <text>选择后将记住您的偏好，下次直接为您接转</text>
            </view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { PropType } from 'vue';
import { THEME } from '/@/styles/theme';

// 纯展示组件：品牌清单数据与选择后的对接逻辑由父页持有。
// 样式与 pages/scan/verify.vue 的品牌客服弹窗同源；首页（身份语境）与
// 验证页（码事实语境）的客服分支口径刻意不同，改动时勿互相「统一」。
defineProps({
    show: Boolean,
    brands: { type: Array as PropType<{ id: number; name: string; logo: string }[]>, default: () => [] }
});

defineEmits(['close', 'pick']);
</script>

<style lang="scss" scoped>
.brand-picker-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: $app-bg-mask;
    backdrop-filter: blur(8rpx);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    animation: brandPickerFadeIn 0.3s ease-out;
}

@keyframes brandPickerFadeIn {
    from {
        opacity: 0;
    }

    to {
        opacity: 1;
    }
}

.brand-picker-dialog {
    width: 640rpx;
    max-width: 90vw;
    // 弹窗统一：白底卡片 + md 圆角 + 浮层阴影
    background: $app-bg-card;
    border-radius: $app-radius-md;
    overflow: hidden;
    box-shadow: $app-shadow-md;
    border: 1rpx solid $app-border-color;
    animation: brandPickerSlideUp 0.4s ease-out;
    // 弹窗列布局 + 限高：品牌多时由列表区收缩滚动。
    // 微信小程序竖向滚动容器只配 max-height 拿不到确定高度会无法滚动，
    // 参照 address.vue 的已验证方案：flex 列 + overflow-y:auto
    display: flex;
    flex-direction: column;
    max-height: 80vh;
}

@keyframes brandPickerSlideUp {
    from {
        transform: translateY(60rpx);
        opacity: 0;
    }

    to {
        transform: translateY(0);
        opacity: 1;
    }
}

.dialog-header {
    padding: 56rpx 40rpx 40rpx 40rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    background: linear-gradient(135deg, $app-color-primary-bg, rgba(255, 255, 255, 0.95));
    flex-shrink: 0;
}

.dialog-icon {
    width: 96rpx;
    height: 96rpx;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 32rpx;
    position: relative;
    // 客服图标走品牌渐变（与页面主按钮同源）
    background: $app-gradient-primary;
    box-shadow: 0 8rpx 24rpx rgba($app-color-primary-rgb, 0.3);

    &::before {
        content: "";
        position: absolute;
        width: 100%;
        height: 100%;
        border-radius: 50%;
        background: linear-gradient(135deg, transparent 30%, rgba(255, 255, 255, 0.3));
        top: 0;
        left: 0;
    }
}

.dialog-title {
    // 弹窗标题：title 档 + 一级文字
    font-size: $app-font-title;
    font-weight: 700;
    color: $app-text-1;
    margin-bottom: 20rpx;
    letter-spacing: 1rpx;
    line-height: 1.3;
}

.dialog-subtitle {
    font-size: $app-font-body-lg;
    font-weight: 400;
    color: $app-text-2;
    line-height: 1.5;
    letter-spacing: 0.5rpx;
    max-width: 480rpx;
}

.brand-picker-list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    max-height: 480rpx;
    padding: 8rpx 24rpx;
    background: $app-bg-card;
    box-sizing: border-box;
}

.brand-picker-item {
    display: flex;
    align-items: center;
    gap: 20rpx;
    padding: 24rpx 16rpx;
    border-bottom: 1rpx solid rgba($app-color-primary-rgb, 0.08);
    transition: background 0.2s ease;

    &:last-child {
        border-bottom: none;
    }

    &:active {
        background: $app-bg-fill;
    }
}

.brand-picker-logo {
    width: 64rpx;
    height: 64rpx;
    border-radius: $app-radius-sm;
    background: $app-bg-fill;
    flex-shrink: 0;
}

.brand-picker-name {
    flex: 1;
    font-size: $app-font-body-lg;
    color: $app-text-1;
    font-weight: 600;
    letter-spacing: 0.5rpx;
}

.brand-picker-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8rpx;
    padding: 24rpx 40rpx 40rpx;
    background: $app-bg-page;
    font-size: $app-font-caption;
    color: $app-text-3;
    letter-spacing: 0.5rpx;
    flex-shrink: 0;
}
</style>

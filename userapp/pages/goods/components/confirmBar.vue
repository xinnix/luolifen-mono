<template>
    <view class="confirm-bar">
        <view class="score-info">

            <uni-icons fontFamily="CustomFont" size="24" :color="THEME.primary">{{ '\ue70c' }}</uni-icons>
            <text class="score-value">{{ points }}</text>
            <text class="current-score" v-if="user.token && isInsufficient">积分不足</text>
        </view>
        <view class="action-btns">
            <view class="cart-btn" @click="onAddCart" v-if="showCartBtn">
                <uni-icons type="cart" size="24" :color="THEME.text1" />
            </view>
            <view class="pay-btn" :class="{ 'disabled': !user.token || isInsufficient }" @click="onConfirm">
                {{ !user.token ? '未登录' : (isInsufficient ? '积分不足' : btnText) }}
            </view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useCool, useStore } from '/@/cool';
import { THEME } from '/@/styles/theme';

const { router } = useCool();
const { user } = useStore();

const props = defineProps({
    points: {
        type: [Number, String],
        default: 0
    },
    availablePoints: {
        type: [Number, String],
        default: 0
    },
    btnText: {
        type: String,
        default: '立即兑换'
    },
    showCartBtn: {
        type: Boolean,
        default: false
    }
});

const emit = defineEmits(['confirm', 'addCart']);

const isInsufficient = computed(() => {
    return Number(props.availablePoints) < Number(props.points);
});

function onConfirm() {
    // 检查用户是否登录
    if (!user.token) {
        uni.showModal({
            title: '提示',
            content: '请先登录后再进行兑换',
            confirmText: '去登录',
            success: (res) => {
                if (res.confirm) {
                    router.push('/pages/user/login');
                }
            }
        });
        return;
    }

    if (!isInsufficient.value) {
        emit('confirm');
    }
}

function onAddCart() {
    // 检查用户是否登录
    if (!user.token) {
        uni.showModal({
            title: '提示',
            content: '请先登录后再添加购物车',
            confirmText: '去登录',
            success: (res) => {
                if (res.confirm) {
                    router.push('/pages/user/login');
                }
            }
        });
        return;
    }

    emit('addCart');
}
</script>

<style lang="scss" scoped>
.confirm-bar {
    width: 750rpx;
    margin: 0 auto;
    background: $app-bg-card;
    color: $app-text-1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 36rpx 42rpx;
    // 底部固定容器：追加安全区
    padding-bottom: calc(32rpx + env(safe-area-inset-bottom));
    box-sizing: border-box;
    box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.08); // 顶部投影（浮层阴影反向，色值同 $app-shadow-md 色系）
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    z-index: 100;
}

.action-btns {
    display: flex;
    align-items: center;
    gap: 20rpx;
}

.score-info {
    font-size: $app-font-body-lg;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;
    color: $app-color-points;
    gap: 8rpx;

    .score-icon {
        margin-right: 8rpx;
        font-size: $app-font-body;
    }

    // 本组件视觉焦点：积分数字（与 confirmOrder 合计规格一致）
    .score-value {
        font-family: $app-font-number;
        font-size: $app-font-display;
        font-weight: bold;
        line-height: 48rpx;
        text-align: center;
        display: flex;
        align-items: center;
        letter-spacing: 1rpx;
        color: $app-color-points;
    }

    .current-score {
        font-size: $app-font-caption;
        font-weight: normal;
        margin-left: 16rpx;
        color: $app-text-3;
    }
}

.cart-btn {
    background: $app-bg-card;
    border: 2rpx solid $app-border-color;
    border-radius: $app-radius-pill;
    width: 88rpx;
    height: 88rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}

.pay-btn {
    background: $app-gradient-primary;
    color: $app-text-inverse;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: bold;
    padding: 0 40rpx;
    min-width: 260rpx;
    height: $app-btn-height;
    display: flex;
    align-items: center;
    justify-content: center;
    letter-spacing: 2rpx;
    box-shadow: $app-shadow-primary;

    &.disabled {
        background: $app-border-color;
        color: $app-text-3;
        box-shadow: none;
    }
}
</style>

<template>
    <view class="confirm-bar">
        <view class="score-info">

            <uni-icons fontFamily="CustomFont" size="24" color="#C67C5C">{{ '\ue70c' }}</uni-icons>
            <text class="score-value">{{ points }}</text>
            <text class="current-score" v-if="user.token && isInsufficient">积分不足</text>
        </view>
        <view class="action-btns">
            <view class="cart-btn" @click="onAddCart" v-if="showCartBtn">
                <uni-icons type="cart" size="24" color="#333" />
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
    height: 180rpx;
    margin: 0 auto;
    background: #fff;
    color: #333;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 36rpx 42rpx 56rpx 42rpx;
    box-sizing: border-box;
    z-index: 100;
    box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.08);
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
    font-size: 30rpx;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #C67C5C;
    gap: 8rpx;

    .score-icon {
        margin-right: 8rpx;
        font-size: 26rpx;
    }

    .score-value {
        font-family: Alimama Agile VF;
        font-size: 40rpx;
        font-weight: bold;
        line-height: 48rpx;
        text-align: center;
        display: flex;
        align-items: center;
        letter-spacing: 1rpx;
        color: #C67C5C;
    }

    .current-score {
        font-size: 22rpx;
        font-weight: normal;
        margin-left: 16rpx;
        color: #999;
    }
}

.cart-btn {
    background: #fff;
    border: 2rpx solid #E5E5E5;
    border-radius: 8rpx;
    width: 88rpx;
    height: 88rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}

.pay-btn {
    background: linear-gradient(135deg, #C67C5C 0%, #B5695D 100%);
    color: #fff;
    border-radius: 12rpx;
    font-size: 34rpx;
    font-weight: bold;
    padding: 0 40rpx;
    min-width: 260rpx;
    height: 92rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    letter-spacing: 2rpx;
    box-shadow: 0 6rpx 20rpx rgba(198, 124, 92, 0.3);

    &.disabled {
        background: #E8E4E0;
        color: #999;
        box-shadow: none;
    }
}
</style>

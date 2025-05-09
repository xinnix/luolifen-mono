<template>
    <view class="confirm-bar">
        <view class="total-info">
            <text class="pay-desc"> 合计：{{ points }}积分</text>
            <text class="pay-available">(可用积分{{ availablePoints }})</text>
        </view>
        <view class="pay-btn" @click="onConfirm">{{ btnText }}</view>
    </view>
</template>

<script setup lang="ts">
import { defineProps, defineEmits } from 'vue';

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
        default: '立即支付'
    }
});

const emit = defineEmits(['confirm']);

function onConfirm() {
    emit('confirm');
}
</script>

<style lang="scss" scoped>
.confirm-bar {
    width: 720rpx;
    height: 112rpx;
    border-radius: 12rpx;
    margin: 0 auto;
    background: #000;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 40rpx;
    box-sizing: border-box;

    z-index: 100;
}

.total-info {
    font-size: 18rpx;
    font-weight: 500;
    display: flex;
    align-items: flex-start;
    flex-direction: column;
    justify-content: space-between;

    .pay-desc {
        font-size: 24rpx;
        font-weight: 500;
    }

    .pay-available {
        font-size: 24rpx;
    }
}


.pay-btn {
    color: #fff;
    font-size: 36rpx;
    font-weight: bold;
    padding: 0 40rpx;

    border-radius: 12rpx;

}
</style>

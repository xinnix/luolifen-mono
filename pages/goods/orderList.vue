<template>
    <view class="order-list-page">
        <!-- 顶部导航 -->
        <view class="order-header">
            <uni-icons type="back" size="24" @click="goBack" />
            <text class="order-title">订单详情</text>
            <view class="order-header-right">
                <uni-icons type="more-filled" size="22" />
                <uni-icons type="scan" size="22" />
            </view>
        </view>

        <!-- tab栏 -->
        <view class="order-tabs">
            <view v-for="(tab, idx) in tabs" :key="tab.value"
                :class="['order-tab', { active: currentTab === tab.value }]" @click="currentTab = tab.value">
                {{ tab.label }}
            </view>
        </view>

        <!-- 订单列表 -->
        <view class="order-list">
            <view class="order-card" v-for="order in filteredOrders" :key="order.id">
                <view class="order-shop-row">
                    <text class="order-shop-name">{{ order.shopName }}</text>
                    <text class="order-time">{{ order.time }}</text>
                    <text class="order-status" :class="order.statusClass">{{ order.statusText }}</text>
                </view>
                <view class="order-goods-row">
                    <image class="order-goods-img" :src="order.goodsImg" mode="aspectFill" />
                    <view class="order-goods-info">
                        <view class="order-goods-title">{{ order.goodsName }}</view>
                        <view class="order-goods-qty">x{{ order.count }}</view>
                        <view class="order-goods-score">
                            <uni-icons type="wallet" size="18" color="#E6B76A" />
                            <text class="score-value">{{ order.score }}</text>
                        </view>
                    </view>
                    <button class="order-btn" v-if="order.status === 'waitStore'">确认到店</button>
                </view>
            </view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { onLoad } from '@dcloudio/uni-app';

const tabs = [
    { label: '全部', value: 'all' },
    { label: '待发货', value: 'waitSend' },
    { label: '已发货', value: 'sent' },
    { label: '待到店', value: 'waitStore' },
];
const currentTab = ref('all');

// 示例数据
const orders = ref([
    {
        id: 1,
        shopName: '葛林若品牌旗舰店',
        time: '2023 / 04 / 15 09:30',
        status: 'waitStore',
        statusText: '待到店',
        statusClass: 'status-wait-store',
        goodsImg: '/static/goods-demo.png',
        goodsName: '葛林若出水芙蓉霜',
        count: 1,
        score: 365424,
    },
    {
        id: 2,
        shopName: '葛林若品牌旗舰店',
        time: '2023 / 04 / 15 09:30',
        status: 'waitStore',
        statusText: '待到店',
        statusClass: 'status-wait-store',
        goodsImg: '/static/goods-demo.png',
        goodsName: '葛林若出水芙蓉霜',
        count: 1,
        score: 365424,
    },
]);

const filteredOrders = computed(() => {
    if (currentTab.value === 'all') return orders.value;
    return orders.value.filter(o => o.status === currentTab.value);
});

function goBack() {
    uni.navigateBack();
}
</script>

<style scoped>
.order-list-page {
    background: #fff;
    min-height: 100vh;
    padding-bottom: 32rpx;
}

.order-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 32rpx 32rpx 0 32rpx;
}

.order-title {
    font-size: 36rpx;
    font-weight: bold;
}

.order-header-right {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-tabs {
    display: flex;
    align-items: center;
    gap: 32rpx;
    padding: 32rpx 0 0 32rpx;
}

.order-tab {
    font-size: 32rpx;
    color: #888;
    font-weight: 500;
    padding: 0 8rpx;
    transition: color 0.2s, font-weight 0.2s;
}

.order-tab.active {
    color: #111;
    font-weight: bold;
    font-size: 40rpx;
}

.order-list {
    padding: 0 32rpx;
}

.order-card {
    margin-top: 32rpx;
    background: #fff;
}

.order-shop-row {
    display: flex;
    align-items: center;
    gap: 16rpx;
    margin-bottom: 8rpx;
}

.order-shop-name {
    font-size: 32rpx;
    font-weight: bold;
    color: #222;
}

.order-time {
    font-size: 22rpx;
    color: #888;
    margin-left: 12rpx;
}

.order-status {
    font-size: 24rpx;
    color: #E6B76A;
    margin-left: auto;
}

.status-wait-store {
    color: #E6B76A;
}

.order-goods-row {
    display: flex;
    align-items: center;
    background: #fafafa;
    border-radius: 16rpx;
    padding: 24rpx 16rpx;
    margin-top: 8rpx;
}

.order-goods-img {
    width: 140rpx;
    height: 140rpx;
    border-radius: 8rpx;
    margin-right: 16rpx;
    background: #eee;
}

.order-goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8rpx;
}

.order-goods-title {
    font-size: 28rpx;
    color: #222;
    font-weight: 500;
}

.order-goods-qty {
    font-size: 22rpx;
    color: #888;
}

.order-goods-score {
    display: flex;
    align-items: center;
    font-size: 26rpx;
    color: #E6B76A;
    margin-top: 8rpx;
}

.score-value {
    margin-left: 8rpx;
    font-weight: bold;
}

.order-btn {
    background: #111;
    color: #fff;
    font-size: 28rpx;
    font-weight: bold;
    border-radius: 32rpx;
    padding: 0 32rpx;
    height: 64rpx;
    line-height: 64rpx;
    margin-left: 24rpx;
}
</style>

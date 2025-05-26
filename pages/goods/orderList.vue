<template>
    <view class="order-list-page">

        <!-- tab栏 -->
        <view class="order-tabs">
            <view v-for="(tab, idx) in tabs" :key="tab.value"
                :class="['order-tab', { active: currentTab === tab.value }]" @click="currentTab = tab.value">
                {{ tab.label }}
            </view>
        </view>

        <!-- 订单列表 -->
        <view class="order-list" v-if="list.length > 0">
            <view class="order-card" v-for="order in list" :key="order.id">
                <view class="order-card-header">
                    <view class="order-status-label" :class="'status-' + order.status">
                        {{ statusText(order.status) }}
                    </view>
                    <text class="order-shop-name">{{ order.dealerName }}</text>
                    <text class="order-time">{{ order.createTime }}</text>

                </view>
                <view class="order-goods-row" v-for="goods in JSON.parse(order.goodsInfo || '[]')" :key="goods.id">
                    <image class="order-goods-img" :src="goods.image || defaultImg" mode="aspectFill" />
                    <view class="order-goods-info">
                        <view class="order-goods-title">{{ goods.name }}</view>
                        <view class="order-goods-score"> <uni-icons fontFamily="CustomFont" size="14" color="#DD8560">{{
                            '\ue70c' }}</uni-icons>{{ goods.costPoints || '' }}</view>
                        <view class="order-goods-qty">x{{ goods.count || 1 }}</view>
                    </view>
                </view>
                <view class="order-divider"></view>
                <view class="order-footer">
                    <view class="order-pay-info">
                        实付款 <text class="order-pay-amount">￥{{ order.payAmount || '0.00' }}</text>
                    </view>
                    <view class="order-op-info">
                        <button class="order-detail-btn" @click="goDetail(order.id)">查看详情</button>
                    </view>

                </view>
            </view>
        </view>
        <view class="order-list" v-else>
            <view class="order-empty">
                <text>暂无订单</text>
            </view>
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import { service } from '/@/cool/service';
import { usePager } from '/@/cool';
const user = useUserStore();
const { onRefresh, list } = usePager();
const currentTab = ref('all');
function refresh(params?: any) {
    const { data, next } = onRefresh(params);
    next(service.order.order.page({
        brandId: user.info?.brandId,
        userId: user.info?.id,
        ...data
    }));
}
// 示例数据
const orders = ref<Eps.OrderOrderEntity[]>([]);

function goDetail(id: number) {
    uni.navigateTo({
        url: `/pages/goods/orderDetail?id=${id}`
    });
}
function goBack() {
    uni.navigateBack();
}

onLoad(() => {
    refresh({
        brandId: user.info?.brandId,
    });
});

const statusMap = ['待支付', '已支付', '已发货', '已完成', '已取消'];
function statusText(status: number) {
    return statusMap[status] ?? '未知状态';
}

const defaultImg = '/static/default-goods.png';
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
    border-radius: 12rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.03);
    padding: 0 0 16rpx 0;
    overflow: hidden;
}

.order-card-header {
    display: flex;
    align-items: center;
    gap: 12rpx;
    padding: 16rpx 16rpx 0 16rpx;
}

.order-tag {
    background: #E6B76A;
    color: #fff;
    font-size: 22rpx;
    border-radius: 8rpx;
    padding: 2rpx 12rpx;
    margin-right: 8rpx;
}

.order-shop-name {
    font-size: 28rpx;
    font-weight: bold;
    color: #222;
}

.order-time {
    font-size: 22rpx;
    color: #888;
    margin-left: auto;
}

.order-goods-row {
    display: flex;
    align-items: center;
    background: #fafafa;
    border-radius: 8rpx;
    margin: 16rpx;
    padding: 16rpx;
}

.order-goods-img {
    width: 100rpx;
    height: 100rpx;
    border-radius: 8rpx;
    background: #eee;
    margin-right: 16rpx;
}

.order-goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4rpx;
}

.order-goods-title {
    font-size: 26rpx;
    color: #222;
    font-weight: bold;
}

.order-goods-score {
    font-size: 22rpx;
    color: #888;
}

.order-goods-price {
    font-size: 26rpx;
    color: #111;
    font-weight: bold;
    margin-top: 2rpx;
}

.order-goods-qty {
    font-size: 22rpx;
    color: #888;
    margin-top: 2rpx;
}

.order-divider {
    height: 1rpx;
    background: #eee;
    margin: 0 16rpx;
}

.order-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 16rpx;
    margin-top: 12rpx;
    padding: 0 16rpx 8rpx 0;
}

.order-pay-info {
    font-size: 24rpx;
    color: #888;
}

.order-pay-amount {
    color: #111;
    font-weight: bold;
    margin-left: 4rpx;
}

.order-op-info {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-detail-btn {
    background: #fff;
    color: #111;
    font-size: 24rpx;
    border: 1rpx solid #bbb;
    border-radius: 8rpx;
    padding: 0 24rpx;
    height: 48rpx;
    line-height: 48rpx;
    margin-left: 16rpx;
}

.order-status-btn {
    background: #eee;
    color: #bbb;
    font-size: 24rpx;
    border: none;
    border-radius: 8rpx;
    padding: 0 24rpx;
    height: 48rpx;
    line-height: 48rpx;
}

.order-status-label {

    padding: 0 18rpx;
    height: 40rpx;
    line-height: 40rpx;
    border-radius: 20rpx;
    font-size: 24rpx;
    font-weight: bold;
    background: #f5f5f5;
    color: #888;
}

.status-0 {
    background: #FFF6E5;
    color: #E6B76A;
}

/* 待支付 */
.status-1 {
    background: #E6F7E6;
    color: #4CAF50;
}

/* 已支付 */
.status-2 {
    background: #E6F0FF;
    color: #2196F3;
}

/* 已发货 */
.status-3 {
    background: #F5F5F5;
    color: #888;
}

/* 已完成 */
.status-4 {
    background: #F5F5F5;
    color: #bbb;
}

.order-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100vh;
}

/* 已取消 */
</style>

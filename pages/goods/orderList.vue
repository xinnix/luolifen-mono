<template>
    <view class="order-list-page">

        <!-- 订单列表 -->
        <view class="order-list" v-if="list.length > 0">
            <view class="order-card" v-for="order in list" :key="order.id">
                <!-- 订单头部 -->
                <view class="order-card-header">
                    <view class="order-header-left">
                        <text class="order-shop-name">{{ order.dealerName || '罗丽芬专柜' }}</text>
                        <view class="order-status-label" :class="'status-' + order.status">
                            {{ statusText(order.status) }}
                        </view>
                    </view>
                    <text class="order-time">{{ formatTime(order.createTime) }}</text>
                </view>

                <!-- 商品信息 -->
                <view class="order-goods-section">
                    <view class="order-goods-row" v-for="goods in JSON.parse(order.goodsInfo || '[]')" :key="goods.id">
                        <image class="order-goods-img" :src="goods.image || defaultImg" mode="aspectFill" />
                        <view class="order-goods-info">
                            <view class="order-goods-title">{{ goods.name }}</view>
                            <view class="order-goods-meta">
                                <view class="order-goods-points">
                                    <uni-icons fontFamily="CustomFont" size="14" color="#DD8560">{{ '\ue70c'
                                        }}</uni-icons>
                                    <text>{{ goods.costPoints || '0' }}</text>
                                </view>
                                <view class="order-goods-qty">x{{ goods.count || 1 }}</view>
                            </view>
                        </view>
                    </view>
                </view>

                <!-- 订单底部 -->
                <view class="order-footer">
                    <view class="order-total">
                        <text class="order-total-label">实付款：</text>
                        <text class="order-total-amount">¥{{ order.payAmount || '0.00' }}</text>
                    </view>
                    <view class="order-actions">
                        <button class="order-detail-btn" @click="goDetail(order.id)">查看详情</button>
                        <button v-if="order.status === 2" class="confirm-receipt-btn"
                            @click="confirmReceipt(order.id)">确认收货</button>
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

// 订单状态tab
const tabs = ref([
    { label: '全部', value: 'all' },
    { label: '待支付', value: '0' },
    { label: '已支付', value: '1' },
    { label: '已发货', value: '2' },
    { label: '已完成', value: '3' }
]);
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

// 确认收货
function confirmReceipt(id: number) {
    uni.showModal({
        title: '确认收货',
        content: '确认已收到商品？',
        success: async (res) => {
            if (res.confirm) {
                try {
                    await service.order.order.update({
                        id,
                        confirmTime: new Date(),
                        status: 3 // 更新状态为已完成
                    });
                    uni.showToast({
                        title: '确认收货成功',
                        icon: 'success'
                    });
                    // 刷新列表
                    refresh({
                        brandId: user.info?.brandId,
                    });
                } catch (error) {
                    uni.showToast({
                        title: '操作失败',
                        icon: 'error'
                    });
                }
            }
        }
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

// 格式化时间
function formatTime(time: string) {
    if (!time) return '';
    const date = new Date(time);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const hour = date.getHours().toString().padStart(2, '0');
    const minute = date.getMinutes().toString().padStart(2, '0');
    return `${month}-${day} ${hour}:${minute}`;
}

const defaultImg = '/static/default-goods.png';
</script>

<style scoped>
.order-list-page {
    background: #F8F8F8;
    min-height: 100vh;
    padding-bottom: 32rpx;
}

/* 顶部导航样式 */
.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 120rpx 32rpx 20rpx 32rpx;
    background: #fff;
}

.header-left {
    width: 60rpx;
    display: flex;
    align-items: center;
    justify-content: flex-start;
}

.title {
    font-size: 32rpx;
    font-weight: bold;
    color: #222;
}

.header-right {
    width: 60rpx;
}

/* Tab样式 */
.order-tabs {
    display: flex;
    align-items: center;
    background: #fff;
    padding: 24rpx 32rpx;
    margin-bottom: 16rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.03);
}

.order-tab {
    font-size: 28rpx;
    color: #666;
    font-weight: 500;
    padding: 16rpx 24rpx;
    margin-right: 24rpx;
    border-radius: 24rpx;
    transition: all 0.3s ease;
    background: transparent;
}

.order-tab.active {
    color: #DD8560;
    font-weight: bold;
    background: rgba(221, 133, 96, 0.1);
}

/* 订单列表样式 */
.order-list {
    padding: 32rpx 32rpx;
}

.order-card {
    margin-bottom: 24rpx;
    background: #fff;
    border-radius: 8rpx;
    box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.06);
    overflow: hidden;
}

/* 订单头部 */
.order-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 24rpx 24rpx 16rpx 24rpx;
    border-bottom: 1rpx solid #f5f5f5;
}

.order-header-left {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-shop-name {
    font-size: 26rpx;
    /* font-weight: bold; */
    color: #252525;
}

.order-time {
    font-size: 24rpx;
    color: #999;
}

/* 商品信息区域 */
.order-goods-section {
    padding: 0 24rpx;
}

.order-goods-row {
    display: flex;
    align-items: flex-start;
    padding: 16rpx 0;
    border-bottom: 1rpx solid #f8f8f8;
}

.order-goods-row:last-child {
    border-bottom: none;
}

.order-goods-img {
    width: 120rpx;
    height: 120rpx;
    border-radius: 12rpx;
    background: #f5f5f5;
    margin-right: 20rpx;
    flex-shrink: 0;
}

.order-goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8rpx;
}

.order-goods-title {
    font-size: 28rpx;
    color: #252525;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
}

.order-goods-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 8rpx;
}

.order-goods-points {
    display: flex;
    align-items: center;
    gap: 6rpx;
    color: #DD8560;
    font-size: 24rpx;
    font-weight: 500;
}

.order-goods-qty {
    font-size: 24rpx;
    color: #666;
}

/* 订单底部 */
.order-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20rpx 24rpx 24rpx 24rpx;
    border-top: 1rpx solid #f5f5f5;
    margin-top: 8rpx;
}

.order-total {
    display: flex;
    align-items: center;
}

.order-total-label {
    font-size: 26rpx;
    color: #666;
}

.order-total-amount {
    font-size: 30rpx;
    color: #222;
    font-weight: bold;
    margin-left: 8rpx;
}

.order-actions {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-detail-btn {
    background: #252525;
    color: #fff;
    font-size: 26rpx;
    border-radius: 8rpx;
    padding: 0 32rpx;
    height: 60rpx;
    line-height: 56rpx;
    font-weight: 500;
    transition: all 0.3s ease;
}

.order-detail-btn:active {
    background: rgba(221, 133, 96, 0.1);
}

.confirm-receipt-btn {
    background: #DD8560;
    color: #fff;
    font-size: 26rpx;
    border-radius: 8rpx;
    padding: 0 32rpx;
    height: 60rpx;
    line-height: 56rpx;
    font-weight: 500;
    transition: all 0.3s ease;
}

.confirm-receipt-btn:active {
    background: rgba(221, 133, 96, 0.8);
}

/* 状态标签 */
.order-status-label {
    padding: 6rpx 16rpx;
    font-size: 22rpx;
    font-weight: 500;
    background: #F8F8F8;
    color: #252525;
    border: 1rpx solid #eee;
}

/* 状态颜色 */
/* .status-0 {
    background: rgba(221, 133, 96, 0.1);
    color: #f4f1e1;
}

.status-1 {
    background: rgba(76, 175, 80, 0.1);
    color: #DD8560;
}

.status-2 {
    background: rgba(33, 150, 243, 0.1);
    color: #2196F3;
}

.status-3 {
    background: rgba(102, 102, 102, 0.1);
    color: #666;
}

.status-4 {
    background: rgba(153, 153, 153, 0.1);
    color: #999;
} */

/* 空状态 */
.order-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 120rpx 32rpx;
    color: #999;
    font-size: 28rpx;
}
</style>

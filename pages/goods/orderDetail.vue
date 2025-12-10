<template>
    <view class="order-detail-page">
        <!-- 状态大条 -->
        <view class="order-status-bar">
            <uni-icons type="checkbox-filled" size="36" color="#fff" class="success-icon" />
            <text class="order-status-text">{{
                statusText(order.status)
            }}</text>
        </view>

        <!-- 商品信息 -->
        <view class="info-section">
            <view class="section-title">商品信息</view>
            <view class="goods-list">
                <view class="goods-info-row" v-for="(item, index) in goodsList" :key="index">
                    <image class="goods-img" :src="item.image || item.squarePic || defaultImg" mode="aspectFill" />
                    <view class="goods-info">
                        <view class="goods-title">{{ item.name }}</view>
                        <view class="goods-details">
                            <view class="goods-left">
                                <view class="goods-points">
                                    <uni-icons fontFamily="CustomFont" size="14" color="#C67C5C">{{ '\ue70c'
                                        }}</uni-icons>
                                    <text class="points-value">{{ item.costPoints || item.points || 0 }}</text>
                                </view>
                            </view>
                            <view class="goods-right">
                                <view class="goods-qty">x{{ item.count || 1 }}</view>
                                <view class="goods-subtotal">
                                    <text class="subtotal-label">小计：</text>
                                    <uni-icons fontFamily="CustomFont" size="14" color="#C67C5C">{{ '\ue70c'
                                        }}</uni-icons>
                                    <text class="subtotal-value">{{ (item.costPoints || item.points || 0) * (item.count
                                        || 1) }}</text>
                                </view>
                            </view>
                        </view>
                    </view>
                </view>
            </view>
            <view class="goods-price-total">
                <view class="total-label">合计</view>
                <view class="total-info">
                    <view class="total-quantity">共{{ totalQuantity }}件</view>
                    <view class="total-points">
                        <uni-icons fontFamily="CustomFont" size="20" color="#C67C5C">{{ '\ue70c' }}</uni-icons>
                        <text class="total-points-value">{{ totalPoints }}</text>
                    </view>
                </view>
            </view>
        </view>


        <!-- 门店信息（自提） -->
        <view class="info-section" v-if="order.pickupType === 'pickup'">
            <view class="section-title">自提门店</view>
            <view class="store-section">
                <view class="store-header">
                    <uni-icons type="shop-filled" size="28" color="#C67C5C" />
                    <text class="store-name">
                        {{ dealer.name }}
                    </text>
                </view>
                <view class="store-bottom">
                    <view class="store-address">
                        <uni-icons type="location-filled" size="20" color="#888" />
                        <text class="store-address-text">
                            {{ dealer.address }}
                        </text>
                    </view>
                </view>
            </view>
        </view>

        <!-- 快递地址（快递） -->
        <view class="info-section" v-if="order.pickupType === 'express'">
            <view class="section-title">收货信息</view>
            <view class="info-card">
                <view class="order-info-row">
                    <view class="info-label">收货人</view>
                    <view class="info-value">{{ order.contact }}</view>
                </view>
                <view class="order-info-row">
                    <view class="info-label">联系电话</view>
                    <view class="info-value">{{ order.phone }}</view>
                </view>
                <view class="order-info-row">
                    <view class="info-label">收货地址</view>
                    <view class="info-value" style="text-align: right; max-width: 400rpx;">{{ order.address }}</view>
                </view>
                <view class="order-info-row" v-if="order.logisticsCompany">
                    <view class="info-label">物流公司</view>
                    <view class="info-value">{{ order.logisticsCompany }}</view>
                </view>
                <view class="order-info-row" v-if="order.logisticsNumber">
                    <view class="info-label">物流单号</view>
                    <view class="info-value">{{ order.logisticsNumber }}</view>
                </view>
            </view>
        </view>

        <!-- 支付信息 -->
        <view class="info-section">
            <view class="section-title">支付信息</view>
            <view class="info-card">
                <view class="pay-info-row">
                    <view class="info-label">商品数量</view>
                    <view class="info-value">{{ totalQuantity }}件</view>
                </view>

                <view class="pay-info-row total-row">
                    <view class="info-label">实付积分</view>
                    <view class="info-value total">
                        <uni-icons fontFamily="CustomFont" size="20" color="#C67C5C">{{ '\ue70c' }}</uni-icons>
                        <text>{{ order.points || 0 }}</text>
                    </view>
                </view>
            </view>
        </view>


        <!-- 订单信息 -->
        <view class="info-section">
            <view class="section-title">订单信息</view>
            <view class="info-card">
                <view class="order-info-row">
                    <view class="info-label">订单编号</view>
                    <view class="info-value">{{ order.orderNum }}</view>
                </view>
                <view class="order-info-row">
                    <view class="info-label">下单时间</view>
                    <view class="info-value">{{ order.createTime }}</view>
                </view>
                <view class="order-info-row">
                    <view class="info-label">发货时间</view>
                    <view class="info-value">{{ order.sendTime }}</view>
                </view>
                <view class="order-info-row">
                    <view class="info-label">收货时间</view>
                    <view class="info-value">{{ order.confirmTime }}</view>
                </view>
            </view>
        </view>

        <!-- 确认收货按钮 -->
        <view class="confirm-receipt-section" v-if="order.status === 2">
            <button class="confirm-receipt-btn" @click="confirmReceipt">确认收货</button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { service } from '/@/cool/service';

const order = ref<any>({});
const goods = ref<any>({});
const goodsList = ref<any[]>([]);
const defaultImg = '/static/default-goods.png';
const dealer = ref<any>({});

// 计算商品总数量
const totalQuantity = computed(() => {
    return goodsList.value.reduce((sum, item) => sum + (item.count || 1), 0);
});

// 计算总积分
const totalPoints = computed(() => {
    return order.value.points || 0;
});
const statusMap = ['待支付', '已支付', '已发货', '已完成', '已取消'];
function statusText(status: number) {
    return statusMap[status] ?? '未知状态';
}

// 确认收货
function confirmReceipt() {
    uni.showModal({
        title: '确认收货',
        content: '确认已收到商品？',
        success: async (res) => {
            if (res.confirm) {
                try {
                    await service.order.order.update({
                        id: order.value.id,
                        confirmTime: new Date(),
                        status: 3 // 更新状态为已完成
                    });
                    uni.showToast({
                        title: '确认收货成功',
                        icon: 'success'
                    });
                    // 更新本地订单状态
                    order.value.status = 3;
                    // 返回上一页并触发刷新
                    uni.navigateBack({
                        delta: 1,
                        success: () => {
                            // 通过事件总线通知订单列表页面刷新
                            uni.$emit('orderStatusChanged', {
                                orderId: order.value.id,
                                newStatus: 3
                            });
                        }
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


onLoad(async (params) => {
    const id = params?.id;
    order.value = await service.order.order.info({ id });

    // 获取商品列表
    if (order.value.goodsInfo && Array.isArray(order.value.goodsInfo)) {
        goodsList.value = order.value.goodsInfo;
        // 保持向后兼容
        goods.value = order.value.goodsInfo[0] || {};
    } else {
        goodsList.value = [];
        goods.value = {};
    }

    // 只有自提订单才获取门店信息
    if (order.value.pickupType === 'pickup' && order.value.dealerId) {
        dealer.value = await service.dealer.dealer.info({ id: order.value.dealerId });
    }
});
</script>

<style scoped>
.order-detail-page {
    background: #f8f9fa;
    min-height: 100vh;
    padding-bottom: 52rpx;
}

.order-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 32rpx 32rpx 0 32rpx;
}

.order-title {
    font-size: 40rpx;
    font-weight: bold;
    color: #222;
}

.order-header-right {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-status-bar {
    background: linear-gradient(135deg, #C67C5C, #E89B7A);
    color: #fff;
    display: flex;
    align-items: center;
    font-size: 36rpx;
    font-weight: bold;
    padding: 40rpx 32rpx;
    margin-bottom: 24rpx;
    box-shadow: 0 4rpx 12rpx rgba(221, 133, 96, 0.2);
}

.order-status-text {
    margin-left: 20rpx;
    font-size: 36rpx;
    font-weight: 600;
}

.info-section {
    margin-bottom: 32rpx;
}

.section-title {
    font-size: 32rpx;
    font-weight: bold;
    margin: 0 32rpx 20rpx 32rpx;
    color: #222;
    position: relative;
    padding-left: 16rpx;
}

.section-title::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    transform: translateY(-50%);
    width: 6rpx;
    height: 32rpx;
    background: #C67C5C;
    border-radius: 3rpx;
}

.info-card {
    background: #fff;
    border-radius: 16rpx;
    margin: 0 32rpx;
    padding: 24rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
}

.goods-list {
    display: flex;
    flex-direction: column;
    gap: 16rpx;
}

.goods-info-row {
    display: flex;
    align-items: flex-start;
    margin: 0 32rpx;
    background: #fff;
    padding: 24rpx;
    border-radius: 16rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
}

.goods-price {
    color: #666;
    font-size: 28rpx;
    font-weight: 500;
}

.goods-price-total {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 20rpx 32rpx 0 32rpx;
    background: #fff;
    padding: 24rpx;
    border-radius: 16rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
}

.total-label {
    font-size: 28rpx;
    color: #666;
    font-weight: 500;
}

.total-info {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.total-quantity {
    font-size: 24rpx;
    color: #666;
}

.total-points {
    display: flex;
    align-items: center;
    gap: 6rpx;
}

.total-points-value {
    font-size: 36rpx;
    color: #C67C5C;
    font-weight: bold;
    line-height: 1;
}

.goods-info-right {
    margin-left: auto;
    font-size: 32rpx;
    font-weight: bold;
    color: #C67C5C;
}

.goods-img {
    width: 140rpx;
    height: 140rpx;
    border-radius: 12rpx;
    background: #eee;
    margin-right: 20rpx;
}

.goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 12rpx;
}

.goods-title {
    font-size: 30rpx;
    color: #222;
    font-weight: bold;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
}

.goods-details {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
}

.goods-left {
    flex: 1;
}

.goods-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8rpx;
}

.goods-points {
    display: flex;
    align-items: center;
    gap: 6rpx;
}

.points-value {
    font-size: 24rpx;
    color: #C67C5C;
    font-weight: 500;
}

.goods-qty {
    font-size: 24rpx;
    color: #666;
    font-weight: 500;
}

.goods-subtotal {
    display: flex;
    align-items: center;
    gap: 4rpx;
    padding: 6rpx 10rpx;
    background: #fef7f4;
    border-radius: 4rpx;
}

.subtotal-label {
    font-size: 22rpx;
    color: #666;
}

.subtotal-value {
    font-size: 24rpx;
    color: #C67C5C;
    font-weight: bold;
}

.goods-meta-row {
    display: flex;
    align-items: center;
    gap: 32rpx;
    margin: 0 32rpx 16rpx 32rpx;
    font-size: 28rpx;
    color: #666;
}

.meta-value {
    color: #222;
    font-weight: 500;
}

.qrcode-section {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin: 32rpx 0;
    background: #fff;
    padding: 40rpx;
    border-radius: 16rpx;
    margin: 24rpx 32rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
}

.qrcode-img {
    width: 400rpx;
    height: 400rpx;
    margin-bottom: 20rpx;
    border-radius: 12rpx;
}

.qrcode-code {
    font-size: 32rpx;
    color: #222;
    margin-top: 16rpx;
    font-weight: 600;
    letter-spacing: 2rpx;
}

.store-section {
    background: #fff;
    border-radius: 16rpx;
    margin: 0 32rpx;
    padding: 32rpx;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
}

.store-header {
    display: flex;
    align-items: center;
    font-size: 32rpx;
    font-weight: bold;
    color: #222;
    margin-bottom: 20rpx;
    gap: 12rpx;
}

.store-name {
    flex: 1;
}

.store-bottom {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    margin-top: 16rpx;
}

.store-distance {
    margin-left: auto;
    color: #888;
    font-size: 28rpx;
}

.store-meta {
    display: flex;
    align-items: center;
    margin: 16rpx 0;
    color: #666;
    font-size: 26rpx;
}

.store-address {
    display: flex;
    align-items: flex-start;
    gap: 8rpx;
    color: #666;
    font-size: 28rpx;
    line-height: 1.4;
    flex: 1;
    margin-right: 20rpx;
}

.store-address-text {
    flex: 1;
    line-height: 1.5;
}

.store-contact {
    display: flex;
    align-items: center;
    gap: 20rpx;
    flex-shrink: 0;
}

.info-label {
    font-size: 28rpx;
    color: #666;
    font-weight: 500;
}

.info-value {
    font-size: 28rpx;
    color: #222;
    font-weight: 500;
    text-align: right;
    display: flex;
    align-items: center;
    gap: 6rpx;
    justify-content: flex-end;
}

.pay-info-row,
.ship-info-row,
.order-info-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16rpx 0;
    border-bottom: 1rpx solid #f5f5f5;
}

.pay-info-row:last-child,
.ship-info-row:last-child,
.order-info-row:last-child {
    border-bottom: none;
}

.total-row {
    background: #fef7f4;
    margin: 16rpx -24rpx -24rpx -24rpx;
    padding: 20rpx 24rpx;
    border-radius: 0 0 16rpx 16rpx;
    border-bottom: none !important;
}

.total-row .info-label {
    font-size: 30rpx;
    font-weight: bold;
    color: #C67C5C;
}

.total-row .info-value.total {
    font-size: 32rpx;
    font-weight: bold;
    color: #C67C5C;
    display: flex;
    align-items: center;
    gap: 6rpx;
}

.info-value.discount {
    color: #52c41a;
}

.confirm-receipt-section {
    margin: 40rpx 32rpx 32rpx 32rpx;
    padding: 0;
}

.confirm-receipt-btn {
    width: 100%;
    background: linear-gradient(135deg, #C67C5C, #E89B7A);
    color: #fff;
    font-size: 36rpx;
    border-radius: 16rpx;
    height: 96rpx;
    line-height: 96rpx;
    font-weight: 600;
    text-align: center;
    transition: all 0.3s ease;
    box-shadow: 0 4rpx 12rpx rgba(221, 133, 96, 0.3);
    border: none;
}

.confirm-receipt-btn:active {
    background: linear-gradient(135deg, rgba(221, 133, 96, 0.9), rgba(232, 155, 122, 0.9));
    transform: translateY(2rpx);
    box-shadow: 0 2rpx 8rpx rgba(221, 133, 96, 0.3);
}
</style>

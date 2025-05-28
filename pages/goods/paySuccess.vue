<template>
    <view class="success-page">
        <!-- 成功提示区域 -->
        <view class="success-banner">
            <uni-icons type="checkbox-filled" size="30" color="#fff" class="success-icon" />
            <view class="success-title-row">
                <text class="success-title">兑换成功</text>
                <text class="success-tip">去「订单」查看</text>
            </view>


        </view>

        <!-- 商品信息 -->
        <view class="product-section">
            <view class="section-title">商品信息</view>
            <view class="product-card">
                <image class="product-img" :src="goods.image || goods.squarePic || '/static/goods-placeholder.png'"
                    mode="aspectFill" />
                <view class="product-info">
                    <view class="product-name">{{ goods.name || '商品名称' }}</view>
                    <view class="product-quantity">x{{ goods.count || 1 }}</view>
                    <view class="product-validity" v-if="goods.validityDate">
                        <text class="validity-label">有效期至</text>
                        <text class="validity-date">{{ goods.validityDate }}</text>
                        <text class="validity-period">到期</text>
                    </view>
                </view>
            </view>
        </view>

        <!-- 兑换详情 -->
        <view class="exchange-details">
            <view class="detail-row">
                <text class="detail-label">消耗积分</text>
                <text class="detail-value">{{ order.points || 0 }}</text>
            </view>
            <view class="detail-row">
                <text class="detail-label">兑换时间</text>
                <text class="detail-value">{{ order.createTime || '' }}</text>
            </view>
        </view>

        <!-- 二维码区域 -->
        <view class="qr-section">
            <view class="qr-code" v-if="order.qrCode">
                <image class="qr-image" :src="order.qrCode" mode="aspectFit" />
            </view>
            <view class="qr-code" v-else>
                <view class="qr-placeholder">
                    <view class="qr-mock"></view>
                </view>
            </view>
            <text class="qr-number">{{ order.verificationCode || order.orderNum || '' }}</text>
        </view>

        <!-- 店铺信息 -->
        <view class="store-info" v-if="dealer.name">
            <view class="store-header">
                <uni-icons type="map" size="20" color="#333" />
                <text class="store-name">{{ dealer.name }}</text>
            </view>
            <view class="store-address">
                <uni-icons type="location-filled" size="16" color="#666" />
                <text class="address-text">{{ dealer.address }}</text>
                <view class="store-actions">
                    <uni-icons type="phone-filled" size="18" color="#666" />
                    <uni-icons type="navigate-filled" size="18" color="#666" />
                </view>
            </view>
        </view>

        <!-- 底部按钮 -->
        <view class="bottom-action">
            <button class="confirm-btn" @click="goHome">我知道了</button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { router, service } from '/@/cool';

const order = ref<any>({});
const goods = ref<any>({});
const dealer = ref<any>({});

function goHome() {
    router.push({
        path: '/pages/index/index',
        mode: 'redirectTo'
    });
}

onLoad(async (params: any) => {
    const id = params?.id;
    if (id) {
        try {
            // 获取订单信息
            order.value = await service.order.order.info({ id });

            // 获取商品信息（从订单的商品信息中获取第一个商品）
            goods.value = (order.value.goodsInfo && order.value.goodsInfo[0]) || {};

            // 获取门店信息
            if (order.value.dealerId) {
                dealer.value = await service.dealer.dealer.info({ id: order.value.dealerId });
            }
        } catch (error) {
            console.error('获取订单详情失败:', error);
        }
    }
});
</script>

<style lang="scss" scoped>
.success-page {
    min-height: 100vh;
    background: #fff;
    padding-bottom: 120rpx;
}

.success-banner {
    background: #333;
    color: #fff;
    padding: 32rpx;
    display: flex;
    align-items: center;
    gap: 12rpx;

    .success-title-row {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 12rpx;
        font-size: 32rpx;
        margin-left: 12rpx;

        .success-tip {
            font-size: 28rpx;
            margin-left: auto;
            opacity: 0.8;
        }
    }
}

.success-icon {
    flex-shrink: 0;
}

.success-title {
    font-size: 32rpx;
    font-weight: bold;
}

.success-tip {
    font-size: 28rpx;
    margin-left: auto;
    opacity: 0.8;
}

.product-section {
    padding: 32rpx;
}

.section-title {
    font-size: 32rpx;
    font-weight: bold;
    color: #333;
    margin-bottom: 24rpx;
}

.product-card {
    display: flex;
    align-items: flex-start;
    gap: 24rpx;
    font-weight: 350;
}

.product-img {
    width: 120rpx;
    height: 120rpx;
    background: #f0f0f0;
    border-radius: 8rpx;
}

.product-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8rpx;
}

.product-name {
    font-size: 30rpx;
    color: #333;
    font-weight: 500;
}

.product-quantity {
    font-size: 24rpx;
    color: #666;
}

.product-validity {
    display: flex;
    align-items: center;
    gap: 8rpx;
    margin-top: 8rpx;
}

.validity-label {
    font-size: 24rpx;
    color: #666;
}

.validity-date {
    font-size: 24rpx;
    color: #DD8560;
}

.validity-period {
    font-size: 24rpx;
    color: #DD8560;
}

.exchange-details {
    padding: 0 32rpx;
    margin-bottom: 32rpx;
}

.detail-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16rpx 0;
}

.detail-label {
    font-size: 28rpx;
    color: #333;
}

.detail-value {
    font-size: 28rpx;
    color: #333;
    font-weight: 500;
}

.qr-section {
    padding: 32rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-bottom: 32rpx;
}

.qr-code {
    width: 300rpx;
    height: 300rpx;
    margin-bottom: 16rpx;
}

.qr-image {
    width: 100%;
    height: 100%;
    border-radius: 8rpx;
}

.qr-placeholder {
    width: 100%;
    height: 100%;
    border: 2rpx solid #ddd;
    border-radius: 8rpx;
    display: flex;
    align-items: center;
    justify-content: center;
}

.qr-mock {
    width: 160rpx;
    height: 160rpx;
    background: #f0f0f0;
    border-radius: 4rpx;
    position: relative;
}

.qr-mock::before,
.qr-mock::after {
    content: '';
    position: absolute;
    background: #333;
}

.qr-mock::before {
    width: 24rpx;
    height: 24rpx;
    top: 12rpx;
    left: 12rpx;
}

.qr-mock::after {
    width: 24rpx;
    height: 24rpx;
    top: 12rpx;
    right: 12rpx;
}

.qr-number {
    font-size: 24rpx;
    color: #666;
    letter-spacing: 2rpx;
}

.store-info {
    margin: 0 32rpx;
    padding: 24rpx;
    background: rgba(196, 196, 196, 0.1);
    border-radius: 8rpx;
}

.store-header {
    display: flex;
    align-items: center;
    gap: 12rpx;
    margin-bottom: 16rpx;
}

.store-name {
    font-size: 28rpx;
    font-weight: bold;
    color: #333;
}

.store-address {
    display: flex;
    align-items: center;
    gap: 12rpx;
}

.address-text {
    font-size: 24rpx;
    color: #666;
    flex: 1;
}

.store-actions {
    display: flex;
    align-items: center;
    gap: 24rpx;
}

.bottom-action {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background: #fff;
    padding: 32rpx;
    padding-bottom: calc(32rpx + env(safe-area-inset-bottom));
    box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.08);
}

.confirm-btn {
    width: 100%;
    height: 96rpx;
    background: #333;
    color: #fff;
    border: none;
    border-radius: 8rpx;
    font-size: 32rpx;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;
}

.confirm-btn::after {
    border: none;
}
</style>

<template>
    <view class="order-detail-page">
        <!-- 状态大条 -->
        <view class="order-status-bar">
            <uni-icons type="checkbox-filled" size="30" color="#fff" class="success-icon" />
            <text class="order-status-text">{{
                statusText(order.status)
            }}</text>
        </view>

        <!-- 商品信息 -->
        <view class="section-title">商品信息</view>
        <view class="goods-info-row">
            <image class="goods-img" :src="goods.image || defaultImg" mode="aspectFill" />
            <view class="goods-info">
                <view class="goods-title">{{ goods.name }}</view>
                <view class="goods-qty">x{{ goods.count }}</view>
            </view>
            <view class="goods-info-right">
                <view class="goods-price">￥{{ goods.price / 100 }}</view>
            </view>
        </view>
        <view class="goods-price-total">
            <view>实付</view>
            <view class="meta-value">￥{{ order.cash / 100 }}</view>
        </view>


        <!-- 二维码区 -->
        <!-- <view class="qrcode-section" v-if="order.status === 1">
            <image class="qrcode-img" :src="order.qrCode || qrcodePlaceholder" mode="aspectFit" />
            <view class="qrcode-code">{{ order.verifyCode }}</view>
        </view> -->

        <!-- 门店信息 -->
        <view class="section-title">自提门店</view>
        <view class="store-section">
            <view class="store-header">
                <text class="store-name">
                    {{ dealer.name }}
                </text>
            </view>
            <!-- <view class="store-meta">
                <cl-icon name="time" size="22" color="#888" />
                <text>{{ dealer.storeTime }}</text>
            </view> -->
            <view class="store-bottom">
                <view class="store-address">
                    <text class="store-address">
                        {{ dealer.address }}
                    </text>
                </view>
                <view class="store-contact">
                    <uni-icons type="phone-filled" size="20"></uni-icons>
                    <uni-icons type="paperplane-filled" size="20"></uni-icons>
                </view>
            </view>

        </view>

        <!-- 支付信息 -->
        <view class=" section-title">支付信息
        </view>
        <view class="pay-info-row">
            <view>商品总额</view>
            <view class="meta-value">￥{{ order.price / 100 }}</view>
        </view>
        <view class="pay-info-row">
            <view>商品优惠</view>
            <view class="meta-value">-￥{{ order.discount / 100 }}</view>
        </view>
        <view class="pay-info-row">
            <view>积分抵扣</view>
            <view class="meta-value">-{{ order.points }}</view>
        </view>
        <view class="pay-info-row">
            <view>实付</view>
            <view class="meta-value">￥{{ order.cash / 100 }}</view>
        </view>

        <!-- 收货信息 -->
        <!-- <view class="section-title">收货信息</view>
        <view class="ship-info-row">
            <view>收货人</view>
            <view class="meta-value">{{ order.receiver }}</view>
        </view>
        <view class="ship-info-row">
            <view>联系电话</view>
            <view class="meta-value">{{ order.phone }}</view>
        </view>
        <view class="ship-info-row">
            <view>收货地址</view>
            <view class="meta-value">{{ order.address }}</view>
        </view>
        <view class="ship-info-row">
            <view>物流信息</view>
            <view class="meta-value">{{ order.deliveryInfo }}</view>
        </view> -->

        <!-- 订单信息 -->
        <view class="section-title">订单信息</view>
        <view class="order-info-row">
            <view>订单编号</view>
            <view class="meta-value">{{ order.orderNum }}</view>
        </view>
        <view class="order-info-row">
            <view>下单时间</view>
            <view class="meta-value">{{ order.createTime }}</view>
        </view>
        <!-- <view class="order-info-row">
            <view>发货时间</view>
            <view class="meta-value">{{ order.sendTime }}</view>
        </view> -->
        <view class="order-info-row">
            <view>发货时间</view>
            <view class="meta-value">{{ order.sendTime }}</view>
        </view>
        <view class="order-info-row">
            <view>收货时间</view>
            <view class="meta-value">{{ order.confirmTime }}</view>
        </view>

        <!-- 确认收货按钮 -->
        <view class="confirm-receipt-section" v-if="order.status === 2">
            <button class="confirm-receipt-btn" @click="confirmReceipt">确认收货</button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { service } from '/@/cool/service';
import { router } from '/@/cool';
const order = ref<any>({});
const goods = ref<any>({});
const defaultImg = '/static/default-goods.png';
const qrcodePlaceholder = '/static/qrcode-placeholder.png';
const dealer = ref<any>({});
const statusMap = ['待支付', '已支付', '已发货', '已完成', '已取消'];
function statusText(status: number) {
    return statusMap[status] ?? '未知状态';
}

function goBack() {
    uni.navigateBack();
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
                    // 刷新父页面
                    router.back();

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
    order.value = await service.order.order.info({ id })
    goods.value = (order.value.goodsInfo && order.value.goodsInfo[0]) || {};
    dealer.value = await service.dealer.dealer.info({ id: order.value.dealerId });
});
</script>

<style scoped>
.order-detail-page {
    background: #fff;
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
    font-size: 36rpx;
    font-weight: bold;
}

.order-header-right {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-status-bar {
    background: #111;
    color: #fff;
    display: flex;
    align-items: center;
    font-size: 32rpx;
    font-weight: bold;
    padding: 32rpx 0 32rpx 32rpx;

}

.order-status-text {
    margin-left: 16rpx;
    font-size: 32rpx;
}

.section-title {
    font-size: 28rpx;
    font-weight: bold;
    margin: 32rpx 0 16rpx 32rpx;
}

.goods-info-row {
    display: flex;
    align-items: center;
    margin: 0 32rpx 16rpx 32rpx;
}

.goods-price {
    color: #aaa;
    font-size: 24rpx;
}

.goods-price-total {
    display: flex;
    align-items: center;
    flex-direction: row;
    justify-content: flex-end;
    margin: 0 32rpx 16rpx 32rpx;
    font-size: 28rpx;
    font-weight: bold;
}

.goods-info-right {
    margin-left: auto;
    font-size: 28rpx;
    font-weight: bold;
}


.goods-img {
    width: 120rpx;
    height: 120rpx;
    border-radius: 8rpx;
    background: #eee;
    margin-right: 16rpx;
}

.goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8rpx;
}

.goods-title {
    font-size: 28rpx;
    color: #222;
    font-weight: bold;
}

.goods-qty {
    font-size: 22rpx;
    color: #888;
}

.goods-meta-row {
    display: flex;
    align-items: center;
    gap: 32rpx;
    margin: 0 32rpx 16rpx 32rpx;
    font-size: 24rpx;
    color: #888;
}

.meta-value {
    color: #222;
}

.qrcode-section {
    display: flex;

    flex-direction: column;
    align-items: center;
    margin: 24rpx 0;
}

.qrcode-img {
    width: 400rpx;
    height: 400rpx;
    margin-bottom: 12rpx;
}

.qrcode-code {
    font-size: 28rpx;
    color: #222;
    margin-top: 8rpx;
}

.store-section {
    background: #c4c4c450;
    border-radius: 12rpx;
    margin: 0 32rpx 32rpx 32rpx;
    padding: 24rpx;
}

.store-header {
    display: flex;
    align-items: center;

    font-size: 28rpx;
    font-weight: bold;
    color: #222;
}

.store-bottom {
    display: flex;
    align-items: center;
    flex-direction: row;
    justify-content: space-between;
}


.store-distance {
    margin-left: auto;
    color: #888;
    font-size: 24rpx;
}

.store-meta {
    display: flex;
    align-items: center;
    margin: 12rpx 0;
    color: #888;
    font-size: 22rpx;
}

.store-address {
    display: flex;
    align-items: center;
    gap: 8rpx;
    color: #888;
    font-size: 24rpx;
    line-height: 32rpx;
    margin-bottom: 8rpx;
}

.store-contact {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.pay-info-row,
.ship-info-row,
.order-info-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0 32rpx 8rpx 32rpx;
    font-size: 24rpx;
    color: #888;
}

.pay-info-row .meta-value,
.ship-info-row .meta-value,
.order-info-row .meta-value {
    color: #222;
    /* font-weight: bold; */
}

.confirm-receipt-section {
    margin: 32rpx;
    padding: 24rpx 0;
}

.confirm-receipt-btn {
    width: 100%;
    background: #DD8560;
    color: #fff;
    font-size: 32rpx;
    border-radius: 12rpx;
    height: 88rpx;
    line-height: 88rpx;
    font-weight: 500;
    text-align: center;
    transition: all 0.3s ease;
}

.confirm-receipt-btn:active {
    background: rgba(221, 133, 96, 0.8);
}
</style>

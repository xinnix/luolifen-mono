<template>
    <cl-page>
        <view class="confirm-order-page">
            <!-- 店铺与地址信息 -->
            <view class="shop-info-card">
                <view class="shop-header">
                    <view class="shop-left">
                        <uni-icons type="map" size="20" color="#555" class="location-icon" />
                        <view class="shop-name-row">
                            <text class="shop-name">{{ currentShop?.name || '西安万象城店' }}</text>
                            <uni-icons type="right" size="16" color="#999" @click="goShopSelect"
                                v-if="!user.info?.dealerId" />
                        </view>
                    </view>
                    <text class="distance-text">距您235m</text>
                </view>
                <view class="shop-address-row">
                    <uni-icons type="location-filled" size="16" color="#555" class="address-icon" />
                    <text class="shop-address">{{ currentShop?.address || '西安市雁塔区电视塔南路100m' }}</text>
                    <view class="action-icons">
                        <uni-icons type="phone-filled" size="20" color="#555" />
                        <uni-icons type="navigate-filled" size="20" color="#555" />
                    </view>
                </view>
            </view>

            <!-- 商品卡片 -->
            <view class="goods-card">
                <image class="goods-img" :src="goods?.squarePic" mode="aspectFill" />
                <view class="goods-info">
                    <view class="goods-title">{{ goods?.name }}</view>
                    <view class="goods-price">¥ {{ goods?.price }}</view>
                    <view class="goods-quantity">x1</view>
                    <view class="goods-score">
                        <uni-icons fontFamily="CustomFont" size="16" color="#DD8560">{{ '\ue70c' }}</uni-icons>
                        <text class="score-value">{{ goods?.costPoints }}</text>
                    </view>
                </view>
            </view>

            <!-- 支付方式选择 -->
            <view class="payment-section">
                <view class="payment-item" @click="selectPay('points')">
                    <view class="payment-left">
                        <uni-icons type="wallet" size="20" color="#333" class="payment-icon" />
                        <text class="payment-label">积分支付</text>
                        <text class="payment-desc">(可用积分{{ user.info?.currentPoints }})</text>
                    </view>
                    <view class="payment-check" v-if="payType === 'points'">
                        <uni-icons type="checkbox-filled" size="20" color="#000" />
                    </view>
                </view>
            </view>

            <!-- 底部确认按钮 -->
            <view class="bottom-action">
                <button class="confirm-btn" @click="showConfirmDialog">确认兑换</button>
            </view>

            <!-- 确认兑换弹窗 -->
            <view class="confirm-dialog-overlay" v-if="showDialog" @click="hideConfirmDialog">
                <view class="confirm-dialog" @click.stop>
                    <view class="dialog-header">
                        <view class="warning-icon">
                            <uni-icons fontFamily="CustomFont" size="24" color="#DD8560">{{ '\ue710' }}</uni-icons>
                        </view>
                        <text class="dialog-title">兑换提醒</text>
                        <text class="dialog-subtitle">兑换积分不可逆，你仍想要兑换吗？</text>
                    </view>

                    <view class="dialog-content">
                        <view class="info-row">
                            <text class="info-label">自提门店</text>
                            <text class="info-value">{{ currentShop?.name || '西安电视塔店' }}</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">商品名称</text>
                            <text class="info-value">{{ goods?.name || '意林苋出水芙蓉霜' }}</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">可用积分</text>
                            <text class="info-value">{{ user.info?.currentPoints || 28000 }}</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">消耗积分</text>
                            <text class="info-value negative">-{{ goods?.costPoints || 5000 }}</text>
                        </view>
                    </view>

                    <view class="dialog-actions">
                        <button class="cancel-btn" @click="hideConfirmDialog">取消</button>
                        <button class="confirm-submit-btn" @click="confirmSubmitOrder">确认</button>
                    </view>
                </view>
            </view>
        </view>
    </cl-page>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import { router, useCool } from '/@/cool';
import { useUi } from '/@/uni_modules/cool-ui';

const payType = ref<string>('points');
const pickupType = ref<number>(0);
const showDialog = ref(false);

const user = useUserStore();
const { service } = useCool();
const userAccount = ref<Eps.UserAccount | null>(null);
const goods = ref<Eps.GoodsGoodsEntity | null>(null);
const currentShop = ref<Eps.DealerDealerEntity | null>(null);
const ui = useUi();
async function getMyStore() {
    if (user.info?.dealerId) {
        currentShop.value = await service.dealer.dealer.info({
            id: user.info?.dealerId
        })
    } else {
        const res = await service.dealer.dealer.list({})
        currentShop.value = res[0];
    }
}
function goShopSelect() {
    router.push({
        path: '/pages/goods/shopSelect',
    });
}

function selectPay(type: 'points' | 'wechat') {
    payType.value = type;
}

function showConfirmDialog() {
    showDialog.value = true;
}

function hideConfirmDialog() {
    showDialog.value = false;
}

async function confirmSubmitOrder() {
    await submitOrder();
    hideConfirmDialog();
}

onLoad(async (options: any) => {
    const { id } = options;
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    userAccount.value = await service.user.account.getAccountInfoByUserId({
        userId: user.info?.id,
        appId
    })
    goods.value = await service.goods.goods.info({
        id: id
    })
    await getMyStore();
    uni.$on('onShopSelected', (shop: Eps.DealerDealerEntity) => {
        currentShop.value = shop;
    })
})

async function submitOrder() {
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    try {
        ui.showLoading()
        const res = await service.order.order.submitOrder({
            appId,
            dealerId: currentShop.value?.id,
            pickupType: pickupType.value,
            payType: payType.value === 'points' ? 0 : 1,
            receiveAddress: currentShop.value?.address,
            receiveContact: currentShop.value?.contact,
            receivePhone: currentShop.value?.phone,
            goodsInfo: [{
                id: goods.value?.id,
                name: goods.value?.name,
                count: 1
            }],
        })
        if (res.status === 1) {
            router.push('/pages/goods/paySuccess?id=' + res.id);
        } else {
            // 进入微信支付的流程
        }
    } catch (error) {
        router.push('/pages/goods/payFail');
    } finally {
        ui.hideLoading()
    }
}
</script>

<style lang="scss" scoped>
.confirm-order-page {
    min-height: 100vh;
    padding-bottom: 10rpx;
}

.shop-info-card {
    background: rgba(196, 196, 196, 0.1);
    margin: 30rpx 30rpx;
    padding: 36rpx;
    box-sizing: border-box;
}

.shop-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16rpx;
}

.shop-left {
    display: flex;
    align-items: center;
    flex: 1;
}

.location-icon {
    margin-right: 12rpx;
}

.shop-name-row {
    display: flex;
    align-items: center;
    gap: 8rpx;
}

.shop-name {
    font-size: 32rpx;
    font-weight: bold;
    color: #333;
}

.distance-text {
    font-size: 24rpx;
    color: #DD8560;
    font-weight: 350;
}

.shop-address-row {
    display: flex;
    align-items: center;
    gap: 12rpx;
}

.address-icon {
    flex-shrink: 0;
}

.shop-address {
    font-size: 24rpx;
    color: #666;
    flex: 1;
    line-height: 1.4;
}

.action-icons {
    display: flex;

    justify-content: space-between;
    align-items: center;
    gap: 36rpx;
}

.goods-card {
    background: #fff;
    margin: 32rpx;
    display: flex;
    align-items: center;

}

.goods-img {
    width: 200rpx;
    height: 200rpx;
    margin-right: 24rpx;
    background: #f0f0f0;
}

.goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 12rpx;
}

.goods-title {
    font-size: 32rpx;
    font-weight: 500;
    color: #333;
    line-height: 1.4;
}

.goods-price {
    font-size: 24rpx;
    color: #999;
    text-decoration: line-through;
}

.goods-quantity {
    font-size: 24rpx;
    color: #666;
}

.goods-score {
    display: flex;
    align-items: center;
    gap: 8rpx;
    font-family: Alimama Agile VF;
    font-size: 28rpx;
    font-weight: bold;
    line-height: 48rpx;
    letter-spacing: normal;
    /* 提示色 */
    /* 样式描述：icon */
    color: #DD8560;
}

.score-value {
    font-size: 28rpx;
    font-weight: bold;
    color: #DD8560;
}

.payment-section {
    background: #fff;
    margin: 32rpx;

    border-bottom: 1rpx solid #eee;
    border-top: 1rpx solid #eee;
    margin-top: 72rpx;
}

.payment-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 32rpx 24rpx;
}

.payment-left {
    display: flex;
    align-items: center;
    flex: 1;
}

.payment-icon {
    margin-right: 16rpx;
}

.payment-label {
    font-size: 28rpx;
    color: #333;
    margin-right: 12rpx;
}

.payment-desc {
    font-size: 24rpx;
    color: #999;
}

.payment-check {
    display: flex;
    align-items: center;
}

.bottom-action {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background: #fff;
    padding: 32rpx 24rpx;
    padding-bottom: calc(32rpx + env(safe-area-inset-bottom));
    box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.08);
}

.confirm-btn {
    width: 100%;
    height: 96rpx;
    background: #000;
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

/* 确认弹窗样式 */
.confirm-dialog-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
}

.confirm-dialog {
    width: 600rpx;
    background: #fff;
    border-radius: 16rpx;
    overflow: hidden;
}

.dialog-header {
    padding: 48rpx 40rpx 32rpx 40rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
}

.warning-icon {
    width: 80rpx;
    height: 80rpx;
    background: #F8F8F8;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 24rpx;
}

.dialog-title {
    font-size: 36rpx;
    font-weight: bold;
    color: #333;
    margin-bottom: 16rpx;
}

.dialog-subtitle {
    font-size: 28rpx;
    color: #c4c4c4;
    line-height: 1.4;
}

.dialog-content {
    padding: 0 40rpx;
    border-top: 1rpx solid #F0F0F0;
    border-bottom: 1rpx solid #F0F0F0;
}

.info-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18rpx 0;
    border-bottom: 1rpx solid #F8F8F8;

    &:last-child {
        border-bottom: none;
    }
}

.info-label {
    font-size: 28rpx;
    color: #666;
}

.info-value {
    font-size: 28rpx;
    color: #333;
    font-weight: 500;

    &.negative {
        color: #FF4444;
    }
}

.dialog-actions {
    display: flex;
    padding: 32rpx 40rpx;
    gap: 24rpx;
}

.cancel-btn {
    flex: 1;
    height: 88rpx;
    background: #F8F8F8;
    color: #666;
    border: none;
    border-radius: 8rpx;
    font-size: 28rpx;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
}

.cancel-btn::after {
    border: none;
}

.confirm-submit-btn {
    flex: 1;
    height: 88rpx;
    background: #333;
    color: #fff;
    border: none;
    border-radius: 8rpx;
    font-size: 28rpx;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
}

.confirm-submit-btn::after {
    border: none;
}
</style>

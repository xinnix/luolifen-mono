<template>
    <view class="confirm-order-page">


        <!-- 店铺与地址信息 -->
        <view class="receiver-info">
            <view class="shop-section">
                <view class="shop-row">
                    <text class="shop-name">{{ user.info?.dealerName }}</text>
                    <uni-icons type="right" size="18" class="shop-arrow" />
                </view>
                <view class="shop-address-row">
                    <text class="shop-address">{{ currentStore?.address }}</text>
                </view>
            </view>
            <view class="switch-pill">
                <view class="switch-option" :class="{ active: pickupType === 'self' }" @click="pickupType = 'self'">
                    自提</view>
                <view class="switch-option" :class="{ active: pickupType === 'mail' }">
                    邮寄</view>
            </view>
        </view>



        <!-- 商品卡片 -->
        <view class="goods-card">
            <image class="goods-img" :src="goods?.squarePic" mode="aspectFill" />
            <view class="goods-info">
                <view class="goods-title">{{ goods?.name }}</view>
                <view class="goods-price">CNY {{ goods?.price }}</view>
                <view class="goods-qty">x1</view>
                <view class="goods-score">
                    <text class="score-value">{{ goods?.costPoints }}</text>
                </view>
            </view>
        </view>

        <!-- 支付方式选择 -->
        <view class="pay-section">
            <view class="pay-item" @click="selectPay('score')">
                <uni-icons type="wallet" size="22" class="pay-icon" />
                <text class="pay-label">积分支付</text>
                <text class="pay-desc">(可用积分{{ availableScore }})</text>
                <uni-icons type="checkbox-filled" size="22" color="#000" v-if="payType === 'score'" class="pay-check" />
            </view>
            <view class="pay-item" @click="selectPay('wechat')">
                <uni-icons type="weixin" size="22" class="pay-icon" />
                <text class="pay-label">微信支付</text>
                <cl-icon type="checkbox-filled" size="22" color="#000" v-if="payType === 'wechat'" class="pay-check" />
            </view>
        </view>

        <!-- 使用 confirmBar 组件 -->
        <view class="confirm-bar-container">
            <ConfirmBar :score="totalScore" :money="totalMoney" btnText="立即支付" @confirm="submitOrder" />
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import ConfirmBar from './components/confirmBar.vue';
import { useUserStore } from '/@/cool/store/user';
import { router, useCool } from '/@/cool';
import { Server } from 'http';

const payType = ref<'points' | 'wechat'>('points');
const availableScore = ref(11533167);
const totalScore = ref(365424);
const totalMoney = ref(24);
const user = useUserStore();
const { service } = useCool();
const userAccount = ref<Eps.UserAccount | null>(null);
const goods = ref<Eps.GoodsGoodsEntity | null>(null);
const pickupType = ref<'self' | 'mail'>('self');
const currentStore = ref<Eps.DealerDealerEntity | null>(null);
function togglePickup() {
    pickupType.value = pickupType.value === 'self' ? 'mail' : 'self';
}
async function getMyStore() {
    //先判断用户是否已经被绑定门店了。如果绑定了直接拿门店id和门店信息
    if (user.info?.dealerId) {
        currentStore.value = await service.dealer.dealer.info({
            id: user.info?.dealerId
        })
    } else {
        // 根据距离去查询附近的门店
        // 获取当前位置
        const res = await uni.getLocation({
            type: 'wgs84'
        })

    }

}
//计算距离
function calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number) {
    const R = 6371; // 地球半径，单位为公里
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c; // 距离，单位为公里
    return distance;
}

function selectPay(type: 'points' | 'wechat') {
    payType.value = type;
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
})
async function submitOrder() {
    const appId = uni.getAccountInfoSync().miniProgram.appId;
    // TODO: 提交订单逻辑
    try {
        const res = await service.order.order.submitOrder({
            appId,
            dealerId: currentStore.value?.id,
            pickupType: pickupType.value,
            payType: payType.value,
            receiveAddress: currentStore.value?.address,
            receiveContact: currentStore.value?.contact,
            goodsInfo: [{
                id: goods.value?.id,
                name: goods.value?.name,
                price: goods.value?.price,
                costPoints: goods.value?.costPoints,
                count: 1
            }],
        })
        if (res.status === 1) {
            router.push('/pages/goods/paySuccess');
        } else {
            //进入微信支付的流程
            // service.order.pay.wxMiniPay({
            //     orderId: res.id,
            //     appId
            // })
        }
    } catch (error) {
        router.push('/pages/goods/payFail');
    }
}
</script>

<style scoped>
.confirm-order-page {
    min-height: 100vh;
    background: #fff;
    display: flex;
    flex-direction: column;
    padding-bottom: 140rpx;
}

.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 56rpx;
    padding: 0 32rpx;
    margin-top: 32rpx;
}

.title {
    font-size: 36rpx;
    font-weight: bold;
}

.header-right {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.shop-section {
    background: #fff;
    margin: 32rpx 0 0 0;

    border-radius: 20rpx;
    box-shadow: 0 4rpx 24rpx rgba(0, 0, 0, 0.04);
    border-bottom: none;
}

.shop-row {
    display: flex;
    align-items: center;
    font-size: 32rpx;
    font-weight: bold;
    color: #222;
    margin-bottom: 8rpx;
}

.shop-name {
    flex: 1;
    font-weight: bold;
    color: #222;
    font-size: 32rpx;
}

.shop-arrow {
    color: #bbb;
    margin-left: 8rpx;
}

.shop-address-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 4rpx;
}

.shop-address {
    color: #888;
    font-size: 24rpx;
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.switch-pill {
    display: flex;
    align-items: center;
    background: #e5e5e5;
    border-radius: 32rpx;
    overflow: hidden;
    width: 180rpx;
    height: 48rpx;
    position: relative;
    margin-left: 24rpx;
}

.switch-option {
    flex: 1;
    text-align: center;
    font-size: 28rpx;
    font-weight: 500;
    color: #888;
    line-height: 48rpx;
    background: transparent;
    transition: all 0.2s;
    position: relative;
    z-index: 1;
    cursor: pointer;
}

.switch-option.active {
    background: #222;
    color: #fff;
    box-shadow: 0 2rpx 8rpx rgba(34, 34, 34, 0.04);
    z-index: 2;
}

.goods-card {
    display: flex;
    background: #fafafa;
    margin: 32rpx;
    justify-content: space-between;

    align-items: center;
}

.goods-img {
    width: 200rpx;
    height: 200rpx;
    margin-right: 24rpx;
    background: #eee;
}

.goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12rpx;
}

.goods-title {
    font-size: 30rpx;
    font-weight: 500;
}

.goods-price {
    color: #888;
    font-size: 24rpx;
}

.goods-qty {
    font-size: 24rpx;
    color: #888;
}

.goods-score {
    display: flex;
    align-items: center;
    font-size: 24rpx;
    color: #E6B76A;
}

.score-value {

    font-weight: bold;
}

.pay-section {
    margin: 32rpx 0 0 0;
    border-top: 1rpx solid #eee;
    border-bottom: 1rpx solid #eee;
    background: #fff;
}

.pay-item {
    display: flex;
    align-items: center;
    padding: 40rpx 32rpx;
    position: relative;
}

.pay-icon {
    margin-right: 24rpx;
}

.pay-label {
    font-size: 32rpx;
    font-weight: 500;
}

.pay-desc {
    font-size: 24rpx;
    color: #888;
    margin-left: 16rpx;
}

.pay-check {
    position: absolute;
    right: 32rpx;
}

.footer-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background: #000;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 40rpx;
    height: 120rpx;
    z-index: 10;
}

.total-info {
    font-size: 32rpx;
    font-weight: 500;
}

.score {
    font-weight: bold;
    font-size: 36rpx;
}

.pay-btn {
    background: none;
    border: none;
    color: #fff;
    font-size: 36rpx;
    font-weight: bold;
    padding: 0 40rpx;
    height: 80rpx;
    border-radius: 12rpx;
}

.confirm-bar-container {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 20rpx;
}

.receiver-info {
    display: flex;
    align-items: center;
    flex-direction: row;
    justify-content: space-between;
    padding: 0 32rpx;
    padding-bottom: 24rpx;
    border-bottom: 1rpx solid #eee;
}
</style>

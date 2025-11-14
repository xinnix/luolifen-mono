<template>
    <cl-page>
        <view class="confirm-order-page">
            <!-- 店铺与地址信息 -->
            <view class="shop-info-card">
                <view class="pickup-badge pickup-badge--floating">
                    <text class="pickup-text">自提门店</text>
                </view>
                <view class="shop-header">
                    <view class="shop-left">
                        <view class="shop-name-row">
                            <uni-icons type="home" size="18" color="#555" class="name-icon" />
                            <text class="shop-name">{{ currentShop?.name || '西安万象城店' }}</text>
                            <uni-icons type="right" size="16" color="#999" @click="goShopSelect"
                                v-if="!user.info?.dealerId" />
                        </view>
                    </view>
                </view>
                <view class="shop-address-row">
                    <uni-icons type="location-filled" size="16" color="#555" class="address-icon" />
                    <text class="shop-address">{{ currentShop?.address || '西安市雁塔区电视塔南路100m' }}</text>
                </view>
            </view>

            <!-- 商品列表 -->
            <view class="goods-list">
                <view class="goods-card" v-for="(item, index) in goodsList" :key="index">
                    <image class="goods-img" :src="item.pic || item.squarePic" mode="aspectFill" />
                    <view class="goods-info">
                        <view class="goods-title">{{ item.name }}</view>
                        <view class="goods-bottom">
                            <view class="goods-score">
                                <uni-icons fontFamily="CustomFont" size="16" color="#DD8560">{{ '\ue70c'
                                    }}</uni-icons>
                                <text class="score-value">{{ item.costPoints || item.points || 0 }}</text>
                            </view>
                            <view class="goods-quantity">x{{ item.count || 1 }}</view>
                        </view>
                        <view class="goods-price">参考价：¥{{ ((item.price || 0) / 100).toFixed(2) }}</view>
                    </view>
                </view>
            </view>

            <!-- 支付方式选择 -->
            <view class="payment-section">
                <view class="payment-item" @click="selectPay('points')">
                    <view class="payment-left">
                        <uni-icons type="wallet" size="20" color="#333" class="payment-icon" />
                        <text class="payment-label">积分支付</text>
                        <text class="payment-desc">(可用积分{{ userAccount?.currentPoints || 0 }})</text>
                    </view>
                    <view class="payment-check" v-if="payType === 'points'">
                        <uni-icons type="checkbox-filled" size="20" color="#000" />
                    </view>
                </view>
                <!-- 积分不足提示 -->
                <view class="points-warning" v-if="isPointsInsufficient">
                    <uni-icons type="info" size="16" color="#ff4444" />
                    <text class="warning-text">当前积分不足，还需{{ totalPoints - (userAccount?.currentPoints || 0) }}积分</text>
                </view>
            </view>

            <!-- 订单汇总 -->
            <view class="order-summary">
                <view class="summary-row">
                    <text class="summary-label">商品数量</text>
                    <text class="summary-value">{{ totalQuantity }}件</text>
                </view>
                <view class="summary-row total">
                    <text class="summary-label">合计积分</text>
                    <view class="summary-points">
                        <uni-icons fontFamily="CustomFont" size="24" color="#DD8560">{{ '\ue70c' }}</uni-icons>
                        <text class="summary-points-value">{{ totalPoints }}</text>
                    </view>
                </view>
                <view class="summary-row reference" v-if="totalCash > 0">
                    <text class="summary-label">参考价</text>
                    <text class="summary-cash-value">¥{{ (totalCash / 100).toFixed(2) }}</text>
                </view>
            </view>

            <!-- 底部确认按钮 -->
            <view class="bottom-action">
                <button class="confirm-btn" :class="{ disabled: !canSubmit }" @click="showConfirmDialog">
                    {{ isPointsInsufficient ? '积分不足' : '确认兑换' }}
                </button>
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
                            <text class="info-label">商品数量</text>
                            <text class="info-value">{{ totalQuantity }}件</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">可用积分</text>
                            <text class="info-value">{{ userAccount?.currentPoints || 0 }}</text>
                        </view>
                        <view class="info-row">
                            <text class="info-label">消耗积分</text>
                            <text class="info-value negative">-{{ totalPoints }}</text>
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
import { ref, computed } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import { router, useCool } from '/@/cool';
import { useUi } from '/@/uni_modules/cool-ui';

const payType = ref<string>('points');
const pickupType = ref<number>(0);
const showDialog = ref(false);
const goodsList = ref<any[]>([]);
const fromCart = ref(false);

const user = useUserStore();
const { service } = useCool();
const userAccount = ref<Eps.UserAccountEntity | null>(null);
const goods = ref<Eps.GoodsGoodsEntity | null>(null);
const currentShop = ref<Eps.DealerDealerEntity | null>(null);
const ui = useUi();

// 计算总数量
const totalQuantity = computed(() => {
    return goodsList.value.reduce((sum, item) => sum + (item.count || 1), 0);
});

// 计算总积分
const totalPoints = computed(() => {
    return goodsList.value.reduce((sum, item) => {
        const points = item.costPoints || item.points || 0;
        const count = item.count || 1;
        return sum + points * count;
    }, 0);
});

// 计算总现金（参考价）
const totalCash = computed(() => {
    return goodsList.value.reduce((sum, item) => sum + (item.price || 0) * (item.count || 1), 0);
});

// 判断积分是否不足
const isPointsInsufficient = computed(() => {
    const available = userAccount.value?.currentPoints || 0;
    return available < totalPoints.value;
});

// 判断是否可以提交订单
const canSubmit = computed(() => {
    return !isPointsInsufficient.value && goodsList.value.length > 0;
});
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
    if (isPointsInsufficient.value) {
        uni.showToast({
            title: '积分不足，无法兑换',
            icon: 'none',
            duration: 2000
        });
        return;
    }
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
    const { id, from, goodsInfo } = options;
    const appId = uni.getAccountInfoSync().miniProgram.appId;

    userAccount.value = await service.user.account.getAccountInfoByUserId({
        userId: user.info?.id,
    });

    // 判断是从购物车来还是单个商品
    if (from === 'cart' && goodsInfo) {
        fromCart.value = true;
        goodsList.value = JSON.parse(decodeURIComponent(goodsInfo));
    } else if (id) {
        // 单个商品购买
        goods.value = await service.goods.goods.info({ id });
        goodsList.value = [{
            id: goods.value.id,
            name: goods.value.name,
            count: 1,
            price: goods.value.price,
            points: goods.value.costPoints,
            costPoints: goods.value.costPoints,
            pic: goods.value.squarePic,
            squarePic: goods.value.squarePic
        }];
    }

    await getMyStore();
    uni.$on('onShopSelected', (shop: Eps.DealerDealerEntity) => {
        currentShop.value = shop;
    });
})

async function submitOrder() {
    try {
        ui.showLoading();
        const res = await service.order.order.submitOrder({
            dealerId: currentShop.value?.id,
            pickupType: pickupType.value,
            payType: payType.value === 'points' ? 0 : 1,
            goodsInfo: goodsList.value.map(item => ({
                id: item.id,
                name: item.name,
                count: item.count || 1
            })),
        });
        if (res.status === 1) {
            router.push('/pages/goods/paySuccess?id=' + res.id);
        } else {
            // 进入微信支付的流程
        }
    } catch (error) {
        router.push('/pages/goods/payFail');
    } finally {
        ui.hideLoading();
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
    border-radius: 16rpx;
    position: relative;
}

.shop-header {
    display: flex;
    align-items: center;
    margin-bottom: 12rpx;
}

.shop-left {
    display: flex;
    align-items: center;
    flex: 1;
    gap: 10rpx;
}

.name-icon {
    margin-right: 0;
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

.pickup-badge {
    background: #DD8560;
    padding: 6rpx 16rpx;
    border-radius: 0rpx 16rpx 0rpx 16rpx;
}

.pickup-badge--floating {
    position: absolute;
    right: 0rpx;
    top: 0rpx;
    z-index: 1;
}

.pickup-text {
    font-size: 24rpx;
    color: #fff;
    font-weight: 600;
}

.shop-address-row {
    display: flex;
    align-items: center;
    gap: 8rpx;
    margin-top: 6rpx;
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

/* 移除了操作图标区域 */

.goods-list {
    margin: 32rpx;
}

.goods-card {
    background: #fff;
    display: flex;
    align-items: center;
    padding: 24rpx;
    margin-bottom: 20rpx;
    border-radius: 8rpx;

    &:last-child {
        margin-bottom: 0;
    }
}

.goods-img {
    width: 120rpx;
    height: 120rpx;
    margin-right: 20rpx;
    background: #f0f0f0;
    border-radius: 8rpx;
    flex-shrink: 0;
}

.goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8rpx;
}

.goods-title {
    font-size: 28rpx;
    font-weight: 500;
    color: #333;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
}

.goods-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.goods-score {
    display: flex;
    align-items: center;
    gap: 6rpx;
    font-family: Alimama Agile VF;
    font-weight: bold;
    color: #DD8560;
}

.score-value {
    font-size: 28rpx;
    font-weight: bold;
    color: #DD8560;
    line-height: 1;
}

.goods-quantity {
    font-size: 24rpx;
    color: #666;
}

.goods-price {
    font-size: 22rpx;
    color: #999;
}

.payment-section {
    background: #fff;
    margin: 32rpx;
    border-radius: 8rpx;
    border: 1rpx solid #eee;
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

.points-warning {
    display: flex;
    align-items: center;
    gap: 8rpx;
    padding: 20rpx 24rpx;
    background: #fff5f5;
    border-top: 1rpx solid #ffe5e5;
}

.warning-text {
    font-size: 24rpx;
    color: #ff4444;
    flex: 1;
}

.order-summary {
    background: #fff;
    margin: 32rpx;
    padding: 24rpx;
    border-radius: 8rpx;
}

.summary-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16rpx 0;

    &.total {
        border-top: 1rpx solid #f0f0f0;
        margin-top: 8rpx;
        padding-top: 20rpx;
    }

    &.reference {
        padding-top: 8rpx;
    }
}

.summary-label {
    font-size: 28rpx;
    color: #666;
}

.summary-value {
    font-size: 28rpx;
    color: #333;
    font-weight: 500;
}

.summary-points {
    display: flex;
    align-items: center;
    gap: 6rpx;
}

.summary-points-value {
    font-size: 36rpx;
    font-weight: bold;
    color: #DD8560;
    line-height: 1;
}

.summary-cash-value {
    font-size: 24rpx;
    color: #999;
    text-decoration: line-through;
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

    &.disabled {
        background: #e5e5e5;
        color: #999;
    }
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
    width: 650rpx;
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
    width: 120rpx;
}

.info-value {
    font-size: 28rpx;
    color: #333;
    font-weight: 500;
    text-align: right;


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

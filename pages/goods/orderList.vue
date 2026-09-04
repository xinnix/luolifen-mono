<template>
    <cl-page>
        <view class="order-list-page">
            <!-- 顶部导航 -->


            <!-- 订单状态筛选 -->
            <view class="order-tabs">
                <view class="order-tab" :class="{ active: currentTab === tab.value }" v-for="tab in tabs"
                    :key="tab.value" @click="switchTab(tab.value)">
                    {{ tab.label }}
                </view>
            </view>

            <!-- 订单列表 -->
            <view class="order-list" v-if="list.length > 0">
                <view class="order-card" v-for="order in list" :key="order.id">
                    <!-- 订单头部 -->
                    <view class="order-card-header">
                        <view class="order-header-top">
                            <view class="order-header-left">
                                <text class="order-shop-name">{{ getOrderTypeName(order.pickupType) }}</text>
                            </view>
                            <view class="order-status-label" :class="'status-' + order.status">
                                {{ statusText(order.status) }}
                            </view>
                        </view>
                        <text class="order-time">{{ formatTime(order.createTime) }}</text>
                    </view>

                    <!-- 商品信息 -->
                    <view class="order-goods-section">
                        <view class="order-goods-row" v-for="goods in JSON.parse(order.goodsInfo || '[]')"
                            :key="goods.id">
                            <image class="order-goods-img" :src="goods.image || defaultImg" mode="aspectFill" />
                            <view class="order-goods-info">
                                <view class="order-goods-title">{{ goods.name }}</view>
                                <view class="order-goods-meta">
                                    <view class="order-goods-points">
                                        <uni-icons fontFamily="CustomFont" size="14" :color="THEME.primary">{{ '\ue70c'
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
                            <text class="order-total-label">实付积分：</text>
                            <view class="order-total-points">
                                <uni-icons fontFamily="CustomFont" size="20" :color="THEME.primary">{{ '\ue70c'
                                    }}</uni-icons>
                                <text class="order-total-value">{{ order.points || 0 }}</text>
                            </view>
                        </view>
                        <view class="order-actions">
                            <button class="order-detail-btn" @click="goDetail(order.id)">查看详情</button>
                            <button v-if="order.status === 2" class="confirm-receipt-btn"
                                @click="confirmReceipt(order.id)">确认收货</button>
                        </view>
                    </view>
                </view>
            </view>
            <!-- 空状态：统一 cl-empty 组件 -->
            <cl-empty v-else text="暂无订单" />
        </view>
    </cl-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import { useUserStore } from '/@/cool/store/user';
import { useBrandStore } from '/@/cool/store/brand';
import { service } from '/@/cool/service';
import { usePager } from '/@/cool';
import { useUi } from '/@/uni_modules/cool-ui';
import { THEME } from '/@/styles/theme';
const user = useUserStore();
const brand = useBrandStore();
const ui = useUi();
const { onRefresh, list } = usePager();
const currentTab = ref('all');

// 订单状态tab
const tabs = ref([
    { label: '全部', value: 'all' },
    { label: '已支付', value: '1' },
    { label: '已发货', value: '2' },
    { label: '已完成', value: '3' }
]);

function refresh(params?: any) {
    const { data, next } = onRefresh(params);
    // 优先使用全局品牌的当前品牌，未设置时回退到用户默认品牌
    const effectiveBrandId = brand.currentBrandId || user.info?.brandId;
    const queryParams: any = {
        brandId: effectiveBrandId,
        userId: user.info?.id,
        ...data
    };

    // 如果不是全部状态，添加状态筛选
    if (currentTab.value !== 'all') {
        queryParams.status = parseInt(currentTab.value);
    } else {
        // 全部状态时，排除待支付（status=0）的订单
        queryParams.statusNe = 0;
    }

    next(service.order.order.page(queryParams));
}

// 切换标签页
function switchTab(tabValue: string) {
    currentTab.value = tabValue;
    refresh({
        brandId: brand.currentBrandId,
    });
}
// 示例数据
const orders = ref<Eps.OrderOrderEntity[]>([]);

function goDetail(id: number) {
    uni.navigateTo({
        url: `/pages/goods/orderDetail?id=${id}`
    });
}

// 确认收货（统一使用 useUi().showConfirm 确认弹窗）
function confirmReceipt(id: number) {
    ui.showConfirm({
        title: '确认收货',
        message: '确认已收到商品？',
        callback: async (action) => {
            if (action === 'confirm') {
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
                        brandId: brand.currentBrandId,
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
        brandId: brand.currentBrandId,
    });
});

// 页面显示时刷新数据（从其他页面返回时）
onShow(() => {
    refresh({
        brandId: brand.currentBrandId,
    });
});

// 监听订单状态变化事件
onMounted(() => {
    uni.$on('orderStatusChanged', (data: any) => {
        console.log('收到订单状态变化事件:', data);
        // 刷新订单列表
        refresh({
            brandId: brand.currentBrandId,
        });
    });
});

// 页面卸载时移除事件监听
onUnmounted(() => {
    uni.$off('orderStatusChanged');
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

// 获取订单类型名称
function getOrderTypeName(pickupType: string) {
    return pickupType === 'pickup' ? '自提订单' : '快递订单';
}

const defaultImg = '/static/default-goods.png';
</script>

<style lang="scss" scoped>
.order-list-page {
    background: $app-bg-page;
    min-height: 100vh;
    padding-bottom: 32rpx;
}

/* Tab样式 */
.order-tabs {
    display: flex;
    align-items: center;
    background: $app-bg-card;
    padding: 20rpx 32rpx;
    margin-bottom: 16rpx;
    box-shadow: $app-shadow-sm;
    overflow-x: auto;
    white-space: nowrap;
}

.order-tab {
    font-size: $app-font-body;
    color: $app-text-2;
    font-weight: 500;
    padding: 16rpx 28rpx;
    margin-right: 12rpx;
    border-radius: $app-radius-pill;
    transition: all 0.3s ease;
    background: $app-bg-card;
    border: 2rpx solid $app-border-color;
    flex-shrink: 0;
    min-width: 100rpx;
    text-align: center;
}

.order-tab:last-child {
    margin-right: 0;
}

.order-tab.active {
    color: $app-text-inverse;
    font-weight: 600;
    background: $app-color-primary;
    border-color: $app-color-primary;
    box-shadow: $app-shadow-primary;
}

/* 订单列表样式 */
.order-list {
    padding: 0 32rpx 32rpx 32rpx;
}

.order-card {
    margin-bottom: 24rpx;
    background: $app-bg-card;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-sm;
    overflow: hidden;
    border: 1rpx solid $app-border-color;
}

/* 订单头部 */
.order-card-header {
    display: flex;
    flex-direction: column;
    padding: 24rpx 24rpx 16rpx 24rpx;
    border-bottom: 1rpx solid $app-border-color;
    background: $app-bg-page;
    gap: 12rpx;
}

.order-header-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.order-header-left {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-shop-name {
    font-size: $app-font-body;
    font-weight: 500;
    color: $app-text-1;
}

.order-time {
    font-size: $app-font-caption;
    color: $app-text-3;
}

/* 商品信息区域 */
.order-goods-section {
    padding: 20rpx 24rpx;
}

.order-goods-row {
    display: flex;
    align-items: flex-start;
    padding: 16rpx 0;
    border-bottom: 1rpx solid $app-border-color;
}

.order-goods-row:last-child {
    border-bottom: none;
    padding-bottom: 0;
}

.order-goods-img {
    width: 120rpx;
    height: 120rpx;
    border-radius: $app-radius-sm;
    background: $app-bg-fill;
    margin-right: 20rpx;
    flex-shrink: 0;
    border: 1rpx solid $app-border-color;
}

.order-goods-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 10rpx;
}

.order-goods-title {
    font-size: $app-font-body;
    color: $app-text-1;
    line-height: 1.4;
    font-weight: 500;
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
    margin-top: 12rpx;
}

.order-goods-points {
    display: flex;
    align-items: center;
    gap: 6rpx;
    color: $app-color-points;
    font-size: $app-font-caption;
    font-family: $app-font-number;
    font-weight: 600;
}

.order-goods-qty {
    font-size: $app-font-caption;
    color: $app-text-3;
    background: $app-bg-fill;
    padding: 6rpx 12rpx;
    border-radius: $app-radius-sm;
}

/* 订单底部 */
.order-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20rpx 24rpx 24rpx 24rpx;
    border-top: 1rpx solid $app-border-color;
    background: $app-bg-page;
}

.order-total {
    display: flex;
    align-items: center;
    gap: 8rpx;
}

.order-total-label {
    font-size: $app-font-caption;
    color: $app-text-2;
}

.order-total-points {
    display: flex;
    align-items: center;
    gap: 6rpx;
}

.order-total-value {
    font-size: $app-font-title;
    color: $app-color-points;
    font-family: $app-font-number;
    font-weight: bold;
    line-height: 1;
}

.order-actions {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.order-detail-btn {
    background: $app-bg-fill;
    color: $app-text-1;
    font-size: $app-font-caption;
    border-radius: $app-radius-pill;
    padding: 0 24rpx;
    height: 56rpx;
    line-height: 56rpx;
    font-weight: 500;
    transition: all 0.3s ease;
    border: 1rpx solid $app-border-color;
}

.order-detail-btn:active {
    background: $app-border-color;
    transform: scale(0.98);
}

.confirm-receipt-btn {
    background: $app-gradient-primary;
    color: $app-text-inverse;
    font-size: $app-font-caption;
    border-radius: $app-radius-pill;
    padding: 0 24rpx;
    height: 56rpx;
    line-height: 56rpx;
    font-weight: 600;
    transition: all 0.3s ease;
    box-shadow: $app-shadow-primary;
}

.confirm-receipt-btn:active {
    background: $app-color-primary-dark;
    transform: scale(0.98);
}

/* 状态标签 */
.order-status-label {
    padding: 8rpx 20rpx;
    font-size: $app-font-body;
    font-weight: 600;
    border-radius: 20rpx;
    border: 1rpx solid;
}

/* 状态颜色（语义 token） */
/* 待支付 */
.status-0 {
    background: $app-color-warning-bg;
    color: $app-color-warning;
    border-color: rgba($app-color-warning, 0.3);
}

/* 已支付 / 已发货 */
.status-1 {
    background: $app-color-primary-bg;
    color: $app-color-primary;
    border-color: $app-color-primary-border;
}

.status-2 {
    background: $app-color-primary-bg;
    color: $app-color-primary;
    border-color: $app-color-primary-border;
}

/* 已完成 */
.status-3 {
    background: $app-bg-fill;
    color: $app-text-3;
    border-color: $app-border-color;
}

/* 已取消 */
.status-4 {
    background: transparent;
    color: $app-text-4;
    border-color: $app-border-color;
}
</style>

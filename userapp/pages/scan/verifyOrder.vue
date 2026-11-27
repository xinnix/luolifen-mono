<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <cl-page>
        <view class="verify-order-page">


            <!-- 确认用户验券信息 -->
            <view class="verify-info-header">
                <view class="check-icon">
                    <uni-icons type="checkbox-filled" size="30" color="#fff" class="success-icon" />
                </view>
                <view class="verify-info-header-content">
                    <text class="verify-title">确认用户验券信息</text>
                    <text class="verify-subtitle">核对产品名称及数量</text>
                </view>
            </view>

            <!-- 订单列表 -->
            <view class="order-list">
                <view v-for="order in orderList" :key="order.id" class="order-item"
                    :class="{ 'selected': selectedOrders.includes(order.id) }" @click="toggleOrderSelection(order.id)">
                    <view class="order-header">
                        <view class="product-info">
                            <text class="product-name">{{ order.name }}</text>
                        </view>
                        <view class="selection-indicator">
                            <view class="radio-btn" :class="{ 'checked': selectedOrders.includes(order.id) }">
                                <view v-if="selectedOrders.includes(order.id)" class="radio-dot"></view>
                            </view>
                        </view>
                    </view>

                    <view class="order-details">
                        <view class="detail-row">
                            <text class="detail-label">订单编号</text>
                            <text class="detail-value">{{ order.orderNum }}</text>
                        </view>
                        <view class="detail-row">
                            <text class="detail-label">购买时间</text>
                            <text class="detail-value">{{ formatTime(order.createTime) }}</text>
                        </view>
                        <view class="detail-row">
                            <text class="detail-label">订单状态</text>
                            <text class="detail-value status" :class="getStatusClass(order.status)">
                                {{ getStatusText(order.status) }}
                            </text>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 选择操作区域 -->
            <view class="selection-actions">
                <view class="select-all" @click="toggleSelectAll">
                    <view class="radio-btn" :class="{ 'checked': isAllSelected }">
                        <view v-if="isAllSelected" class="radio-dot"></view>
                    </view>
                    <text class="select-all-text">全选</text>
                </view>
                <text class="selected-count">已选择 {{ selectedOrders.length }} 个订单</text>
            </view>

            <!-- 底部确认按钮 -->
            <view class="bottom-actions">
                <button class="verify-btn" :class="{ 'disabled': selectedOrders.length === 0 }" @click="confirmVerify"
                    :disabled="selectedOrders.length === 0">
                    确认验券
                </button>
            </view>
        </view>
    </cl-page>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref, computed, onMounted } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { service, router } from '/@/cool';
import { useUi } from '/@/uni_modules/cool-ui';

const themeStore = useThemeStore();

const ui = useUi();


// 核销码
const verifyOrderId = ref<number | null>(null);

// 订单列表
const orderList = ref<Eps.OrderOrderEntity[]>([]);

// 选中的订单IDs
const selectedOrders = ref<number[]>([]);

// 是否全选
const isAllSelected = computed(() => {
    return orderList.value.length > 0 && selectedOrders.value.length === orderList.value.length;
});

// 返回上一页
function goBack() {
    uni.navigateBack();
}

// 切换订单选择状态
function toggleOrderSelection(orderId: number) {
    const index = selectedOrders.value.indexOf(orderId);
    if (index > -1) {
        selectedOrders.value.splice(index, 1);
    } else {
        selectedOrders.value.push(orderId);
    }
}

// 切换全选状态
function toggleSelectAll() {
    if (isAllSelected.value) {
        selectedOrders.value = [];
    } else {
        selectedOrders.value = orderList.value.map(order => order.id);
    }
}

// 格式化时间
function formatTime(time: string) {
    if (!time) return '';
    const date = new Date(time);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// 获取订单状态文本
function getStatusText(status: number) {
    const statusMap: Record<number, string> = {
        1: '待核销',
        2: '已核销',
        3: '已取消'
    };
    return statusMap[status] || '未知';
}

// 获取状态样式类
function getStatusClass(status: number) {
    if (status === 1) return 'pending';
    if (status === 2) return 'verified';
    if (status === 3) return 'cancelled';
    return '';
}

// 确认核销
async function confirmVerify() {
    if (selectedOrders.value.length === 0) {
        ui.showToast('请选择要核销的订单');
        return;
    }

    try {
        await service.order.order.verifyOrder({ ids: selectedOrders.value });
        // 模拟核销成功（需要根据实际API调整）
        ui.showToast('核销成功');

        // 跳转到核销成功页面或返回
        await loadOrderData();
    } catch (error: any) {
        ui.showToast(error.message || '核销失败');
    }
}

// 加载订单数据
async function loadOrderData() {
    try {
        //先拿到当前的 order 信息。
        const order = await service.order.order.info({ id: verifyOrderId.value });
        console.log('order', order);
        // 在通过当前order的用户，状态，品牌，拿到当前用户未核销的所有订单
        orderList.value = await service.order.order.list({
            userId: order.userId,
            status: 1,
            brandId: order.brandId
        });
        console.log('orderList', orderList);
        // 模拟订单数据（需要根据实际API调整）


        // 默认选中所有待核销的订单
        selectedOrders.value = orderList.value
            .filter(order => order.status === 1)
            .map(order => order.id);
    } catch (error: any) {
        ui.showToast(error.message || '获取订单信息失败');
    }
}

onLoad(async (options: any) => {
    // 获取核销码参数
    if (options.code) {
        verifyOrderId.value = options.orderId;
    }

    // 如果是扫码进入，解析二维码内容
    if (options.q) {
        const q = decodeURIComponent(options.q);
        verifyOrderId.value = Number(q.split('/').pop()) || null;
    }

    // 加载订单数据
    await loadOrderData();
});
</script>

<style lang="scss" scoped>
.verify-order-page {
    min-height: 100vh;
    background: $app-bg-page;
}

.verify-info-header-content {

    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: flex-start;

}

// 渐变信息横幅（原生导航已有页面标题，此条为验券操作说明，保留功能内容、统一样式）
.verify-info-header {
    background: $app-gradient-primary;
    padding: 24rpx 32rpx;
    display: flex;
    align-items: center;
    gap: 16rpx;
}



.verify-title {
    font-size: $app-font-body-lg;
    color: $app-text-inverse;
    font-weight: 500;
}

.verify-subtitle {
    font-size: $app-font-caption;
    // 深色渐变底上的弱化文字用反白降透明度，避免灰字压渐变
    color: rgba($app-text-inverse, 0.8);

}

.order-list {
    padding: 20rpx 32rpx;
}

.order-item {
    background: $app-bg-card;
    border-radius: $app-radius-md;
    margin-bottom: 20rpx;
    padding: 32rpx 24rpx;
    border: 2rpx solid transparent;
    box-shadow: $app-shadow-sm;
    transition: all 0.3s ease;

    &.selected {
        border-color: $app-color-primary;
        background: $app-color-primary-bg;
    }
}

.order-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 24rpx;
}

.product-info {
    flex: 1;
}

.product-name {
    font-size: $app-font-title;
    font-weight: 500;
    color: $app-text-1;
    display: block;
    margin-bottom: 8rpx;
}

.order-quantity {
    font-size: $app-font-caption;
    color: $app-text-3;
}

.selection-indicator {
    margin-left: 16rpx;
}

.radio-btn {
    width: 40rpx;
    height: 40rpx;
    border: 2rpx solid $app-border-color;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: $app-bg-card;

    &.checked {
        border-color: $app-color-primary;
        background: $app-color-primary;
    }
}

.radio-dot {
    width: 12rpx;
    height: 12rpx;
    background: $app-text-inverse;
    border-radius: 50%;
}

.order-details {
    display: flex;
    flex-direction: column;
    gap: 16rpx;
    padding-top: 24rpx;
    border-top: 1rpx solid $app-border-color;
}

.detail-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.detail-label {
    font-size: $app-font-body;
    color: $app-text-2;
}

.detail-value {
    font-size: $app-font-body-lg;
    color: $app-text-1;

    &.status {
        &.pending {
            color: $app-color-primary;
        }

        &.verified {
            color: $app-color-success;
        }

        &.cancelled {
            color: $app-text-3;
        }
    }
}

.selection-actions {
    background: $app-bg-card;
    padding: 24rpx 32rpx;
    margin: 0 32rpx 120rpx 32rpx;
    border-radius: $app-radius-md;
    box-shadow: $app-shadow-sm;
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.select-all {
    display: flex;
    align-items: center;
    gap: 16rpx;
}

.select-all-text {
    font-size: $app-font-body-lg;
    color: $app-text-1;
}

.selected-count {
    font-size: $app-font-caption;
    color: $app-text-3;
}

.bottom-actions {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: $app-bg-card;
    padding: 24rpx 32rpx;
    padding-bottom: calc(24rpx + env(safe-area-inset-bottom));
    box-shadow: $app-shadow-md;
}

.verify-btn {
    width: 100%;
    height: $app-btn-height;
    background: $app-gradient-primary;
    color: $app-text-inverse;
    border: none;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: bold;
    box-shadow: $app-shadow-primary;
    display: flex;
    align-items: center;
    justify-content: center;

    &.disabled {
        background: $app-border-color;
        color: $app-text-3;
        box-shadow: none;
    }
}

.verify-btn::after {
    border: none;
}
</style>

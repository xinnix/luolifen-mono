<template>
    <view class="shop-select-page">
        <!-- 顶部搜索区域 -->
        <view class="search-section">
            <view class="city-selector">
                <text class="city-text">西安市</text>
                <uni-icons type="down" size="16" color="#333" />
            </view>
            <view class="search-box">
                <uni-icons type="search" size="18" color="#999" />
                <input class="search-input" placeholder="搜索门店" placeholder-class="search-placeholder" />
            </view>
        </view>

        <!-- 门店列表 -->
        <view class="shop-list">
            <view class="shop-item" :class="{ 'selected': selectedShopId === shop.id }" v-for="shop in shopList"
                :key="shop.id" @click="selectShop(shop)">
                <view class="shop-header">
                    <text class="shop-name">{{ shop.name }}</text>
                    <text class="shop-distance">距离 {{ shop.distance }}</text>
                </view>

                <view class="shop-address">
                    <uni-icons type="location" size="16" color="#666" />
                    <text class="address-text">{{ shop.address }}</text>
                </view>

                <view class="shop-phone">
                    <uni-icons type="phone" size="16" color="#666" />
                    <text class="phone-text">{{ shop.phone }}</text>
                </view>
            </view>
        </view>

        <!-- 底部确认按钮 -->
        <view class="bottom-action">
            <button class="confirm-btn" :disabled="!selectedShopId" @click="confirmSelection">
                选择门店
            </button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { service } from '/@/cool';

// 选中的门店ID
const selectedShopId = ref<string>('');

// 门店列表数据
const shopList = ref([
    {
        id: '1',
        name: '西安万象城店',
        distance: '500m',
        address: '西安市雁塔区电视塔南路800米',
        phone: '021-12345678'
    },
    {
        id: '2',
        name: '西安万象城店',
        distance: '500m',
        address: '西安市雁塔区电视塔南路800米',
        phone: '021-12345678'
    }
]);

// 选择门店
function selectShop(shop: any) {
    selectedShopId.value = shop.id;
}

// 确认选择
function confirmSelection() {
    if (!selectedShopId.value) {
        uni.showToast({
            title: '请选择门店',
            icon: 'none'
        });
        return;
    }

    const selectedShop = shopList.value.find(shop => shop.id === selectedShopId.value);

    // 返回选中的门店信息
    const pages = getCurrentPages();
    const prevPage = pages[pages.length - 2];

    if (prevPage && selectedShop) {
        // 将选中的门店信息传递给上一页
        prevPage.$vm.onShopSelected && prevPage.$vm.onShopSelected(selectedShop);
    }

    uni.navigateBack();
}

// 页面加载时获取门店列表
onLoad(async (options) => {
    try {
        // TODO: 调用实际的门店列表API
        // const shops = await service.dealer.dealer.list();
        // shopList.value = shops;

        // 默认选中第一个门店
        if (shopList.value.length > 0) {
            selectedShopId.value = shopList.value[0].id;
        }
    } catch (error) {
        console.error('获取门店列表失败:', error);
    }
});
</script>

<style lang="scss" scoped>
.shop-select-page {
    min-height: 100vh;
    background: #F5F5F5;
    padding-bottom: 120rpx;
}

.search-section {
    background: #fff;
    padding: 24rpx 32rpx;
    display: flex;
    align-items: center;
    gap: 24rpx;
    margin-bottom: 20rpx;
}

.city-selector {
    display: flex;
    align-items: center;
    gap: 8rpx;

    .city-text {
        font-size: 28rpx;
        color: #333;
        font-weight: 500;
    }
}

.search-box {
    flex: 1;
    display: flex;
    align-items: center;
    background: #F8F8F8;
    border-radius: 24rpx;
    padding: 16rpx 20rpx;
    gap: 12rpx;

    .search-input {
        flex: 1;
        font-size: 28rpx;
        color: #333;
    }

    .search-placeholder {
        color: #999;
    }
}

.shop-list {
    padding: 0 32rpx;
}

.shop-item {
    background: #fff;
    border-radius: 12rpx;
    padding: 32rpx 24rpx;
    margin-bottom: 20rpx;
    border: 2rpx solid transparent;
    position: relative;

    &.selected {
        border-color: #DD8560;

        &::after {
            content: '';
            position: absolute;
            top: -2rpx;
            right: -2rpx;
            width: 0;
            height: 0;
            border-left: 40rpx solid transparent;
            border-top: 40rpx solid #DD8560;
            border-radius: 0 12rpx 0 0;
        }

        &::before {
            content: '✓';
            position: absolute;
            top: 8rpx;
            right: 8rpx;
            color: #fff;
            font-size: 24rpx;
            font-weight: bold;
            z-index: 1;
        }
    }
}

.shop-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16rpx;
}

.shop-name {
    font-size: 32rpx;
    font-weight: bold;
    color: #333;
}

.shop-distance {
    font-size: 24rpx;
    color: #DD8560;
    font-weight: 500;
}

.shop-address {
    display: flex;
    align-items: center;
    gap: 8rpx;
    margin-bottom: 12rpx;
}

.address-text {
    font-size: 26rpx;
    color: #666;
    line-height: 1.4;
}

.shop-phone {
    display: flex;
    align-items: center;
    gap: 8rpx;
}

.phone-text {
    font-size: 26rpx;
    color: #666;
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

    &:disabled {
        background: #ccc;
        color: #999;
    }
}

.confirm-btn::after {
    border: none;
}
</style>

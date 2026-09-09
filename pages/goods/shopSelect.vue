<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <view class="shop-select-page">
        <!-- 顶部搜索区域 -->
        <view class="search-section">
            <view class="search-box">
                <uni-icons type="search" size="18" :color="THEME.text3" />
                <input class="search-input" v-model="searchKeyword" placeholder="搜索门店"
                    placeholder-class="search-placeholder" @input="onSearch" />
            </view>
        </view>

        <!-- 门店列表 - 滚动容器 -->
        <scroll-view class="shop-scroll-view" scroll-y @scrolltolower="loadMore" :lower-threshold="100">
            <!-- 按省份城市分组显示 -->
            <view v-for="(cityGroup, province) in groupedShops" :key="province" class="province-group">
                <view class="province-header">
                    <text class="province-name">{{ province }}</text>
                </view>

                <view v-for="(shops, city) in cityGroup" :key="city" class="city-group">
                    <view class="city-header">
                        <uni-icons type="location" size="16" :color="THEME.text2" />
                        <text class="city-name">{{ city }}</text>
                        <text class="city-count">({{ shops.length }}家)</text>
                    </view>

                    <view class="shop-list">
                        <view class="shop-item" :class="{ 'selected': selectedShopId === shop.id }"
                            v-for="shop in shops" :key="shop.id" @click="selectShop(shop)">
                            <view class="shop-header">
                                <text class="shop-name">{{ shop.name }}</text>
                                <text class="shop-distance" v-if="shop.distance">{{ shop.distance }}</text>
                            </view>

                            <view class="shop-address">
                                <uni-icons type="location" size="16" :color="THEME.text3" />
                                <text class="address-text">{{ shop.address }}</text>
                            </view>

                            <view class="shop-phone" v-if="shop.phone">
                                <uni-icons type="phone" size="16" :color="THEME.text3" />
                                <text class="phone-text">{{ shop.phone }}</text>
                            </view>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 加载状态 -->
            <view class="loading-status">
                <text v-if="loading" class="loading-text">加载中...</text>
                <text v-else-if="noMore" class="no-more-text">没有更多了</text>
            </view>
        </scroll-view>

        <!-- 底部确认按钮 -->
        <view class="bottom-action">
            <button class="confirm-btn" :disabled="!selectedShopId" @click="confirmSelection">
                选择门店
            </button>
        </view>
    </view>
</template>

<script setup lang="ts">
import { useThemeStore } from "/@/cool/store/theme";
import { ref, computed } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { service, router, proxy } from '/@/cool';
import { THEME } from '/@/styles/theme';

const themeStore = useThemeStore();

// 用户当前位置
interface LocationInfo {
    latitude: number;
    longitude: number;
    accuracy?: number;
}

const userLocation = ref<LocationInfo | null>(null);
const locationPermissionGranted = ref(false);
const filterCity = ref<string>(''); // 需要筛选的城市
const allowOtherCity = ref<boolean>(false); // 是否允许浏览其他城市门店

// 选中的门店ID
const selectedShopId = ref<string>('');

// 分页参数
const pageNum = ref(1);
const pageSize = ref(20);
const loading = ref(false);
const noMore = ref(false);
const totalShops = ref(0);

// 搜索关键词
const searchKeyword = ref('');
let searchTimer: any = null;

// 所有门店数据
const allShops = ref<any[]>([]);

// 门店列表数据(用于向后兼容)
const shopList = ref<any[]>([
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

// 计算两点之间的距离(单位:公里)
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // 地球半径,单位为公里
    const toRadians = (degrees: number) => degrees * (Math.PI / 180);
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // 返回公里数
}

// 格式化距离显示
function formatDistance(km: number): string {
    if (km < 1) {
        return `${Math.round(km * 1000)}m`;
    }
    return `${km.toFixed(1)}km`;
}

// 位置获取工具函数
// 使用 getFuzzyLocation API 获取模糊位置，保护用户隐私
const locationUtils = {
    // 获取用户位置(使用fuzzy location)
    async getFuzzyLocation(): Promise<LocationInfo | null> {
        return new Promise((resolve) => {
            uni.getFuzzyLocation({
                type: 'wgs84',
                success: (res) => {
                    console.log('获取模糊位置成功:', res);
                    const location: LocationInfo = {
                        latitude: res.latitude,
                        longitude: res.longitude,
                        accuracy: (res as any).accuracy || undefined,
                    };
                    userLocation.value = location;
                    locationPermissionGranted.value = true;
                    resolve(location);
                },
                fail: (err) => {
                    console.log('获取模糊位置失败:', err);
                    locationPermissionGranted.value = false;
                    // 不阻塞门店选择流程，返回null表示未获取到位置
                    resolve(null);
                },
            });
        });
    },

    // 检查位置权限
    async checkLocationPermission(): Promise<boolean | null> {
        return new Promise((resolve) => {
            uni.getSetting({
                success: (res) => {
                    const locationAuth = (res.authSetting as any)['scope.userFuzzyLocation'];
                    if (locationAuth === true) {
                        locationPermissionGranted.value = true;
                        resolve(true);
                    } else if (locationAuth === false) {
                        locationPermissionGranted.value = false;
                        resolve(false);
                    } else {
                        // 未授权过，可以请求授权
                        resolve(null);
                    }
                },
                fail: () => {
                    resolve(false);
                },
            });
        });
    },

    // 请求位置授权
    async requestLocationPermission(): Promise<boolean> {
        return new Promise((resolve) => {
            uni.authorize({
                scope: 'scope.userFuzzyLocation',
                success: () => {
                    locationPermissionGranted.value = true;
                    resolve(true);
                },
                fail: () => {
                    locationPermissionGranted.value = false;
                    resolve(false);
                },
            });
        });
    },
};

// 计算分组后的门店数据
const groupedShops = computed(() => {
    const groups: Record<string, Record<string, any[]>> = {};

    allShops.value.forEach(shop => {
        const province = shop.province || '未知省份';
        const city = shop.city || '未知城市';

        if (!groups[province]) {
            groups[province] = {};
        }
        if (!groups[province][city]) {
            groups[province][city] = [];
        }
        groups[province][city].push(shop);
    });

    return groups;
});

// 搜索防抖
function onSearch() {
    if (searchTimer) {
        clearTimeout(searchTimer);
    }
    searchTimer = setTimeout(() => {
        resetAndLoad();
    }, 500);
}

// 重置并重新加载
async function resetAndLoad() {
    pageNum.value = 1;
    allShops.value = [];
    noMore.value = false;
    await loadShops();
}

// 加载更多
async function loadMore() {
    if (loading.value || noMore.value) {
        return;
    }
    pageNum.value++;
    await loadShops();
}

// 加载门店列表
async function loadShops() {
    if (loading.value) return;

    try {
        loading.value = true;

        const params: any = {
            isStore: 1,
            page: pageNum.value,
            size: pageSize.value
        };

        // 如果有搜索关键词
        if (searchKeyword.value) {
            params.keyWord = searchKeyword.value;
        }

        // 如果指定了城市且不允许浏览其他城市
        if (filterCity.value && !allowOtherCity.value) {
            params.city = filterCity.value;
        }

        const result = await service.dealer.dealer.page(params);

        if (result && result.list) {
            // 计算距离
            const shopsWithDistance = result.list.map((shop: any) => {
                let distance = null;
                let distanceKm = Infinity;

                // 检查是否有用户位置和门店坐标
                if (userLocation.value && shop.coordinates) {
                    try {
                        let lat: number | undefined;
                        let lng: number | undefined;

                        // 处理不同的坐标格式
                        if (Array.isArray(shop.coordinates)) {
                            // 数组格式: ["34.2317", "108.9398"] 或 [34.2317, 108.9398]
                            if (shop.coordinates.length >= 2) {
                                lat = Number(shop.coordinates[0]);
                                lng = Number(shop.coordinates[1]);
                            }
                        } else if (typeof shop.coordinates === 'string') {
                            // 字符串格式: "34.2317,108.9398"
                            const coords = shop.coordinates.split(',');
                            if (coords.length >= 2) {
                                lat = Number(coords[0]);
                                lng = Number(coords[1]);
                            }
                        }

                        // 验证坐标有效性
                        if (lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
                            distanceKm = calculateDistance(
                                userLocation.value.latitude,
                                userLocation.value.longitude,
                                lat,
                                lng
                            );
                            distance = formatDistance(distanceKm);
                            console.log(`门店 ${shop.name} 距离:`, distance, '坐标:', lat, lng);
                        } else {
                            console.warn(`门店 ${shop.name} 坐标无效:`, shop.coordinates);
                        }
                    } catch (error) {
                        console.error(`门店 ${shop.name} 距离计算失败:`, error);
                    }
                }

                return {
                    ...shop,
                    distance,
                    distanceKm
                };
            });

            // 追加到列表
            allShops.value = [...allShops.value, ...shopsWithDistance];
            shopList.value = allShops.value; // 保持兼容性

            totalShops.value = result.total || 0;

            // 判断是否还有更多数据
            if (allShops.value.length >= totalShops.value) {
                noMore.value = true;
            }

            // 默认选中第一个门店
            if (pageNum.value === 1 && allShops.value.length > 0 && !selectedShopId.value) {
                selectedShopId.value = allShops.value[0].id;
            }
        }
    } catch (error) {
        console.error('加载门店列表失败:', error);
        uni.showToast({
            title: '加载失败',
            icon: 'none'
        });
    } finally {
        loading.value = false;
    }
}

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
        console.log('prevPage1', prevPage);
        // 将选中的门店信息传递给上一页
        console.log('selectedShop1', selectedShop);
        console.log('prevPage.$vm', prevPage.$vm);
        uni.$emit('onShopSelected', selectedShop);
    }

    router.back();
}

// 页面加载时获取门店列表
onLoad(async (options: any) => {
    try {
        // 从上一页获取传递过来的城市和位置信息
        const { city, latitude, longitude, allowOtherCity: allowOther } = options || {};
        filterCity.value = city || '';
        allowOtherCity.value = allowOther === 'true';

        // 如果传递了位置信息，直接使用
        if (latitude && longitude) {
            userLocation.value = {
                latitude: Number(latitude),
                longitude: Number(longitude)
            };
            locationPermissionGranted.value = true;
        } else {
            // 尝试获取用户位置(可选，不影响门店选择流程)
            try {
                // 检查位置权限状态
                const permissionStatus = await locationUtils.checkLocationPermission();

                if (permissionStatus === true) {
                    // 已授权，直接获取位置
                    userLocation.value = await locationUtils.getFuzzyLocation();

                } else if (permissionStatus === null) {
                    // 未授权过，尝试请求授权
                    const authResult = await locationUtils.requestLocationPermission();
                    if (authResult) {
                        userLocation.value = await locationUtils.getFuzzyLocation();
                    }
                }
                // permissionStatus === false 表示用户已拒绝，不再请求

                if (userLocation.value) {
                    console.log('用户位置:', userLocation.value);
                } else {
                    console.log('未获取到用户位置,将不显示距离信息');
                }
            } catch (error) {
                console.log('位置获取过程中出现错误:', error);
                // 位置获取失败不影响门店选择流程
            }
        }

        // 加载第一页数据
        await loadShops();
    } catch (error) {
        console.error('初始化失败:', error);
        uni.showToast({
            title: '初始化失败',
            icon: 'none'
        });
    }
});
</script>

<style lang="scss" scoped>
.shop-select-page {
    height: 100vh;
    display: flex;
    flex-direction: column;
    background: $app-bg-page;
}

.search-section {
    background: $app-bg-card;
    padding: $app-space-md $app-page-padding;
    display: flex;
    align-items: center;
    gap: $app-space-md;
    box-shadow: $app-shadow-sm;
    z-index: 100;
}

.search-box {
    flex: 1;
    display: flex;
    align-items: center;
    background: $app-bg-fill;
    border-radius: $app-radius-pill;
    padding: 16rpx 20rpx;
    gap: 12rpx;

    .search-input {
        flex: 1;
        font-size: $app-font-body-lg;
        color: $app-text-1;
    }

    .search-placeholder {
        color: $app-text-3;
    }
}

.shop-scroll-view {
    flex: 1;
    overflow-y: auto;
}

.province-group {
    margin-bottom: 0;
}

.province-header {
    background: $app-bg-fill;
    padding: 20rpx $app-page-padding;
    position: sticky;
    top: 0;
    z-index: 50;
    border-bottom: 1rpx solid $app-border-color;
}

.province-name {
    font-size: $app-font-body-lg;
    font-weight: bold;
    color: $app-text-2;
    letter-spacing: 1rpx;
}

.city-group {
    background: $app-bg-card;
    margin-bottom: 2rpx;
}

.city-header {
    display: flex;
    align-items: center;
    gap: $app-space-xs;
    padding: $app-space-sm $app-page-padding;
    background: $app-bg-fill;
    border-bottom: 1rpx solid $app-border-color;
}

.city-name {
    font-size: $app-font-body;
    font-weight: 600;
    color: $app-text-2;
}

.city-count {
    font-size: $app-font-caption;
    color: $app-text-3;
    margin-left: 4rpx;
}

.shop-list {
    padding: 0;
}

.shop-item {
    background: $app-bg-card;
    padding: 28rpx $app-page-padding;
    margin: 0;
    border-bottom: 1rpx solid $app-border-color;
    border-left: 4rpx solid transparent;
    position: relative;
    transition: all 0.3s;

    &:active {
        background: $app-bg-page;
    }

    // 门店选中态：主色浅底 + 主色边 + 主色勾
    &.selected {
        background: $app-color-primary-bg;
        border-left-color: $app-color-primary;

        &::after {
            content: '\2713';
            position: absolute;
            right: $app-page-padding;
            top: 50%;
            transform: translateY(-50%);
            width: 40rpx;
            height: 40rpx;
            background: $app-color-primary;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            color: $app-text-inverse;
            font-size: $app-font-caption;
            font-weight: bold;
        }
    }
}

.shop-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12rpx;
}

.shop-name {
    font-size: $app-font-body-lg;
    font-weight: 600;
    color: $app-text-1;
    flex: 1;
    margin-right: $app-space-sm;
}

// 距离为数字，用数字字族
.shop-distance {
    font-size: $app-font-caption;
    font-family: $app-font-number;
    color: $app-color-primary;
    font-weight: 500;
    white-space: nowrap;
}

// 门店地址/电话等 meta 信息：caption + 三级文字
.shop-address {
    display: flex;
    align-items: flex-start;
    gap: $app-space-xs;
    margin-bottom: $app-space-xs;
}

.address-text {
    font-size: $app-font-caption;
    color: $app-text-3;
    line-height: 1.5;
    flex: 1;
}

.shop-phone {
    display: flex;
    align-items: center;
    gap: $app-space-xs;
}

.phone-text {
    font-size: $app-font-caption;
    color: $app-text-3;
}

.loading-status {
    text-align: center;
    padding: $app-page-padding;
    background: transparent;
}

.loading-text,
.no-more-text {
    font-size: $app-font-caption;
    color: $app-text-3;
}

.bottom-action {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background: $app-bg-card;
    padding: $app-space-md $app-page-padding;
    // 底部固定容器补安全区
    padding-bottom: calc(#{$app-space-md} + env(safe-area-inset-bottom));
    box-shadow: $app-shadow-md;
    z-index: 100;
}

.confirm-btn {
    width: 100%;
    height: $app-btn-height;
    background: $app-gradient-primary;
    color: $app-text-inverse;
    border: none;
    border-radius: $app-radius-pill;
    font-size: $app-font-body-lg;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: $app-shadow-primary;
    transition: all 0.3s;

    &:disabled {
        background: $app-border-color;
        color: $app-text-3;
        box-shadow: none;
    }

    &:active:not(:disabled) {
        // 按压态用渐变深端
        background: $app-color-primary-dark;
        transform: scale(0.98);
    }
}

.confirm-btn::after {
    border: none;
}
</style>

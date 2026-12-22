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
                <!-- 首屏只展示本省/本市门店，其余省份点击或触底懒加载 -->
                <text v-else-if="!noMore && hasScope" class="load-more-text" @click="loadMore">
                    {{ otherStarted ? '加载更多门店' : '加载其他省份门店' }}
                </text>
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
const selectedShopId = ref<number | string>('');
// 上一页带入的当前门店ID（用于默认选中，便于保持用户已确认的门店）
const initShopId = ref<number | null>(null);

// 分页参数
const pageNum = ref(1);
const loading = ref(false);
const noMore = ref(false);
// 懒加载阶段（其余省份）每页条数；首屏本省/本市一次拉全，量级小
const PAGE_SIZE = 50;

// 搜索关键词
const searchKeyword = ref('');
let searchTimer: any = null;

// 所有门店数据（首屏本省/本市在前，其余省份懒加载追加在后）
const allShops = ref<any[]>([]);

// 首屏范围：'province'=本省优先 / 'city'=本市（无定位时兜底） / ''=无法确定范围，直接全量分页
const scopeType = ref<'province' | 'city' | ''>('');
const mainDone = ref(false); // 首屏范围数据已加载完成
const otherStarted = ref(false); // 已进入其余省份懒加载阶段
const userProvince = ref<string>(''); // 用户所在省份（定位逆地理解析）

// 是否存在首屏范围（决定底部「加载其他省份门店」入口的显隐）
const hasScope = computed(() => mainDone.value && !!scopeType.value);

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

// 计算单个门店与用户的距离（无定位/无坐标时 distanceKm 为 Infinity，排序自然垫底）
function withDistance(shop: any) {
    let distance = null;
    let distanceKm = Infinity;

    if (userLocation.value && shop.coordinates) {
        try {
            let lat: number | undefined;
            let lng: number | undefined;

            // 处理不同的坐标格式
            if (Array.isArray(shop.coordinates)) {
                // 数组格式: ["34.2317", "108.9398"] 或 [34.2317, 108.9398]（纬度在前）
                if (shop.coordinates.length >= 2) {
                    lat = Number(shop.coordinates[0]);
                    lng = Number(shop.coordinates[1]);
                }
            } else if (typeof shop.coordinates === 'string') {
                // 字符串格式: "34.2317,108.9398"（兼容历史数据里的全角逗号）
                const coords = shop.coordinates.replace(/，/g, ',').split(',');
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
            }
        } catch (error) {
            console.error(`门店 ${shop.name} 距离计算失败:`, error);
        }
    }

    return { ...shop, distance, distanceKm };
}

// 距离升序比较器（Infinity 垫底，稳定排序保持原相对顺序）
function byDistance(a: any, b: any) {
    return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
}

// 逆地理编码获取用户省份（用于首屏「本省门店优先」），失败返回空串走本市/全量兜底
async function getProvinceFromLocation(latitude: number, longitude: number): Promise<string> {
    return new Promise((resolve) => {
        uni.request({
            url: 'https://apis.map.qq.com/ws/geocoder/v1/',
            data: {
                location: `${latitude},${longitude}`,
                key: 'APPBZ-ZMJ6T-ZZ2XH-VLHEV-W3LAO-SIBSN',
                get_poi: 0
            },
            success: (res: any) => {
                if (res.data.status === 0) {
                    resolve(res.data.result.address_component.province || '');
                } else {
                    console.error('省份解析失败:', res.data);
                    resolve('');
                }
            },
            fail: (err) => {
                console.error('省份解析请求失败:', err);
                resolve('');
            }
        });
    });
}

// 位置获取工具函数
// 使用 getLocation API 获取精确位置（米级）；微信 requiredPrivateInfos 中模糊与精确定位接口互斥，已全站统一切换精确接口
const locationUtils = {
    // 获取用户位置(精确位置，门店距离排序更准)
    async getLocation(): Promise<LocationInfo | null> {
        return new Promise((resolve) => {
            uni.getLocation({
                type: 'wgs84',
                success: (res) => {
                    console.log('获取精确位置成功:', res);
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
                    console.log('获取精确位置失败:', err);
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
                    const locationAuth = (res.authSetting as any)['scope.userLocation'];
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
                scope: 'scope.userLocation',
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

// 计算分组后的门店数据（分组键按插入顺序：首屏本省/本市在最前，其余省份按懒加载到达顺序）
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

    // 市内门店按距离升序，本市/近处门店自然靠前（无定位或无坐标的排在后面）
    for (const province of Object.keys(groups)) {
        for (const city of Object.keys(groups[province])) {
            groups[province][city].sort(byDistance);
        }
    }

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

// 重置并重新加载（搜索时全范围重新分页）
async function resetAndLoad() {
    pageNum.value = 1;
    allShops.value = [];
    noMore.value = false;
    await loadShops();
}

// 加载更多（触底）：首屏范围加载完后，触发其余省份懒加载
async function loadMore() {
    if (loading.value || noMore.value) {
        return;
    }
    await loadShops();
}

// 默认选中门店：上一页当前门店（若已加载） > 有定位时最近的门店；都没有则返回空，交由用户手动选择
function pickDefaultShopId(): number | string {
    if (initShopId.value) {
        const matched = allShops.value.find((shop: any) => Number(shop.id) === initShopId.value);
        if (matched) return matched.id;
    }
    if (userLocation.value) {
        const nearest = allShops.value.find((shop: any) => Number.isFinite(shop.distanceKm));
        if (nearest) return nearest.id;
    }
    return '';
}

// 加载门店：阶段一首屏只拉本省（或本市）按距离排序展示；其余省份触底/点击后分页懒加载
async function loadShops() {
    if (loading.value) return;

    try {
        loading.value = true;

        // 阶段一：首屏范围循环翻页拉全（单省门店可达百余条，一页拉不完），距离近的排前面
        if (!mainDone.value && scopeType.value) {
            const scopeSize = 100;
            let scoped: any[] = [];
            // 最多翻 5 页兜底，防止异常数据死循环
            for (let scopePage = 1; scopePage <= 5; scopePage++) {
                const scopeParams: any = { isStore: 1, page: scopePage, size: scopeSize };
                if (scopeType.value === 'province') {
                    scopeParams.province = userProvince.value;
                } else {
                    scopeParams.city = filterCity.value;
                }

                const result = await service.dealer.dealer.page(scopeParams);
                if (!result || !result.list || result.list.length === 0) break;
                scoped = scoped.concat(result.list);
                if (result.list.length < scopeSize) break;
            }

            allShops.value = scoped.map(withDistance).sort(byDistance);
            mainDone.value = true;

            // 默认选中：优先沿用上一页当前门店；否则选最近且有有效距离的门店；
            // 无定位时不自动选列表第一条（接口默认 id 倒序 = 最新录入门店，与用户无关）
            if (!selectedShopId.value) {
                selectedShopId.value = pickDefaultShopId();
            }
            return;
        }

        // 阶段二：其余省份——不带范围过滤分页拉取，按 id 去重跳过已展示门店
        otherStarted.value = true;

        const params: any = {
            isStore: 1,
            page: pageNum.value,
            size: PAGE_SIZE
        };

        // 搜索关键词全范围生效
        if (searchKeyword.value) {
            params.keyWord = searchKeyword.value;
        }

        const result = await service.dealer.dealer.page(params);

        if (result && result.list) {
            const existIds = new Set(allShops.value.map((shop: any) => shop.id));
            const freshShops = result.list
                .filter((shop: any) => !existIds.has(shop.id))
                .map(withDistance);

            allShops.value = [...allShops.value, ...freshShops];

            // 拉到的不足一页或已达接口总数，说明没有更多了
            if (result.list.length < PAGE_SIZE || allShops.value.length >= (result.total || 0)) {
                noMore.value = true;
            } else {
                pageNum.value++;
            }

            // 无法确定首屏范围时（阶段一未启用）才设置默认选中：有定位时选最近门店，
            // 无定位时不自动选中（避免默认拿到接口 id 倒序的第一条 = 最新录入门店）
            if (!selectedShopId.value && allShops.value.length > 0) {
                selectedShopId.value = pickDefaultShopId();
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

    const selectedShop = allShops.value.find(shop => shop.id === selectedShopId.value);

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
        const { city, latitude, longitude, shopId, allowOtherCity: allowOther } = options || {};
        filterCity.value = city || '';
        allowOtherCity.value = allowOther === 'true';
        const initId = Number(shopId);
        initShopId.value = Number.isFinite(initId) && initId > 0 ? initId : null;

        // 如果传递了位置信息，直接使用（注意 uni 页面参数可能为字符串 "undefined"）
        const latNum = Number(latitude);
        const lngNum = Number(longitude);
        if (
            latitude !== undefined && longitude !== undefined &&
            latitude !== '' && longitude !== '' &&
            Number.isFinite(latNum) && Number.isFinite(lngNum)
        ) {
            userLocation.value = {
                latitude: latNum,
                longitude: lngNum
            };
            locationPermissionGranted.value = true;
        } else {
            // 尝试获取用户位置(可选，不影响门店选择流程)
            try {
                // 检查位置权限状态
                const permissionStatus = await locationUtils.checkLocationPermission();

                if (permissionStatus === true) {
                    // 已授权，直接获取位置
                    userLocation.value = await locationUtils.getLocation();

                } else if (permissionStatus === null) {
                    // 未授权过，尝试请求授权
                    const authResult = await locationUtils.requestLocationPermission();
                    if (authResult) {
                        userLocation.value = await locationUtils.getLocation();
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

        // 定位成功时逆地理解析用户省份，确定首屏范围：本省优先；无定位退本市；均无则全量分页
        if (userLocation.value) {
            userProvince.value = await getProvinceFromLocation(
                userLocation.value.latitude,
                userLocation.value.longitude
            );
        }
        if (userProvince.value) {
            scopeType.value = 'province';
        } else if (filterCity.value) {
            scopeType.value = 'city';
        } else {
            scopeType.value = '';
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

// 懒加载入口：主色可点击文案
.load-more-text {
    font-size: $app-font-caption;
    color: $app-color-primary;
    font-weight: 500;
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

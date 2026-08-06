<template>
    <div class="map-picker">
        <!-- 地址搜索输入框 -->
        <div class="address-search mb-2">
            <el-autocomplete
v-model="searchKeyword" :fetch-suggestions="handleAddressSearch"
                :placeholder="t('输入地址进行搜索')" clearable @select="handleAddressSelect" @clear="handleSearchClear"
                style="width: 100%" :debounce="500">
                <template #default="{ item }">
                    <div class="search-item">
                        <div class="search-name">{{ item.name }}</div>
                        <div class="search-address">{{ item.district }}</div>
                    </div>
                </template>
            </el-autocomplete>
        </div>

        <div class="map-container" ref="mapContainer" :style="{ height: height }">
            <div class="map-placeholder" v-if="!mapInitialized">
                <el-icon class="loading-icon">
                    <loading />
                </el-icon>
                <span>{{ t('地图加载中...') }}</span>
            </div>
            <div id="mapContainer" :style="{ height: height, width: '100%' }"></div>
        </div>

        <div class="location-info" v-if="selectedLocation">
            <el-row class="mt-2">
                <el-col :span="12">
                    <el-text size="small" type="info">{{ t('经度') }}: {{ selectedLocation.lng }}</el-text>
                </el-col>
                <el-col :span="12">
                    <el-text size="small" type="info">{{ t('纬度') }}: {{ selectedLocation.lat }}</el-text>
                </el-col>
            </el-row>
            <el-row class="mt-1" v-if="selectedLocation.address">
                <el-col :span="24">
                    <el-text size="small">{{ t('地址') }}: {{ selectedLocation.address }}</el-text>
                </el-col>
            </el-row>
        </div>

        <div class="operation-buttons mt-2">
            <el-button size="small" @click="getCurrentLocation">{{ t('获取当前位置') }}</el-button>
            <el-button size="small" @click="clearLocation" v-if="selectedLocation">{{ t('清除选择') }}</el-button>
        </div>
    </div>
</template>

<script setup lang="ts">
defineOptions({
    name: 'map-picker'
});

import { ref, onMounted, watch, nextTick } from 'vue';
import { ElMessage } from 'element-plus';
import { Loading } from '@element-plus/icons-vue';
import { useI18n } from 'vue-i18n';
import AMapLoader from '@amap/amap-jsapi-loader';

const { t } = useI18n();

interface LocationData {
    lng: number;
    lat: number;
    address?: string;
}

interface SearchItem {
    name: string;
    district: string;
    location: [number, number];
    address: string;
    value: string;
}

const props = defineProps({
    modelValue: {
        type: Object as () => LocationData | null,
        default: null
    },
    height: {
        type: String,
        default: '300px'
    },
    placeholder: {
        type: String,
        default: '点击地图选择位置'
    },
    // 外部地址输入框的值
    externalAddress: {
        type: String,
        default: ''
    }
});

const emit = defineEmits(['update:modelValue', 'change', 'update:externalAddress']);

const mapContainer = ref();
const mapInitialized = ref(false);
const selectedLocation = ref<LocationData | null>(props.modelValue);
const searchKeyword = ref('');
let map: any = null;
let marker: any = null;
let placeSearch: any = null;

// 清理HTML标签的工具函数
function stripHtmlTags(str: string): string {
    if (!str) return '';
    return str.replace(/<[^>]*>/g, '').trim();
}

// 监听外部值变化
watch(() => props.modelValue, (newVal) => {
    selectedLocation.value = newVal;
    if (map && newVal) {
        updateMapLocation(newVal);
    }
}, { deep: true });

// 监听外部地址变化，同步到搜索框
watch(() => props.externalAddress, (newVal) => {
    if (newVal && newVal !== searchKeyword.value) {
        searchKeyword.value = newVal;
        // 如果有地址变化，尝试搜索并定位
        if (newVal.length > 2) {
            searchAndLocateAddress(newVal);
        }
    }
});

// 监听modelValue变化，同步搜索框
watch(() => props.modelValue, (newVal) => {
    if (newVal && newVal.address && newVal.address !== searchKeyword.value) {
        searchKeyword.value = newVal.address;
    }
}, { immediate: true, deep: true });

// 初始化地图
onMounted(async () => {
    await nextTick();
    await initMap();
});

// 初始化地图（使用高德地图）
async function initMap() {
    try {
        (window as any)._AMapSecurityConfig = {
            securityJsCode: "e8eb4b9eacb35af10e7631ebbdb3d9a5",
        };

        // 使用官方加载器加载高德地图API
        const AMap = await AMapLoader.load({
            key: '1583adc6d4cb168bc208c13e52c381c6',
            version: '2.0',
            plugins: ['AMap.PlaceSearch', 'AMap.Geocoder']
        });

        // 将 AMap 挂载到 window 对象上供其他函数使用
        (window as any).AMap = AMap;

        await createMap();
    } catch (error) {
        console.error('地图初始化失败:', error);
        ElMessage.error('地图初始化失败，请检查网络连接');
    }
}

// 创建地图实例
async function createMap() {
    try {
        const AMap = (window as any).AMap;
        const defaultCenter = selectedLocation.value
            ? [selectedLocation.value.lng, selectedLocation.value.lat]
            : [116.397428, 39.90923]; // 默认北京坐标

        map = new AMap.Map('mapContainer', {
            zoom: 15,
            center: defaultCenter,
            mapStyle: 'amap://styles/normal'
        });

        // 初始化地点搜索服务（插件已预加载）
        placeSearch = new AMap.PlaceSearch({
            pageSize: 10,
            pageIndex: 1,
            city: '全国'
        });

        // 添加点击事件
        map.on('click', onMapClick);

        // 如果有初始位置，添加标记
        if (selectedLocation.value) {
            addMarker(selectedLocation.value.lng, selectedLocation.value.lat);
        }

        mapInitialized.value = true;
    } catch (error) {
        console.error('创建地图失败:', error);
        ElMessage.error('创建地图失败');
    }
}

// 地图点击事件
function onMapClick(e: any) {
    const lng = e.lnglat.getLng();
    const lat = e.lnglat.getLat();

    // 添加或更新标记
    addMarker(lng, lat);

    // 逆地理编码获取地址
    getAddressByLocation(lng, lat);
}

// 添加标记
function addMarker(lng: number, lat: number) {
    const AMap = (window as any).AMap;

    // 清除已有标记
    if (marker) {
        map.remove(marker);
    }

    // 创建新标记
    marker = new AMap.Marker({
        position: [lng, lat],
        title: '选择的位置'
    });

    map.add(marker);
    map.setCenter([lng, lat]);
}

// 根据坐标获取地址
function getAddressByLocation(lng: number, lat: number) {
    const AMap = (window as any).AMap;
    const geocoder = new AMap.Geocoder();

    geocoder.getAddress([lng, lat], (status: string, result: any) => {
        let address = '';
        if (status === 'complete' && result.regeocode) {
            address = result.regeocode.formattedAddress;
        }

        const locationData: LocationData = {
            lng: parseFloat(lng.toFixed(6)),
            lat: parseFloat(lat.toFixed(6)),
            address
        };

        selectedLocation.value = locationData;
        searchKeyword.value = address;

        // 同步更新外部地址输入框
        emit('update:externalAddress', address);
        emit('update:modelValue', locationData);
        emit('change', locationData);
    });
}

// 处理地址搜索
function handleAddressSearch(queryString: string, callback: (suggestions: SearchItem[]) => void) {
    if (!queryString || !placeSearch) {
        callback([]);
        return;
    }

    placeSearch.search(queryString, (status: string, result: any) => {
        if (status === 'complete' && result.poiList && result.poiList.pois) {
            const suggestions = result.poiList.pois.map((poi: any) => {
                // 清理HTML标签
                const cleanName = stripHtmlTags(poi.name || '');
                const cleanPname = stripHtmlTags(poi.pname || '');
                const cleanCityname = stripHtmlTags(poi.cityname || '');
                const cleanAdname = stripHtmlTags(poi.adname || '');
                const cleanAddress = stripHtmlTags(poi.address || '');

                const district = cleanPname + cleanCityname + cleanAdname;
                const fullAddress = district + cleanAddress;

                return {
                    name: cleanName,
                    district: district,
                    location: [poi.location.lng, poi.location.lat],
                    address: fullAddress,
                    value: cleanName
                };
            });
            callback(suggestions);
        } else {
            callback([]);
        }
    });
}

// 处理地址选择
function handleAddressSelect(item: any) {
    const [lng, lat] = item.location;

    // 更新地图位置和标记
    addMarker(lng, lat);

    const locationData: LocationData = {
        lng: parseFloat(lng.toFixed(6)),
        lat: parseFloat(lat.toFixed(6)),
        address: item.address
    };

    selectedLocation.value = locationData;
    searchKeyword.value = item.address;

    // 同步更新外部地址输入框
    emit('update:externalAddress', item.address);
    emit('update:modelValue', locationData);
    emit('change', locationData);
}

// 处理搜索清空
function handleSearchClear() {
    searchKeyword.value = '';
    emit('update:externalAddress', '');
}

// 搜索并定位地址（用于外部地址输入框变化时）
function searchAndLocateAddress(address: string) {
    if (!placeSearch || !address) return;

    placeSearch.search(address, (status: string, result: any) => {
        if (status === 'complete' && result.poiList && result.poiList.pois.length > 0) {
            const poi = result.poiList.pois[0];
            const lng = poi.location.lng;
            const lat = poi.location.lat;

            // 清理HTML标签
            const cleanPname = stripHtmlTags(poi.pname || '');
            const cleanCityname = stripHtmlTags(poi.cityname || '');
            const cleanAdname = stripHtmlTags(poi.adname || '');
            const cleanAddress = stripHtmlTags(poi.address || '');
            const fullAddress = cleanPname + cleanCityname + cleanAdname + cleanAddress;

            // 更新地图位置和标记
            addMarker(lng, lat);

            const locationData: LocationData = {
                lng: parseFloat(lng.toFixed(6)),
                lat: parseFloat(lat.toFixed(6)),
                address: fullAddress
            };

            selectedLocation.value = locationData;
            emit('update:modelValue', locationData);
            emit('change', locationData);
        }
    });
}

// 更新地图位置
function updateMapLocation(location: LocationData) {
    if (!map) return;

    addMarker(location.lng, location.lat);
}

// 获取当前位置
function getCurrentLocation() {
    if (!navigator.geolocation) {
        ElMessage.warning('浏览器不支持定位功能');
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const lng = position.coords.longitude;
            const lat = position.coords.latitude;

            addMarker(lng, lat);
            getAddressByLocation(lng, lat);

            ElMessage.success('定位成功');
        },
        (error) => {
            console.error('定位失败:', error);
            ElMessage.error('定位失败，请手动选择位置');
        },
        {
            timeout: 10000,
            enableHighAccuracy: true
        }
    );
}

// 清除选择
function clearLocation() {
    selectedLocation.value = null;
    searchKeyword.value = '';
    if (marker) {
        map.remove(marker);
        marker = null;
    }
    emit('update:externalAddress', '');
    emit('update:modelValue', null);
    emit('change', null);
}
</script>

<style lang="scss" scoped>
.map-picker {
    width: 100%;
    border: 1px solid var(--el-border-color);
    border-radius: 4px;
    overflow: hidden;

    .address-search {
        padding: 12px;
        background: var(--el-bg-color-page);
        border-bottom: 1px solid var(--el-border-color);

        .search-item {
            .search-name {
                font-weight: 500;
                color: var(--el-text-color-primary);
            }

            .search-address {
                font-size: 12px;
                color: var(--el-text-color-regular);
                margin-top: 2px;
            }
        }
    }

    .map-container {
        position: relative;

        .map-placeholder {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            background: var(--el-bg-color-page);
            z-index: 10;

            .loading-icon {
                font-size: 24px;
                margin-bottom: 8px;
                animation: rotate 2s linear infinite;
            }
        }
    }

    .location-info {
        padding: 8px 12px;
        background: var(--el-bg-color-page);
        border-top: 1px solid var(--el-border-color);
    }

    .operation-buttons {
        padding: 8px 12px;
        background: var(--el-bg-color-page);
        border-top: 1px solid var(--el-border-color);
        text-align: center;
    }
}

@keyframes rotate {
    from {
        transform: rotate(0deg);
    }

    to {
        transform: rotate(360deg);
    }
}
</style>
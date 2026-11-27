<template>
    <div class="map-picker">
        <!-- 地址输入：回显当前地址 / 手输地址 / POI 联想 / 回车或按钮触发定位 -->
        <div class="address-search mb-2">
            <div class="address-input-row">
                <el-autocomplete
                    v-model="addressText" :fetch-suggestions="handleAddressSearch"
                    placeholder="输入地址搜索定位，或点击地图选点" clearable
                    @select="handleAddressSelect" @clear="handleSearchClear"
                    @keyup.enter="onGeocodeAddress" @input="onAddressInput"
                    style="flex: 1" :debounce="500">
                    <template #default="{ item }">
                        <div class="search-item">
                            <div class="search-name">{{ item.name }}</div>
                            <div class="search-address">{{ item.district }}</div>
                        </div>
                    </template>
                </el-autocomplete>
                <el-button :loading="geocoding" @click="onGeocodeAddress">定位</el-button>
            </div>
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
            <el-row class="mt-1">
                <el-col :span="24" class="address-info-row">
                    <el-text v-if="addressText" size="small">{{ t('地址') }}: {{ addressText }}</el-text>
                    <el-button
                        v-else size="small" link type="primary"
                        :loading="regeocoding" @click="onRegeocode"
                    >按坐标反推地址</el-button>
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
    // 地址文本（v-model:address）：与地图选点双向联动，选点逆地理后回填
    address: {
        type: String,
        default: ''
    }
});

const emit = defineEmits(['update:modelValue', 'change', 'update:address']);

const mapContainer = ref();
const mapInitialized = ref(false);
const selectedLocation = ref<LocationData | null>(props.modelValue);
// 地址输入框文本：既是搜索/定位的输入，也是当前地址的回显
const addressText = ref(props.address || '');
const geocoding = ref(false);
const regeocoding = ref(false);
// 用户是否手动编辑过地址：手动优先，地图产生的规范地址不再自动覆盖
const addressManuallyEdited = ref(false);
let map: any = null;
let marker: any = null;
let placeSearch: any = null;
// 地图初始化完成信号：定位/反推前必须等待（initMap 内部已 try/catch，不会 reject）
let mapReadyPromise: Promise<void> | null = null;
// 地理编码器：createMap 时创建一次，全组件复用
let geocoder: any = null;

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

// 监听外部地址变化（表单初始化回填等）
watch(() => props.address, (newVal) => {
    if (newVal !== undefined && newVal !== addressText.value) {
        addressText.value = newVal;
    }
});

// 初始化地图
onMounted(async () => {
    await nextTick();
    mapReadyPromise = initMap();
});

// 等待地图与插件就绪；初始化失败（网络等）返回 false
async function ensureMapReady(): Promise<boolean> {
    if (!mapReadyPromise) return false;
    await mapReadyPromise;
    return !!(map && (window as any).AMap);
}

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

        // 初始化地理编码器（正向 getLocation / 逆向 getAddress 共用）
        geocoder = new AMap.Geocoder({ city: '全国' });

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

// 统一落点：更新地图标记 + 同步选点与地址（表单 v-model 自动收到 location）
function applyLocation(lng: number, lat: number, address: string): LocationData {
    const locationData: LocationData = {
        lng: parseFloat(Number(lng).toFixed(6)),
        lat: parseFloat(Number(lat).toFixed(6)),
        address
    };
    selectedLocation.value = locationData;
    // 地址未被手动编辑时，用选点产生的规范地址回填输入框并同步表单
    if (address && !addressManuallyEdited.value) {
        addressText.value = address;
        emit('update:address', address);
    }
    emit('update:modelValue', locationData);
    emit('change', locationData);
    return locationData;
}

// 用户手动输入地址：标记后选点不再自动覆盖
function onAddressInput() {
    addressManuallyEdited.value = true;
    emit('update:address', addressText.value);
}

// 根据坐标获取地址
function getAddressByLocation(lng: number, lat: number) {
    geocoder.getAddress([lng, lat], (status: string, result: any) => {
        let address = '';
        if (status === 'complete' && result.regeocode) {
            address = result.regeocode.formattedAddress;
        }

        applyLocation(lng, lat, address);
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

    addressManuallyEdited.value = false;
    applyLocation(lng, lat, item.address);
}

// 处理地址清空：同步清空表单地址（选点保留，由「清除选择」负责）
function handleSearchClear() {
    addressManuallyEdited.value = false;
    emit('update:address', '');
}

// 搜索并定位地址（外部地址输入框变化时自动触发；也供 geocodeAddress 回退调用）
// 命中第一个 POI 并落点，返回落点数据；未命中返回 null
function searchAndLocateAddress(address: string): Promise<LocationData | null> {
    return new Promise(resolve => {
        if (!placeSearch || !address) {
            resolve(null);
            return;
        }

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

                resolve(applyLocation(lng, lat, fullAddress));
            } else {
                resolve(null);
            }
        });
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
    addressText.value = '';
    addressManuallyEdited.value = false;
    if (marker) {
        map.remove(marker);
        marker = null;
    }
    emit('update:address', '');
    emit('update:modelValue', null);
    emit('change', null);
}

/**
 * 「定位」按钮 / 地址框回车：按输入地址正向地理编码并落点
 * 优先 AMap.Geocoder.getLocation；无结果回退 PlaceSearch 取第一个 POI
 */
async function onGeocodeAddress() {
    const keyword = (addressText.value || '').trim();
    if (!keyword || geocoding.value) return;
    geocoding.value = true;
    try {
        const res = await geocodeAddress(keyword);
        if (res) {
            // 以规范地址覆盖输入框（保持保存口径统一）
            addressManuallyEdited.value = false;
            addressText.value = res.address;
            emit('update:address', res.address);
            ElMessage.success('已定位并落点，请确认地图位置');
        } else {
            ElMessage.warning('未能定位该地址，请补充关键信息或点击地图选点');
        }
    } finally {
        geocoding.value = false;
    }
}

/**
 * 按地址正向地理编码并落点
 * @returns 成功返回 {lng,lat,address}（已落点并 emit）；失败返回 null
 */
async function geocodeAddress(address: string): Promise<LocationData | null> {
    const keyword = (address || '').trim();
    if (!keyword) return null;
    if (!(await ensureMapReady())) return null;

    // 1) 正向地理编码
    const byGeocoder = await new Promise<LocationData | null>(resolve => {
        geocoder.getLocation(keyword, (status: string, result: any) => {
            if (status === 'complete' && result.geocodes && result.geocodes.length > 0) {
                const g = result.geocodes[0];
                if (g.location && isFinite(g.location.lng) && isFinite(g.location.lat)) {
                    resolve({
                        lng: g.location.lng,
                        lat: g.location.lat,
                        address: stripHtmlTags(g.formatted_address || '') || keyword
                    });
                    return;
                }
            }
            resolve(null);
        });
    });
    if (byGeocoder) {
        addMarker(byGeocoder.lng, byGeocoder.lat);
        return applyLocation(byGeocoder.lng, byGeocoder.lat, byGeocoder.address || keyword);
    }

    // 2) 回退：POI 搜索第一个结果
    return await searchAndLocateAddress(keyword);
}

/**
 * 「按坐标反推地址」：按当前标记坐标逆地理编码回填地址
 */
async function onRegeocode() {
    if (regeocoding.value) return;
    regeocoding.value = true;
    try {
        const addr = await regeocodeCurrent();
        if (addr) {
            addressManuallyEdited.value = false;
            addressText.value = addr;
            emit('update:address', addr);
        } else {
            ElMessage.warning('反推地址失败，请手动填写地址');
        }
    } finally {
        regeocoding.value = false;
    }
}

/**
 * 按当前标记坐标逆地理编码反推地址
 * @returns 成功返回地址字符串（已同步落点状态并 emit）；无标记/未就绪/失败返回 null
 */
async function regeocodeCurrent(): Promise<string | null> {
    if (!(await ensureMapReady()) || !marker || !map) return null;
    const pos = marker.getPosition();
    const lng = pos.getLng();
    const lat = pos.getLat();
    return await new Promise(resolve => {
        geocoder.getAddress([lng, lat], (status: string, result: any) => {
            if (status === 'complete' && result.regeocode && result.regeocode.formattedAddress) {
                const address = stripHtmlTags(result.regeocode.formattedAddress);
                if (address) {
                    applyLocation(lng, lat, address);
                    resolve(address);
                    return;
                }
            }
            resolve(null);
        });
    });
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

        .address-input-row {
            display: flex;
            gap: 8px;
        }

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

        .address-info-row {
            display: flex;
            align-items: center;
        }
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
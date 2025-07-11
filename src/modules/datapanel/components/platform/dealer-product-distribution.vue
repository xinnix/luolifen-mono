<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">经销商产品分布</h3>
            <div class="extra">
                <el-select v-model="selectedRegion" size="small" @change="loadDistribution">
                    <el-option label="全国" value="all" />
                    <el-option label="华东" value="east" />
                    <el-option label="华南" value="south" />
                    <el-option label="华北" value="north" />
                    <el-option label="西南" value="southwest" />
                </el-select>
                <el-button size="small" @click="toggleView">
                    <el-icon><Grid /></el-icon>
                    {{ viewMode === 'chart' ? '列表' : '图表' }}
                </el-button>
            </div>
        </div>
        <div class="platform-card__content">
            <!-- 图表视图 -->
            <div v-if="viewMode === 'chart'" class="chart-view">
                <div ref="mapContainer" class="map-container"></div>
                <div class="chart-legend">
                    <div class="legend-item">
                        <div class="legend-color high"></div>
                        <span>高库存 (>10K)</span>
                    </div>
                    <div class="legend-item">
                        <div class="legend-color medium"></div>
                        <span>中库存 (5K-10K)</span>
                    </div>
                    <div class="legend-item">
                        <div class="legend-color low"></div>
                        <span>低库存 (<5K)</span>
                    </div>
                </div>
            </div>
            
            <!-- 列表视图 -->
            <div v-else class="list-view">
                <div class="dealer-grid">
                    <div 
                        v-for="dealer in dealerList" 
                        :key="dealer.id"
                        class="dealer-card"
                        :class="getInventoryLevel(dealer.totalInventory)"
                    >
                        <div class="dealer-header">
                            <div class="dealer-name">{{ dealer.name }}</div>
                            <div class="dealer-region">{{ dealer.region }}</div>
                        </div>
                        <div class="dealer-stats">
                            <div class="stat-item">
                                <div class="stat-value">{{ formatNumber(dealer.totalInventory) }}</div>
                                <div class="stat-label">总库存</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">{{ dealer.skuCount }}</div>
                                <div class="stat-label">SKU数</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">{{ dealer.turnoverRate }}%</div>
                                <div class="stat-label">动销率</div>
                            </div>
                        </div>
                        <div class="dealer-brands">
                            <div class="brand-list">
                                <div 
                                    v-for="brand in dealer.topBrands" 
                                    :key="brand.name"
                                    class="brand-item"
                                >
                                    <span class="brand-name">{{ brand.name }}</span>
                                    <span class="brand-count">{{ formatNumber(brand.count) }}</span>
                                </div>
                            </div>
                        </div>
                        <div class="dealer-actions">
                            <el-button size="small" type="primary" text @click="viewDetails(dealer)">
                                查看详情
                            </el-button>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- 统计汇总 -->
            <div class="distribution-summary">
                <div class="summary-grid">
                    <div class="summary-item">
                        <div class="summary-label">总经销商</div>
                        <div class="summary-value">{{ distributionStats.totalDealers }}</div>
                    </div>
                    <div class="summary-item">
                        <div class="summary-label">平均库存</div>
                        <div class="summary-value">{{ formatNumber(distributionStats.avgInventory) }}</div>
                    </div>
                    <div class="summary-item">
                        <div class="summary-label">库存分布方差</div>
                        <div class="summary-value">{{ distributionStats.variance.toFixed(2) }}</div>
                    </div>
                    <div class="summary-item">
                        <div class="summary-label">覆盖城市</div>
                        <div class="summary-value">{{ distributionStats.cities }}</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { Grid } from '@element-plus/icons-vue';
import * as echarts from 'echarts';
import { useCool } from '/@/cool';

const { service } = useCool();

interface Dealer {
    id: string;
    name: string;
    region: string;
    city: string;
    totalInventory: number;
    skuCount: number;
    turnoverRate: number;
    topBrands: Array<{ name: string; count: number }>;
    coordinates: [number, number];
}

interface DistributionStats {
    totalDealers: number;
    avgInventory: number;
    variance: number;
    cities: number;
}

const mapContainer = ref<HTMLElement>();
let mapInstance: echarts.ECharts | null = null;
const selectedRegion = ref('all');
const viewMode = ref<'chart' | 'list'>('chart');
const dealerList = ref<Dealer[]>([]);
const distributionStats = ref<DistributionStats>({
    totalDealers: 0,
    avgInventory: 0,
    variance: 0,
    cities: 0
});

const formatNumber = (num: number): string => {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

const getInventoryLevel = (inventory: number): string => {
    if (inventory >= 10000) return 'high-inventory';
    if (inventory >= 5000) return 'medium-inventory';
    return 'low-inventory';
};

const initMap = async () => {
    await nextTick();
    if (!mapContainer.value) return;
    
    mapInstance = echarts.init(mapContainer.value);
    
    // 模拟地图数据
    const mapData = dealerList.value.map(dealer => ({
        name: dealer.city,
        value: dealer.coordinates.concat([dealer.totalInventory]),
        dealerInfo: dealer
    }));
    
    const option = {
        title: {
            text: '经销商库存分布图',
            left: 'center',
            top: 10,
            textStyle: {
                fontSize: 16,
                fontWeight: 'normal'
            }
        },
        tooltip: {
            trigger: 'item',
            formatter: function(params: any) {
                if (params.data && params.data.dealerInfo) {
                    const dealer = params.data.dealerInfo;
                    return `
                        <div style="padding: 8px;">
                            <div style="font-weight: 600; margin-bottom: 4px;">${dealer.name}</div>
                            <div>地区: ${dealer.region}</div>
                            <div>库存: ${formatNumber(dealer.totalInventory)}</div>
                            <div>SKU数: ${dealer.skuCount}</div>
                            <div>动销率: ${dealer.turnoverRate}%</div>
                        </div>
                    `;
                }
                return params.name;
            }
        },
        geo: {
            map: 'china',
            roam: true,
            zoom: 1.2,
            itemStyle: {
                areaColor: '#f0f0f0',
                borderColor: '#999'
            },
            emphasis: {
                itemStyle: {
                    areaColor: '#e6f7ff'
                }
            }
        },
        series: [
            {
                name: '经销商分布',
                type: 'scatter',
                coordinateSystem: 'geo',
                data: mapData,
                symbolSize: function (val: number[]) {
                    return Math.max(val[2] / 500, 8);
                },
                itemStyle: {
                    color: function(params: any) {
                        const inventory = params.data.value[2];
                        if (inventory >= 10000) return '#67c23a';
                        if (inventory >= 5000) return '#e6a23c';
                        return '#f56c6c';
                    }
                },
                emphasis: {
                    scale: true,
                    scaleSize: 5
                }
            }
        ]
    };
    
    mapInstance.setOption(option);
};

const loadDistribution = async () => {
    try {
        const res = await service.datapanel.platformDashboard.dealerProductDistribution({ viewType: viewMode.value });
        
        // 根据视图模式解析数据
        let apiData = [];
        if (viewMode.value === 'chart' && res.mapData) {
            apiData = res.mapData;
        } else if (viewMode.value === 'list' && res.listData) {
            apiData = res.listData;
        }
        
        // 转换API数据为组件数据格式
        const dealerData = apiData.map((item: any) => ({
            id: item.dealerId,
            name: item.dealerName,
            region: item.regionName || '未知',
            city: item.city || '未知',
            totalInventory: item.inventoryValue || item.inventoryCount || 0,
            skuCount: item.inventoryCount || 0,
            turnoverRate: Math.round((item.turnoverRate || 0) * 100) / 100,
            topBrands: [
                { name: '品牌A', count: Math.floor((item.inventoryValue || 0) * 0.4) },
                { name: '品牌B', count: Math.floor((item.inventoryValue || 0) * 0.3) }
            ],
            coordinates: [item.longitude || 116.4, item.latitude || 39.9]
        }));
        
        // 根据地区筛选
        let filteredData = dealerData;
        if (selectedRegion.value !== 'all') {
            filteredData = dealerData.filter(dealer => 
                dealer.region === getRegionName(selectedRegion.value)
            );
        }
        
        dealerList.value = filteredData;
        
        // 计算统计数据
        const totalInventory = filteredData.reduce((sum, dealer) => sum + dealer.totalInventory, 0);
        const avgInventory = filteredData.length > 0 ? totalInventory / filteredData.length : 0;
        const variance = filteredData.length > 0 ? filteredData.reduce((sum, dealer) => 
            sum + Math.pow(dealer.totalInventory - avgInventory, 2), 0) / filteredData.length : 0;
        
        distributionStats.value = {
            totalDealers: filteredData.length,
            avgInventory: Math.round(avgInventory),
            variance: Math.sqrt(variance) / 1000,
            cities: new Set(filteredData.map(d => d.city)).size
        };
        
        if (viewMode.value === 'chart') {
            await nextTick();
            initMap();
        }
        
    } catch (error) {
        console.error('加载经销商产品分布数据失败:', error);
        // 发生错误时使用默认数据
        dealerList.value = [];
        distributionStats.value = {
            totalDealers: 0,
            avgInventory: 0,
            variance: 0,
            cities: 0
        };
    }
};

const getRegionName = (key: string): string => {
    const regionMap: Record<string, string> = {
        'east': '华东',
        'south': '华南',
        'north': '华北',
        'southwest': '西南'
    };
    return regionMap[key] || '';
};

const toggleView = () => {
    viewMode.value = viewMode.value === 'chart' ? 'list' : 'chart';
    if (viewMode.value === 'chart') {
        nextTick(() => {
            initMap();
        });
    }
};

const viewDetails = (dealer: Dealer) => {
    console.log('查看经销商详情:', dealer);
};

const handleResize = () => {
    if (mapInstance) {
        mapInstance.resize();
    }
};

onMounted(() => {
    loadDistribution();
    window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
    if (mapInstance) {
        mapInstance.dispose();
        mapInstance = null;
    }
    window.removeEventListener('resize', handleResize);
});
</script>

<style lang="scss" scoped>
.chart-view {
    .map-container {
        width: 100%;
        height: 400px;
        border: 1px solid var(--el-border-color-extra-light);
        border-radius: 8px;
        margin-bottom: 16px;
    }
    
    .chart-legend {
        display: flex;
        justify-content: center;
        gap: 24px;
        margin-bottom: 16px;
        
        .legend-item {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 12px;
            color: var(--el-text-color-regular);
            
            .legend-color {
                width: 12px;
                height: 12px;
                border-radius: 50%;
                
                &.high {
                    background: #67c23a;
                }
                
                &.medium {
                    background: #e6a23c;
                }
                
                &.low {
                    background: #f56c6c;
                }
            }
        }
    }
}

.list-view {
    .dealer-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        gap: 16px;
        margin-bottom: 16px;
        
        .dealer-card {
            background: var(--el-fill-color-extra-light);
            border-radius: 8px;
            padding: 16px;
            border-left: 4px solid;
            transition: all 0.3s ease;
            
            &:hover {
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
                transform: translateY(-2px);
            }
            
            &.high-inventory {
                border-left-color: #67c23a;
            }
            
            &.medium-inventory {
                border-left-color: #e6a23c;
            }
            
            &.low-inventory {
                border-left-color: #f56c6c;
            }
            
            .dealer-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 12px;
                
                .dealer-name {
                    font-size: 16px;
                    font-weight: 600;
                    color: var(--el-text-color-primary);
                }
                
                .dealer-region {
                    font-size: 12px;
                    color: var(--el-text-color-regular);
                    background: var(--el-fill-color);
                    padding: 2px 8px;
                    border-radius: 4px;
                }
            }
            
            .dealer-stats {
                display: flex;
                justify-content: space-between;
                margin-bottom: 12px;
                
                .stat-item {
                    text-align: center;
                    
                    .stat-value {
                        font-size: 16px;
                        font-weight: 600;
                        color: var(--el-text-color-primary);
                        margin-bottom: 2px;
                    }
                    
                    .stat-label {
                        font-size: 11px;
                        color: var(--el-text-color-regular);
                    }
                }
            }
            
            .dealer-brands {
                margin-bottom: 12px;
                
                .brand-list {
                    .brand-item {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 4px;
                        
                        &:last-child {
                            margin-bottom: 0;
                        }
                        
                        .brand-name {
                            font-size: 12px;
                            color: var(--el-text-color-regular);
                        }
                        
                        .brand-count {
                            font-size: 12px;
                            font-weight: 600;
                            color: var(--el-text-color-primary);
                        }
                    }
                }
            }
            
            .dealer-actions {
                text-align: right;
            }
        }
    }
}

.distribution-summary {
    .summary-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
        gap: 16px;
        padding: 16px;
        background: var(--el-fill-color-extra-light);
        border-radius: 8px;
        
        .summary-item {
            text-align: center;
            
            .summary-label {
                font-size: 12px;
                color: var(--el-text-color-regular);
                margin-bottom: 4px;
            }
            
            .summary-value {
                font-size: 18px;
                font-weight: 600;
                color: var(--el-text-color-primary);
            }
        }
    }
}

@media (max-width: 768px) {
    .chart-view {
        .map-container {
            height: 300px;
        }
        
        .chart-legend {
            flex-direction: column;
            gap: 8px;
            align-items: center;
        }
    }
    
    .list-view {
        .dealer-grid {
            grid-template-columns: 1fr;
        }
    }
    
    .distribution-summary {
        .summary-grid {
            grid-template-columns: repeat(2, 1fr);
        }
    }
}
</style>
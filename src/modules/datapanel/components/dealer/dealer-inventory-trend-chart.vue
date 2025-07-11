<template>
    <div class="platform-card chart-card">
        <div class="platform-card__header">
            <h3 class="title">库存流转趋势</h3>
            <div class="extra">
                <el-select v-model="selectedPeriod" size="small" @change="loadChartData">
                    <el-option label="近7天" value="7d" />
                    <el-option label="近30天" value="30d" />
                    <el-option label="近90天" value="90d" />
                </el-select>
                <el-button size="small" @click="refreshData">
                    <el-icon><Refresh /></el-icon>
                </el-button>
            </div>
        </div>
        <div class="platform-card__content">
            <div ref="chartContainer" class="chart-container"></div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { Refresh } from '@element-plus/icons-vue';
import * as echarts from 'echarts';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface TrendData {
    date: string;
    inventory: number;
    inbound: number;
    outbound: number;
    sales: number;
}

const { service } = useCool();
const userStore = useUserStore();

const chartContainer = ref<HTMLElement>();
let chartInstance: echarts.ECharts | null = null;
const selectedPeriod = ref('30d');
const trendData = ref<TrendData[]>([]);
const loading = ref(false);

const initChart = async () => {
    await nextTick();
    if (!chartContainer.value) return;
    
    chartInstance = echarts.init(chartContainer.value);
    
    const option = {
        tooltip: {
            trigger: 'axis',
            axisPointer: {
                type: 'cross',
                crossStyle: {
                    color: '#999'
                }
            },
            formatter: function(params: any) {
                let tooltipContent = `${params[0].name}<br/>`;
                params.forEach((item: any) => {
                    tooltipContent += `${item.seriesName}: ${item.value}<br/>`;
                });
                return tooltipContent;
            }
        },
        legend: {
            data: ['库存量', '入库', '出库', '销售'],
            top: 10
        },
        grid: {
            left: '3%',
            right: '4%',
            bottom: '3%',
            top: '15%',
            containLabel: true
        },
        xAxis: {
            type: 'category',
            data: trendData.value.map(item => item.date),
            boundaryGap: false
        },
        yAxis: [
            {
                type: 'value',
                name: '数量',
                position: 'left',
                axisLabel: {
                    formatter: '{value}'
                }
            }
        ],
        series: [
            {
                name: '库存量',
                type: 'line',
                data: trendData.value.map(item => item.inventory),
                itemStyle: {
                    color: '#5470c6'
                },
                areaStyle: {
                    color: {
                        type: 'linear',
                        x: 0, y: 0, x2: 0, y2: 1,
                        colorStops: [
                            { offset: 0, color: 'rgba(84, 112, 198, 0.3)' },
                            { offset: 1, color: 'rgba(84, 112, 198, 0.05)' }
                        ]
                    }
                }
            },
            {
                name: '入库',
                type: 'bar',
                data: trendData.value.map(item => item.inbound),
                itemStyle: {
                    color: '#91cc75'
                }
            },
            {
                name: '出库',
                type: 'bar',
                data: trendData.value.map(item => item.outbound),
                itemStyle: {
                    color: '#fac858'
                }
            },
            {
                name: '销售',
                type: 'line',
                data: trendData.value.map(item => item.sales),
                itemStyle: {
                    color: '#ee6666'
                },
                lineStyle: {
                    width: 3
                }
            }
        ]
    };
    
    chartInstance.setOption(option);
};

const loadChartData = async () => {
    loading.value = true;
    
    try {
        const dealerId = userStore.info?.dealerId || 1;
        const days = selectedPeriod.value === '7d' ? 7 : selectedPeriod.value === '30d' ? 30 : 90;
        
        const res = await service.datapanel.dealerDashboard.inventoryTrend({ dealerId, days });
        
        trendData.value = res.map(item => ({
            date: item.date.slice(5), // 去掉年份部分
            inventory: item.inventory,
            inbound: item.inbound,
            outbound: item.outbound,
            sales: item.sales
        }));
        
    } catch (error) {
        console.error('加载库存趋势数据失败:', error);
        // 发生错误时使用默认数据
        trendData.value = [];
    }
    
    loading.value = false;
    
    await nextTick();
    updateChart();
};

const updateChart = () => {
    if (!chartInstance) return;
    
    const option = {
        xAxis: {
            data: trendData.value.map(item => item.date)
        },
        series: [
            {
                data: trendData.value.map(item => item.inventory)
            },
            {
                data: trendData.value.map(item => item.inbound)
            },
            {
                data: trendData.value.map(item => item.outbound)
            },
            {
                data: trendData.value.map(item => item.sales)
            }
        ]
    };
    
    chartInstance.setOption(option);
};

const refreshData = () => {
    loadChartData();
};

const handleResize = () => {
    if (chartInstance) {
        chartInstance.resize();
    }
};

onMounted(() => {
    loadChartData().then(() => {
        initChart();
    });
    
    window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
    if (chartInstance) {
        chartInstance.dispose();
        chartInstance = null;
    }
    window.removeEventListener('resize', handleResize);
});
</script>

<style lang="scss" scoped>
@import './_card-styles.scss';
.chart-container {
    width: 100%;
    height: 350px;
}

.platform-card__header {
    .extra {
        display: flex;
        align-items: center;
        gap: 8px;
    }
}

@media (max-width: 768px) {
    .chart-container {
        height: 300px;
    }
}
</style>
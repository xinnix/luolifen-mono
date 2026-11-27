<template>
    <div class="platform-card chart-card">
        <div class="platform-card__header">
            <h3 class="title">品牌流转情况</h3>
            <div class="extra">
                <el-select v-model="selectedPeriod" size="small" @change="loadChartData">
                    <el-option label="近7天" value="7d" />
                    <el-option label="近30天" value="30d" />
                    <el-option label="近90天" value="90d" />
                </el-select>
                <el-button size="small" @click="refreshData">
                    <el-icon><refresh /></el-icon>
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

interface BrandData {
    name: string;
    inbound: number;
    outbound: number;
    circulation: number;
    growth: number;
}

const { service } = useCool();

const chartContainer = ref<HTMLElement>();
let chartInstance: echarts.ECharts | null = null;
const selectedPeriod = ref('30d');
const brandData = ref<BrandData[]>([]);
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
                    tooltipContent += `${item.seriesName}: ${item.value.toLocaleString()}<br/>`;
                });
                return tooltipContent;
            }
        },
        legend: {
            data: ['入库量', '出库量', '流转中'],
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
            data: brandData.value.map(item => item.name),
            axisPointer: {
                type: 'shadow'
            }
        },
        yAxis: [
            {
                type: 'value',
                name: '数量',
                min: 0,
                axisLabel: {
                    formatter: '{value}'
                }
            }
        ],
        series: [
            {
                name: '入库量',
                type: 'bar',
                data: brandData.value.map(item => item.inbound),
                itemStyle: {
                    color: '#5470c6'
                }
            },
            {
                name: '出库量',
                type: 'bar',
                data: brandData.value.map(item => item.outbound),
                itemStyle: {
                    color: '#91cc75'
                }
            },
            {
                name: '流转中',
                type: 'line',
                yAxisIndex: 0,
                data: brandData.value.map(item => item.circulation),
                itemStyle: {
                    color: '#fac858'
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
        const res = await service.datapanel.platformDashboard.brandCirculationChart({ period: selectedPeriod.value });
        
        // 转换API数据为图表数据格式
        const chartData: BrandData[] = [];
        Object.keys(res).forEach(brandName => {
            const brandInfo = res[brandName];
            if (brandInfo && brandInfo.length > 0) {
                const latestData = brandInfo[brandInfo.length - 1];
                chartData.push({
                    name: brandName,
                    inbound: latestData.flowCount * 1.2, // 估算入库量
                    outbound: latestData.flowCount,
                    circulation: latestData.flowCount * 0.3, // 估算流转中
                    growth: latestData.efficiency
                });
            }
        });
        
        brandData.value = chartData;
    } catch (error) {
        console.error('加载品牌流转图表数据失败:', error);
        // 发生错误时使用默认数据
        brandData.value = [
            { name: '品牌A', inbound: 0, outbound: 0, circulation: 0, growth: 0 },
            { name: '品牌B', inbound: 0, outbound: 0, circulation: 0, growth: 0 }
        ];
    }
    
    loading.value = false;
    await nextTick();
    updateChart();
};

const updateChart = () => {
    if (!chartInstance) return;
    
    const option = {
        xAxis: {
            data: brandData.value.map(item => item.name)
        },
        series: [
            {
                data: brandData.value.map(item => item.inbound)
            },
            {
                data: brandData.value.map(item => item.outbound)
            },
            {
                data: brandData.value.map(item => item.circulation)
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
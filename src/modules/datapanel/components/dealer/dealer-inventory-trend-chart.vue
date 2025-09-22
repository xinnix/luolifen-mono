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
                    <el-icon>
                        <refresh />
                    </el-icon>
                </el-button>
            </div>
        </div>
        <div class="platform-card__content">
            <div ref="chartContainer" class="chart-container"></div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, nextTick, watch } from 'vue';
import { Refresh } from '@element-plus/icons-vue';
import * as echarts from 'echarts';

interface TrendData {
    date: string;
    inventory: number;
    inbound: number;
    outbound: number;
}

// Props定义
const props = defineProps<{
    trendData?: any;
}>();

const chartContainer = ref<HTMLElement>();
let chartInstance: echarts.ECharts | null = null;
const selectedPeriod = ref('30d');
const chartTrendData = ref<TrendData[]>([]);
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
            formatter: function (params: any) {
                let tooltipContent = `${params[0].name}<br/>`;
                params.forEach((item: any) => {
                    tooltipContent += `${item.seriesName}: ${item.value}<br/>`;
                });
                return tooltipContent;
            }
        },
        legend: {
            data: ['库存量', '入库', '出库'],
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
            data: chartTrendData.value.map(item => item.date),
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
                data: chartTrendData.value.map(item => item.inventory),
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
                data: chartTrendData.value.map(item => item.inbound),
                itemStyle: {
                    color: '#91cc75'
                }
            },
            {
                name: '出库',
                type: 'bar',
                data: chartTrendData.value.map(item => item.outbound),
                itemStyle: {
                    color: '#fac858'
                }
            }
        ]
    };

    chartInstance.setOption(option);
};

const loadChartData = () => {
    const days = selectedPeriod.value === '7d' ? 7 : selectedPeriod.value === '30d' ? 30 : 90;
    
    if (props.trendData && props.trendData.length > 0) {
        // 根据选择的时间段过滤数据
        const filteredData = props.trendData.slice(-days);
        chartTrendData.value = filteredData.map(item => ({
            date: item.date.slice(5), // 去掉年份部分，保留MM-DD格式
            inventory: item.inventory,
            inbound: item.inbound,
            outbound: item.outbound
        }));
    } else {
        // 使用默认数据
        const mockData: any[] = [];
        const baseDate = new Date();

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date(baseDate);
            date.setDate(date.getDate() - i);
            const dateStr = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

            mockData.push({
                date: dateStr,
                inventory: Math.floor(Math.random() * 500) + 1500 + Math.sin(i * 0.1) * 200,
                inbound: Math.floor(Math.random() * 200) + 50,
                outbound: Math.floor(Math.random() * 180) + 40
            });
        }

        chartTrendData.value = mockData;
    }

    updateChart();
};

const updateChart = () => {
    if (!chartInstance) return;

    const option = {
        xAxis: {
            data: chartTrendData.value.map(item => item.date)
        },
        series: [
            {
                data: chartTrendData.value.map(item => item.inventory)
            },
            {
                data: chartTrendData.value.map(item => item.inbound)
            },
            {
                data: chartTrendData.value.map(item => item.outbound)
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

// 监听props变化，更新数据
watch(() => props.trendData, () => {
    loadChartData();
}, { immediate: true });

onMounted(() => {
    initChart();
    loadChartData();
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
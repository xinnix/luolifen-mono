<template>
    <div class="platform-card chart-card">
        <div class="platform-card__header">
            <h3 class="title">库存流转趋势</h3>
            <div class="extra">
                <el-select v-model="selectedPeriod" size="small" @change="onPeriodChange">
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

// 切换时间段时通知父组件按新的 days 重新拉取数据
const emit = defineEmits<{
    (e: 'period-change', days: number): void;
}>();

const chartContainer = ref<HTMLElement>();
let chartInstance: echarts.ECharts | null = null;
const selectedPeriod = ref('30d');
const chartTrendData = ref<TrendData[]>([]);
const loading = ref(false);

const periodToDays = (period: string) =>
    period === '7d' ? 7 : period === '30d' ? 30 : 90;

const onPeriodChange = () => {
    // 通知父组件重新请求对应区间的数据，数据返回后 watch 会触发图表更新
    emit('period-change', periodToDays(selectedPeriod.value));
};

const initChart = async () => {
    await nextTick();
    if (!chartContainer.value) return;

    chartInstance = echarts.init(chartContainer.value);

    const isEmpty = chartTrendData.value.length === 0;

    const option = {
        tooltip: isEmpty ? undefined : {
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
            data: isEmpty ? [] : ['库存量', '入库', '出库'],
            top: 10
        },
        grid: {
            left: '3%',
            right: '4%',
            bottom: '3%',
            top: '15%',
            containLabel: true
        },
        xAxis: isEmpty ? {
            type: 'category',
            data: [],
            axisLabel: { show: false },
            axisTick: { show: false },
            splitLine: { show: false },
        } : {
            type: 'category',
            data: chartTrendData.value.map(item => item.date),
            boundaryGap: false
        },
        yAxis: isEmpty ? {
            type: 'value',
            name: '数量',
            splitLine: { show: false },
            axisLabel: { show: false },
            axisTick: { show: false },
        } : [
            {
                type: 'value',
                name: '数量',
                position: 'left',
                axisLabel: {
                    formatter: '{value}'
                }
            }
        ],
        series: isEmpty ? [] : [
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
        ],
        graphic: isEmpty ? [
            {
                type: 'text',
                left: 'center',
                top: 'middle',
                style: {
                    text: '暂无数据',
                    fontSize: 14,
                    fill: '#999'
                }
            }
        ] : undefined
    };

    chartInstance.setOption(option);
};

const loadChartData = () => {
    if (props.trendData && props.trendData.length > 0) {
        // 父组件已按选中的时间段拉取对应区间的数据，这里直接渲染
        chartTrendData.value = props.trendData.map(item => ({
            date: item.date.slice(5), // 去掉年份部分，保留MM-DD格式
            inventory: item.inventory,
            inbound: item.inbound,
            outbound: item.outbound
        }));
    } else {
        chartTrendData.value = [];
    }

    updateChart();
};

const updateChart = () => {
    if (!chartInstance) return;

    const isEmpty = chartTrendData.value.length === 0;

    const option = {
        xAxis: isEmpty ? {
            data: [],
            axisLabel: { show: false },
            axisTick: { show: false },
            splitLine: { show: false },
        } : {
            data: chartTrendData.value.map(item => item.date),
            boundaryGap: false,
            axisLabel: { show: true },
            axisTick: { show: true },
            splitLine: { show: true },
        },
        yAxis: isEmpty ? {
            type: 'value',
            name: '数量',
            splitLine: { show: false },
            axisLabel: { show: false },
            axisTick: { show: false },
        } : [
            {
                type: 'value',
                name: '数量',
                position: 'left',
                axisLabel: { formatter: '{value}' }
            }
        ],
        series: isEmpty ? [] : [
            { data: chartTrendData.value.map(item => item.inventory) },
            { data: chartTrendData.value.map(item => item.inbound) },
            { data: chartTrendData.value.map(item => item.outbound) }
        ],
        graphic: isEmpty ? [
            {
                type: 'text',
                left: 'center',
                top: 'middle',
                style: { text: '暂无数据', fontSize: 14, fill: '#999' }
            }
        ] : undefined,
        legend: {
            data: isEmpty ? [] : ['库存量', '入库', '出库'],
            top: 10
        },
        tooltip: isEmpty ? { show: false } : undefined,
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
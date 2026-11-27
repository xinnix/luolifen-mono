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
                <el-button size="small" @click="onPeriodChange">
                    <el-icon>
                        <refresh />
                    </el-icon>
                </el-button>
            </div>
        </div>
        <div class="platform-card__content">
            <!-- 有数据时渲染图表 -->
            <v-chart
                v-if="!isEmpty"
                class="chart"
                :option="chartOption"
                autoresize
            />
            <!-- 无数据时用纯 DOM 占位，避免 ECharts graphic 合并导致"暂无数据"残留 -->
            <div v-else class="empty-state">暂无数据</div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue';
import { Refresh } from '@element-plus/icons-vue';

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

const selectedPeriod = ref('30d');

const periodToDays = (period: string) =>
    period === '7d' ? 7 : period === '30d' ? 30 : 90;

const onPeriodChange = () => {
    // 通知父组件重新请求对应区间的数据，数据返回后 props 变化会自动驱动图表更新
    emit('period-change', periodToDays(selectedPeriod.value));
};

// 将后端原始数据规整为图表所需结构（兼容字段缺失/类型异常）
const chartTrendData = computed<TrendData[]>(() => {
    const raw = props.trendData;
    if (!raw || !Array.isArray(raw) || raw.length === 0) return [];
    return raw.map(item => ({
        date: String(item?.date ?? '').slice(5), // 去掉年份部分，保留 MM-DD
        inventory: Number(item?.inventory) || 0,
        inbound: Number(item?.inbound) || 0,
        outbound: Number(item?.outbound) || 0,
    }));
});

const isEmpty = computed(() => chartTrendData.value.length === 0);

// 图表配置：纯计算属性，props 变化自动重渲染，无需手动 setOption
const chartOption = computed(() => {
    const data = chartTrendData.value;
    return {
        tooltip: {
            trigger: 'axis',
            axisPointer: {
                type: 'cross',
                crossStyle: { color: '#999' }
            },
            formatter(params: any) {
                let content = `${params[0].name}<br/>`;
                params.forEach((item: any) => {
                    content += `${item.seriesName}: ${item.value}<br/>`;
                });
                return content;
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
            data: data.map(item => item.date),
            boundaryGap: false
        },
        yAxis: {
            type: 'value',
            name: '数量',
            axisLabel: { formatter: '{value}' }
        },
        series: [
            {
                name: '库存量',
                type: 'line',
                data: data.map(item => item.inventory),
                itemStyle: { color: '#5470c6' },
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
                data: data.map(item => item.inbound),
                itemStyle: { color: '#91cc75' }
            },
            {
                name: '出库',
                type: 'bar',
                data: data.map(item => item.outbound),
                itemStyle: { color: '#fac858' }
            }
        ]
    };
});
</script>

<style lang="scss" scoped>
@import './_card-styles.scss';

.platform-card__content {
    width: 100%;
}

.chart {
    width: 100%;
    height: 350px;
}

.empty-state {
    width: 100%;
    height: 350px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #999;
    font-size: 14px;
}

.platform-card__header {
    .extra {
        display: flex;
        align-items: center;
        gap: 8px;
    }
}

@media (max-width: 768px) {
    .chart,
    .empty-state {
        height: 300px;
    }
}
</style>

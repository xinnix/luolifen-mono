<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">产品库存比例</h3>
            <div class="extra">
                <el-icon><pie-chart /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div ref="chartContainer" class="chart-container"></div>

            <div class="category-stats">
                <div v-for="category in chartCategoryData" :key="category.name" class="category-item">
                    <div class="category-info">
                        <div class="category-indicator" :style="{ backgroundColor: category.color }"></div>
                        <span class="category-name">{{ category.name }}</span>
                    </div>
                    <div class="category-data">
                        <div class="category-count">{{ category.count }}</div>
                        <div class="category-percentage">{{ (category.percentage).toFixed(2) }}%</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, nextTick, watch } from 'vue';
import { PieChart } from '@element-plus/icons-vue';
import * as echarts from 'echarts';

interface CategoryData {
    name: string;
    count: number;
    percentage: number;
    color: string;
}

// Props定义
const props = defineProps<{
    categoryData?: any;
}>();

const chartContainer = ref<HTMLElement>();
let chartInstance: echarts.ECharts | null = null;
const chartCategoryData = ref<CategoryData[]>([]);

const initChart = async () => {
    await nextTick();
    if (!chartContainer.value) return;

    chartInstance = echarts.init(chartContainer.value);

    const isEmpty = chartCategoryData.value.length === 0;

    const option = {
        tooltip: isEmpty ? { show: false } : {
            show: true,
            trigger: 'item',
            formatter: '{a} <br/>{b}: {c} ({d}%)'
        },
        series: isEmpty ? [] : [
            {
                name: '产品分类',
                type: 'pie',
                radius: ['30%', '70%'],
                center: ['50%', '50%'],
                data: chartCategoryData.value.map(item => ({
                    value: item.count,
                    name: item.name,
                    itemStyle: {
                        color: item.color
                    }
                })),
                emphasis: {
                    itemStyle: {
                        shadowBlur: 10,
                        shadowOffsetX: 0,
                        shadowColor: 'rgba(0, 0, 0, 0.5)'
                    }
                },
                labelLine: {
                    show: false
                },
                label: {
                    show: false
                }
            }
        ],
        graphic: isEmpty ? [
            {
                type: 'text',
                left: 'center',
                top: 'middle',
                silent: true,
                style: {
                    text: '暂无数据',
                    fontSize: 14,
                    fill: '#999'
                }
            }
        ] : []
    };

    chartInstance.setOption(option);
};

const loadData = () => {
    const colors = ['#5470c6', '#91cc75', '#fac858', '#ee6666'];

    if (props.categoryData && props.categoryData.length > 0) {
        // 使用props传递的数据
        chartCategoryData.value = props.categoryData.map((item, index) => ({
            name: item.name,
            count: item.value,
            percentage: item.percentage,
            color: colors[index % colors.length]
        }));
    } else {
        chartCategoryData.value = [];
    }

    updateChart();
};

const handleResize = () => {
    if (chartInstance) {
        chartInstance.resize();
    }
};

const updateChart = async () => {
    await nextTick();
    if (chartInstance) {
        const isEmpty = chartCategoryData.value.length === 0;

        // 当有数据时，先 clear 再 setOption 确保旧 graphic 被完全清除
        if (!isEmpty) {
            chartInstance.clear();
        }

        const option = {
            tooltip: isEmpty ? { show: false } : {
                show: true,
                trigger: 'item',
                formatter: '{a} <br/>{b}: {c} ({d}%)'
            },
            series: isEmpty ? [] : [
                {
                    name: '产品分类',
                    type: 'pie',
                    radius: ['30%', '70%'],
                    center: ['50%', '50%'],
                    data: chartCategoryData.value.map(item => ({
                        value: item.count,
                        name: item.name,
                        itemStyle: {
                            color: item.color
                        }
                    })),
                    emphasis: {
                        itemStyle: {
                            shadowBlur: 10,
                            shadowOffsetX: 0,
                            shadowColor: 'rgba(0, 0, 0, 0.5)'
                        }
                    },
                    labelLine: {
                        show: false
                    },
                    label: {
                        show: false
                    }
                }
            ],
            graphic: isEmpty ? [
                {
                    type: 'text',
                    left: 'center',
                    top: 'middle',
                    silent: true,
                    style: {
                        text: '暂无数据',
                        fontSize: 14,
                        fill: '#999'
                    }
                }
            ] : []
        };

        chartInstance.setOption(option, { replaceMerge: ['graphic'] });
    }
};

// 监听props变化，更新数据
watch(() => props.categoryData, () => {
    loadData();
}, { immediate: true });

onMounted(() => {
    initChart();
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
    height: 200px;
    margin-bottom: 16px;
}

.category-stats {
    .category-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;

        &:last-child {
            margin-bottom: 0;
        }

        .category-info {
            display: flex;
            align-items: center;
            gap: 8px;

            .category-indicator {
                width: 12px;
                height: 12px;
                border-radius: 50%;
            }

            .category-name {
                font-size: 13px;
                color: var(--el-text-color-primary);
            }
        }

        .category-data {
            text-align: right;

            .category-count {
                font-size: 14px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                margin-bottom: 2px;
            }

            .category-percentage {
                font-size: 11px;
                color: var(--el-text-color-regular);
            }
        }
    }
}

@media (max-width: 768px) {
    .chart-container {
        height: 180px;
    }
}
</style>
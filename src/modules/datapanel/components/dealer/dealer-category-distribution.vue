<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">产品分类分布</h3>
            <div class="extra">
                <el-icon><PieChart /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div ref="chartContainer" class="chart-container"></div>
            
            <div class="category-stats">
                <div 
                    v-for="category in categoryData" 
                    :key="category.name"
                    class="category-item"
                >
                    <div class="category-info">
                        <div class="category-indicator" :style="{ backgroundColor: category.color }"></div>
                        <span class="category-name">{{ category.name }}</span>
                    </div>
                    <div class="category-data">
                        <div class="category-count">{{ category.count }}</div>
                        <div class="category-percentage">{{ category.percentage }}%</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { PieChart } from '@element-plus/icons-vue';
import * as echarts from 'echarts';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface CategoryData {
    name: string;
    count: number;
    percentage: number;
    color: string;
}

const { service } = useCool();
const userStore = useUserStore();

const chartContainer = ref<HTMLElement>();
let chartInstance: echarts.ECharts | null = null;
const categoryData = ref<CategoryData[]>([]);

const initChart = async () => {
    await nextTick();
    if (!chartContainer.value) return;
    
    chartInstance = echarts.init(chartContainer.value);
    
    const option = {
        tooltip: {
            trigger: 'item',
            formatter: '{a} <br/>{b}: {c} ({d}%)'
        },
        series: [
            {
                name: '产品分类',
                type: 'pie',
                radius: ['30%', '70%'],
                center: ['50%', '50%'],
                data: categoryData.value.map(item => ({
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
        ]
    };
    
    chartInstance.setOption(option);
};

const loadData = async () => {
    try {
        const dealerId = userStore.info?.dealerId || 1;
        const res = await service.datapanel.dealerDashboard.categoryDistribution({ dealerId });
        
        const colors = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272'];
        
        categoryData.value = res.map((item, index) => ({
            name: item.name,
            count: item.value,
            percentage: item.percentage,
            color: colors[index % colors.length]
        }));
        
    } catch (error) {
        console.error('加载分类分布数据失败:', error);
        // 发生错误时使用默认数据
        categoryData.value = [];
    }
    
    await nextTick();
    initChart();
};

const handleResize = () => {
    if (chartInstance) {
        chartInstance.resize();
    }
};

onMounted(() => {
    loadData();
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
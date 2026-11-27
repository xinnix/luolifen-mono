<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">生产统计</h3>
            <div class="extra">
                <el-icon><trend-charts /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.totalProducts) }}</div>
                    <div class="metric-label">总产品数</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.productGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.totalCodes) }}</div>
                    <div class="metric-label">总产品码</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.codeGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.todayProduction) }}</div>
                    <div class="metric-label">今日新增</div>
                    <div class="metric-trend" :class="stats.todayGrowth >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.todayGrowth >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.todayGrowth) }}%
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { TrendCharts, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

interface ProductionStats {
    totalProducts: number;
    totalCodes: number;
    todayProduction: number;
    productGrowth: number;
    codeGrowth: number;
    todayGrowth: number;
}

const { service } = useCool();

const stats = ref<ProductionStats>({
    totalProducts: 0,
    totalCodes: 0,
    todayProduction: 0,
    productGrowth: 0,
    codeGrowth: 0,
    todayGrowth: 0
});

const formatNumber = (num: number): string => {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

const loadStats = async () => {
    try {
        const res = await service.datapanel.platformDashboard.productionStats();
        
        stats.value = {
            totalProducts: res.totalProducts,
            totalCodes: res.productCodes,
            todayProduction: res.dailyProduction,
            productGrowth: res.productionGrowth,
            codeGrowth: res.productionGrowth * 0.8, // 简单估算代码增长
            todayGrowth: res.capacityUtilization
        };
    } catch (error) {
        console.error('加载生产统计数据失败:', error);
        // 发生错误时使用默认数据
        stats.value = {
            totalProducts: 0,
            totalCodes: 0,
            todayProduction: 0,
            productGrowth: 0,
            codeGrowth: 0,
            todayGrowth: 0
        };
    }
};

onMounted(() => {
    loadStats();
});
</script>

<style lang="scss" scoped>
.metrics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 20px;
    
    .metric-item {
        text-align: center;
        
        .metric-value {
            font-size: 28px;
            font-weight: 700;
            color: var(--el-color-primary);
            margin-bottom: 4px;
        }
        
        .metric-label {
            font-size: 12px;
            color: var(--el-text-color-regular);
            margin-bottom: 8px;
        }
        
        .metric-trend {
            font-size: 11px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 2px;
            
            &.positive {
                color: var(--el-color-success);
            }
            
            &.negative {
                color: var(--el-color-danger);
            }
        }
    }
}

@media (max-width: 768px) {
    .metrics-grid {
        grid-template-columns: 1fr;
        gap: 16px;
        
        .metric-item {
            .metric-value {
                font-size: 24px;
            }
        }
    }
}
</style>
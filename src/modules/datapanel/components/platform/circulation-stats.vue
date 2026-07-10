<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">流转统计</h3>
            <div class="extra">
                <el-icon><connection /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.inCirculation) }}</div>
                    <div class="metric-label">流转中</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.circulationGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.totalTransfers) }}</div>
                    <div class="metric-label">总流转量</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.transferGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ stats.averageSpeed }}天</div>
                    <div class="metric-label">平均流转速度</div>
                    <div class="metric-trend" :class="stats.speedImprovement >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.speedImprovement >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.speedImprovement) }}%
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { Connection, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

interface CirculationStats {
    inCirculation: number;
    totalTransfers: number;
    averageSpeed: number;
    circulationGrowth: number;
    transferGrowth: number;
    speedImprovement: number;
}

const { service } = useCool();

const stats = ref<CirculationStats>({
    inCirculation: 0,
    totalTransfers: 0,
    averageSpeed: 0,
    circulationGrowth: 0,
    transferGrowth: 0,
    speedImprovement: 0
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
        const res = await service.datapanel.platformDashboard.circulationStats();
        
        stats.value = {
            inCirculation: res.circulationCount,
            totalTransfers: res.totalTransfers,
            averageSpeed: res.avgFlowSpeed,
            circulationGrowth: res.circulationTrend,
            transferGrowth: res.flowEfficiency,
            speedImprovement: res.flowEfficiency - 50 // 基于效率计算速度改进
        };
    } catch (error) {
        console.error('加载流转统计数据失败:', error);
        // 发生错误时使用默认数据
        stats.value = {
            inCirculation: 0,
            totalTransfers: 0,
            averageSpeed: 0,
            circulationGrowth: 0,
            transferGrowth: 0,
            speedImprovement: 0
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
            color: var(--el-color-success);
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
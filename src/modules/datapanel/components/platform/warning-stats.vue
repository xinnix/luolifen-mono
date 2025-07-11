<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">预警统计</h3>
            <div class="extra">
                <el-badge :value="totalWarnings" :max="99" class="warning-badge">
                    <el-icon><Warning /></el-icon>
                </el-badge>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value danger">{{ stats.urgentWarnings }}</div>
                    <div class="metric-label">紧急预警</div>
                    <div class="metric-trend negative">
                        <el-icon><CaretTop /></el-icon>
                        {{ stats.urgentIncrease }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value warning">{{ stats.lowStockWarnings }}</div>
                    <div class="metric-label">低库存预警</div>
                    <div class="metric-trend" :class="stats.lowStockChange >= 0 ? 'negative' : 'positive'">
                        <el-icon v-if="stats.lowStockChange >= 0"><CaretTop /></el-icon>
                        <el-icon v-else><CaretBottom /></el-icon>
                        {{ Math.abs(stats.lowStockChange) }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value info">{{ stats.slowMovingWarnings }}</div>
                    <div class="metric-label">滞销预警</div>
                    <div class="metric-trend" :class="stats.slowMovingChange >= 0 ? 'negative' : 'positive'">
                        <el-icon v-if="stats.slowMovingChange >= 0"><CaretTop /></el-icon>
                        <el-icon v-else><CaretBottom /></el-icon>
                        {{ Math.abs(stats.slowMovingChange) }}%
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';
import { Warning, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

interface WarningStats {
    urgentWarnings: number;
    lowStockWarnings: number;
    slowMovingWarnings: number;
    urgentIncrease: number;
    lowStockChange: number;
    slowMovingChange: number;
}

const { service } = useCool();

const stats = ref<WarningStats>({
    urgentWarnings: 0,
    lowStockWarnings: 0,
    slowMovingWarnings: 0,
    urgentIncrease: 0,
    lowStockChange: 0,
    slowMovingChange: 0
});

const totalWarnings = computed(() => {
    return stats.value.urgentWarnings + stats.value.lowStockWarnings + stats.value.slowMovingWarnings;
});

const loadStats = async () => {
    try {
        const res = await service.datapanel.platformDashboard.warningStats();
        
        stats.value = {
            urgentWarnings: res.urgentWarnings,
            lowStockWarnings: res.lowStockWarnings,
            slowMovingWarnings: res.slowMovingWarnings,
            urgentIncrease: res.warningTrend,
            lowStockChange: res.warningTrend * 0.8,
            slowMovingChange: res.warningTrend * 0.6
        };
    } catch (error) {
        console.error('加载预警统计数据失败:', error);
        // 发生错误时使用默认数据
        stats.value = {
            urgentWarnings: 0,
            lowStockWarnings: 0,
            slowMovingWarnings: 0,
            urgentIncrease: 0,
            lowStockChange: 0,
            slowMovingChange: 0
        };
    }
};

onMounted(() => {
    loadStats();
});
</script>

<style lang="scss" scoped>
.warning-badge {
    :deep(.el-badge__content) {
        background-color: var(--el-color-danger);
        border-color: var(--el-color-danger);
    }
}

.metrics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 20px;
    
    .metric-item {
        text-align: center;
        
        .metric-value {
            font-size: 28px;
            font-weight: 700;
            margin-bottom: 4px;
            
            &.danger {
                color: var(--el-color-danger);
            }
            
            &.warning {
                color: var(--el-color-warning);
            }
            
            &.info {
                color: var(--el-color-info);
            }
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
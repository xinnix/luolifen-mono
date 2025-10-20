<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">预警统计</h3>

        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value danger">{{ props.warningStats.crossAreaWarnings }}</div>
                    <div class="metric-label">窜货预警</div>
                    <div class="metric-trend negative">
                        <el-icon><caret-top /></el-icon>
                        {{ props.warningStats.crossAreaWarningChange }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value warning">{{ props.warningStats.lowStockWarnings }}</div>
                    <div class="metric-label">低库存预警</div>
                    <div class="metric-trend"
                        :class="props.warningStats.lowStockWarningChange >= 0 ? 'negative' : 'positive'">
                        <el-icon v-if="props.warningStats.lowStockWarningChange >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(props.warningStats.lowStockWarningChange) }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value info">{{ props.warningStats.slowMovingWarnings }}</div>
                    <div class="metric-label">滞销预警</div>
                    <div class="metric-trend"
                        :class="props.warningStats.slowMovingWarningChange >= 0 ? 'negative' : 'positive'">
                        <el-icon v-if="props.warningStats.slowMovingWarningChange >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(props.warningStats.slowMovingWarningChange) }}%
                    </div>
                </div>
            </div>

            <!-- 预警详情列表 -->
            <div class="warning-details">
                <warning-latest-list-content :warningList="props.warningStats.warningList" />
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';
import { Warning, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';
import WarningLatestListContent from './warning-latest-list-content.vue';

interface WarningStats {
    crossAreaWarnings: number;
    lowStockWarnings: number;
    slowMovingWarnings: number;
    crossAreaWarningChange: number;
    lowStockWarningChange: number;
    slowMovingWarningChange: number;
    warningList: [];
}

const props = defineProps({
    warningStats: {
        type: Object as () => WarningStats,
        default: () => ({
            crossAreaWarnings: 0,
            lowStockWarnings: 0,
            slowMovingWarnings: 0,
            crossAreaWarningChange: 0,
            lowStockWarningChange: 0,
            slowMovingWarningChange: 0
        })
    }
});



const totalWarnings = computed(() => {
    return props.warningStats.crossAreaWarnings + props.warningStats.lowStockWarnings + props.warningStats.slowMovingWarnings;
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
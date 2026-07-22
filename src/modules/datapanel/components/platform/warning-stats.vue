<template>
    <div class="platform-card metric-card warning-stats-card">
        <div class="platform-card__header">
            <h3 class="title">预警统计</h3>
        </div>
        <div class="platform-card__content">
            <div class="warning-layout">
                <!-- 左侧：三个指标纵向堆叠 -->
                <div class="warning-metrics">
                    <div class="metric-item metric-item--danger">
                        <div class="metric-icon"><el-icon :size="18"><warning-filled /></el-icon></div>
                        <div class="metric-body">
                            <div class="metric-top">
                                <span class="metric-value">{{ props.warningStats.crossAreaWarnings }}</span>
                                <span class="metric-label">窜货预警</span>
                            </div>
                            <div class="metric-trend" :class="props.warningStats.crossAreaWarningChange > 0 ? 'up' : 'down'">
                                <el-icon><caret-top v-if="props.warningStats.crossAreaWarningChange > 0" /><caret-bottom v-else /></el-icon>
                                {{ Math.abs(props.warningStats.crossAreaWarningChange) }}%
                            </div>
                        </div>
                    </div>
                    <div class="metric-item metric-item--warning">
                        <div class="metric-icon"><el-icon :size="18"><warning /></el-icon></div>
                        <div class="metric-body">
                            <div class="metric-top">
                                <span class="metric-value">{{ props.warningStats.lowStockWarnings }}</span>
                                <span class="metric-label">低库存预警</span>
                            </div>
                            <div class="metric-trend" :class="props.warningStats.lowStockWarningChange > 0 ? 'up' : 'down'">
                                <el-icon><caret-top v-if="props.warningStats.lowStockWarningChange > 0" /><caret-bottom v-else /></el-icon>
                                {{ Math.abs(props.warningStats.lowStockWarningChange) }}%
                            </div>
                        </div>
                    </div>
                    <div class="metric-item metric-item--info">
                        <div class="metric-icon"><el-icon :size="18"><info-filled /></el-icon></div>
                        <div class="metric-body">
                            <div class="metric-top">
                                <span class="metric-value">{{ props.warningStats.slowMovingWarnings }}</span>
                                <span class="metric-label">滞销预警</span>
                            </div>
                            <div class="metric-trend" :class="props.warningStats.slowMovingWarningChange > 0 ? 'up' : 'down'">
                                <el-icon><caret-top v-if="props.warningStats.slowMovingWarningChange > 0" /><caret-bottom v-else /></el-icon>
                                {{ Math.abs(props.warningStats.slowMovingWarningChange) }}%
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 右侧：预警列表 -->
                <div class="warning-list-area">
                    <warning-latest-list-content :warningList="props.warningStats.warningList" />
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue';
import { WarningFilled, Warning, InfoFilled, CaretTop, CaretBottom } from '@element-plus/icons-vue';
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
            crossAreaWarnings: 0, lowStockWarnings: 0, slowMovingWarnings: 0,
            crossAreaWarningChange: 0, lowStockWarningChange: 0, slowMovingWarningChange: 0,
        }),
    },
});
</script>

<style lang="scss" scoped>
.warning-stats-card {
    background: var(--el-bg-color);
    border-radius: 14px;
    border: 1px solid var(--el-border-color-extra-light);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
    transition: box-shadow 0.25s ease;
    height: 100%;

    &:hover { box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08); }

    :deep(.el-card__body) { padding: 0; }

    .platform-card__header {
        padding: 14px 16px 0;
        .title {
            font-size: 15px; font-weight: 600; color: var(--el-text-color-primary);
            margin: 0; padding-bottom: 12px;
            border-bottom: 1px solid var(--el-border-color-extra-light);
        }
    }

    .platform-card__content { padding: 12px 16px 14px; }

    .warning-layout {
        display: flex;
        gap: 16px;
    }

    // 左侧三指标
    .warning-metrics {
        flex: 0 0 180px;
        display: flex;
        flex-direction: column;
        gap: 8px;

        .metric-item {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            border-radius: 10px;
            transition: all 0.2s;

            &:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08); }

            .metric-icon {
                width: 32px; height: 32px; border-radius: 8px;
                display: flex; align-items: center; justify-content: center;
                flex-shrink: 0;
            }

            .metric-body {
                flex: 1; min-width: 0;

                .metric-top {
                    display: flex; align-items: baseline; gap: 8px;

                    .metric-value { font-size: 18px; font-weight: 700; line-height: 1.3; }
                    .metric-label { font-size: 12px; color: var(--el-text-color-secondary); }
                }

                .metric-trend {
                    font-size: 10px; display: inline-flex; align-items: center; gap: 2px;
                    .el-icon { font-size: 10px; }
                    &.up { color: var(--el-color-danger); }
                    &.down { color: var(--el-color-success); }
                }
            }
        }

        .metric-item--danger {
            background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
            .metric-icon { background: var(--el-color-danger); color: #fff; }
            .metric-value { color: var(--el-color-danger); }
        }

        .metric-item--warning {
            background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
            .metric-icon { background: var(--el-color-warning); color: #fff; }
            .metric-value { color: var(--el-color-warning); }
        }

        .metric-item--info {
            background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
            .metric-icon { background: var(--el-color-primary); color: #fff; }
            .metric-value { color: var(--el-color-primary); }
        }
    }

    // 右侧列表区
    .warning-list-area {
        flex: 1;
        min-width: 0;
        border-left: 1px solid var(--el-border-color-extra-light);
        padding-left: 16px;
    }
}
</style>

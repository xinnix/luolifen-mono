<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">进出库统计</h3>
            <div class="extra">
                <el-icon>
                    <operation />
                </el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value in">{{ stats.todayInbound }}</div>
                    <div class="metric-label">当月入库</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.inboundGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value out">{{ stats.todayOutbound }}</div>
                    <div class="metric-label">当月出库</div>
                    <div class="metric-trend" :class="stats.outboundGrowth >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.outboundGrowth >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.outboundGrowth) }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.monthlyTotal) }}</div>
                    <div class="metric-label">当月流转</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.monthlyGrowth }}%
                    </div>
                </div>
            </div>

            <!-- 进出库比例 -->
            <div class="flow-ratio">
                <div class="ratio-item">
                    <div class="ratio-header">
                        <span class="ratio-label">入库占比</span>
                        <span class="ratio-value">{{ stats.inboundRatio }}%</span>
                    </div>
                    <div class="ratio-bar">
                        <div class="ratio-fill inbound" :style="{ width: `${stats.inboundRatio}%` }"></div>
                    </div>
                </div>
                <div class="ratio-item">
                    <div class="ratio-header">
                        <span class="ratio-label">出库占比</span>
                        <span class="ratio-value">{{ stats.outboundRatio }}%</span>
                    </div>
                    <div class="ratio-bar">
                        <div class="ratio-fill outbound" :style="{ width: `${stats.outboundRatio}%` }"></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
import { Operation, CaretTop, CaretBottom } from '@element-plus/icons-vue';

interface FlowStats {
    todayInbound: number;
    todayOutbound: number;
    monthlyTotal: number;
    inboundGrowth: number;
    outboundGrowth: number;
    monthlyGrowth: number;
    inboundRatio: number;
    outboundRatio: number;
}

// Props定义
const props = defineProps<{
    flowData?: any;
}>();

const stats = ref<FlowStats>({
    todayInbound: 0,
    todayOutbound: 0,
    monthlyTotal: 0,
    inboundGrowth: 0,
    outboundGrowth: 0,
    monthlyGrowth: 0,
    inboundRatio: 0,
    outboundRatio: 0
});

const formatNumber = (num: number): string => {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

// 监听props变化，更新数据
watch(() => props.flowData, (newData) => {
    if (newData) {
        stats.value = {
            todayInbound: newData.dailyInbound,
            todayOutbound: newData.dailyOutbound,
            monthlyTotal: newData.monthlyInbound + newData.monthlyOutbound,
            inboundGrowth: newData.trends?.inboundGrowth || 0,
            outboundGrowth: newData.trends?.outboundGrowth || 0,
            monthlyGrowth: ((newData.monthlyInbound + newData.monthlyOutbound) / (newData.monthlyInbound + newData.monthlyOutbound - (newData.dailyInbound + newData.dailyOutbound)) - 1) * 100,
            inboundRatio: newData.inboundRatio,
            outboundRatio: newData.outboundRatio
        };
    } else {
        // 使用默认数据
        stats.value = {
            todayInbound: 189,
            todayOutbound: 167,
            monthlyTotal: 10310,
            inboundGrowth: 12.8,
            outboundGrowth: 9.6,
            monthlyGrowth: 8.7,
            inboundRatio: 55.2,
            outboundRatio: 44.8
        };
    }
}, { immediate: true });
</script>

<style lang="scss" scoped>
@import './_card-styles.scss';

.metrics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 16px;
    margin-bottom: 20px;

    .metric-item {
        text-align: center;

        .metric-value {
            font-size: 24px;
            font-weight: 700;
            margin-bottom: 4px;

            &.in {
                color: var(--el-color-success);
            }

            &.out {
                color: var(--el-color-warning);
            }
        }

        .metric-label {
            font-size: 12px;
            color: var(--el-text-color-regular);
            margin-bottom: 6px;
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

.flow-ratio {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);

    .ratio-item {
        margin-bottom: 16px;

        &:last-child {
            margin-bottom: 0;
        }

        .ratio-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;

            .ratio-label {
                font-size: 13px;
                color: var(--el-text-color-regular);
            }

            .ratio-value {
                font-size: 13px;
                font-weight: 600;
                color: var(--el-text-color-primary);
            }
        }

        .ratio-bar {
            height: 6px;
            background: var(--el-fill-color-light);
            border-radius: 3px;
            overflow: hidden;

            .ratio-fill {
                height: 100%;
                border-radius: 3px;
                transition: width 0.3s ease;

                &.inbound {
                    background: linear-gradient(90deg, var(--el-color-success-light-3), var(--el-color-success));
                }

                &.outbound {
                    background: linear-gradient(90deg, var(--el-color-warning-light-3), var(--el-color-warning));
                }
            }
        }
    }
}

@media (max-width: 768px) {
    .metrics-grid {
        grid-template-columns: 1fr;
        gap: 12px;

        .metric-item {
            .metric-value {
                font-size: 20px;
            }
        }
    }
}
</style>
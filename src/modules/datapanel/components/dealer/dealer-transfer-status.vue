<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">当前转运状态</h3>
            <div class="extra">
                <el-badge :value="stats.pendingTransfers" type="warning">
                    <el-icon>
                        <van />
                    </el-icon>
                </el-badge>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item inflow">
                    <div class="metric-value">{{ stats.normalInflow }}</div>
                    <div class="metric-label">正常流入中</div>
                    <div class="metric-trend warning">
                        <el-icon>
                            <loading />
                        </el-icon>
                        {{ stats.transitTime }}小时
                    </div>
                </div>
                <div class="metric-item inflow">
                    <div class="metric-value">{{ stats.returnInflow }}</div>
                    <div class="metric-label">退货流入中</div>
                    <div class="metric-trend warning">
                        <el-icon>
                            <loading />
                        </el-icon>
                        {{ stats.transitTime }}小时
                    </div>
                </div>
                <div class="metric-item outflow">
                    <div class="metric-value">{{ stats.outflow }}</div>
                    <div class="metric-label">流出转运中</div>
                    <div class="metric-trend warning">
                        <el-icon>
                            <loading />
                        </el-icon>
                        {{ stats.transitTime }}小时
                    </div>
                </div>
            </div>


            <!-- 待处理转运单列表 -->
            <div class="pending-transfers">
                <h4 class="section-title">待入库</h4>
                <div class="transfer-list">
                    <div v-for="transfer in pendingTransfers.slice(0, 3)" :key="transfer.id" class="transfer-item"
                        :class="transfer.type">
                        <span class="transfer-id">{{ transfer.id }}</span>
                        <span class="transfer-type" :class="transfer.type">
                            {{ transfer.type === 'return' ? '退货' : '正常' }}
                        </span>
                        <span class="from-dealer">{{ transfer.fromDealer }}</span>
                        <span class="ship-date">{{ transfer.shipDate }}</span>
                        <span class="days-ago">{{ transfer.daysAgo }}天前</span>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
import { Van, Loading, CaretTop, CaretBottom } from '@element-plus/icons-vue';

interface TransferStats {
    normalInflow: number;
    returnInflow: number;
    outflow: number;
    transitTime: number;
    pendingTransfers: number;
    pendingShipment: number;
    arrived: number;
    delayed: number;
}

interface PendingTransfer {
    id: string;
    fromDealer: string;
    shipDate: string;
    daysAgo: number;
    type: 'normal' | 'return';
    status: string;
}

// Props定义
const props = defineProps<{
    transferData?: any;
}>();

const stats = ref<TransferStats>({
    normalInflow: 0,
    returnInflow: 0,
    outflow: 0,
    transitTime: 0,
    pendingTransfers: 0,
    pendingShipment: 0,
    arrived: 0,
    delayed: 0
});

const pendingTransfers = ref<PendingTransfer[]>([]);

// 监听props变化，更新数据
watch(() => props.transferData, (newData) => {
    if (newData) {
        const totalInflow = newData.inTransit + newData.arrived;
        stats.value = {
            normalInflow: Math.floor(totalInflow * 0.75),
            returnInflow: Math.floor(totalInflow * 0.25),
            outflow: newData.completed,
            transitTime: newData.avgTime,
            pendingTransfers: newData.pending,
            pendingShipment: newData.pending,
            arrived: newData.arrived,
            delayed: newData.delayed
        };

        // 设置待处理转运单数据
        pendingTransfers.value = newData.pendingTransfers?.map(transfer => ({
            id: transfer.transferOrderId,
            fromDealer: transfer.fromDealerName,
            shipDate: transfer.estimatedArrival ? new Date(transfer.estimatedArrival).toISOString().split('T')[0] : '2024-01-15',
            daysAgo: transfer.estimatedArrival ? Math.floor((new Date().getTime() - new Date(transfer.estimatedArrival).getTime()) / (1000 * 60 * 60 * 24)) : 1,
            type: transfer.priority === 'high' ? 'return' : 'normal',
            status: '运输中'
        })) || [];
    } else {
        // 使用默认数据
        stats.value = {
            normalInflow: 28,
            returnInflow: 10,
            outflow: 24,
            transitTime: 2.8,
            pendingTransfers: 31,
            pendingShipment: 31,
            arrived: 156,
            delayed: 12
        };

        pendingTransfers.value = [
            {
                id: 'TR1756794125507628',
                fromDealer: '深圳护肤品专卖',
                shipDate: '2024-01-13',
                daysAgo: 5,
                type: 'return',
                status: '运输中'
            },
            {
                id: 'TR1756794125507628',
                fromDealer: '北京丽人化妆品店',
                shipDate: '2024-01-14',
                daysAgo: 4,
                type: 'return',
                status: '运输中'
            },
            {
                id: 'TR1756794125507628',
                fromDealer: '上海美妆专营店',
                shipDate: '2024-01-15',
                daysAgo: 3,
                type: 'normal',
                status: '运输中'
            }
        ];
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
        padding: 12px;
        border-radius: 8px;
        transition: all 0.3s ease;

        &.inflow {
            background: linear-gradient(135deg, rgba(64, 158, 255, 0.1), rgba(64, 158, 255, 0.05));
            border: 1px solid rgba(64, 158, 255, 0.2);

            .metric-value {
                color: var(--el-color-primary);
            }
        }

        &.outflow {
            background: linear-gradient(135deg, rgba(245, 108, 108, 0.1), rgba(245, 108, 108, 0.05));
            border: 1px solid rgba(245, 108, 108, 0.2);

            .metric-value {
                color: var(--el-color-danger);
            }
        }

        .metric-value {
            font-size: 24px;
            font-weight: 700;
            margin-bottom: 4px;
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

            &.warning {
                color: var(--el-color-warning);
            }
        }
    }
}

.transfer-status {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);

    .status-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;

        &:last-child {
            margin-bottom: 0;
        }

        .status-info {
            display: flex;
            align-items: center;

            .status-indicator {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                margin-right: 8px;

                &.pending {
                    background: var(--el-color-info);
                }

                &.transit {
                    background: var(--el-color-warning);
                    animation: pulse 2s infinite;
                }

                &.arrived {
                    background: var(--el-color-success);
                }

                &.delay {
                    background: var(--el-color-danger);
                }
            }

            .status-label {
                font-size: 13px;
                color: var(--el-text-color-regular);
            }
        }

        .status-count {
            font-size: 14px;
            font-weight: 600;
            color: var(--el-text-color-primary);
        }
    }
}

@keyframes pulse {
    0% {
        transform: scale(1);
        opacity: 1;
    }

    50% {
        transform: scale(1.2);
        opacity: 0.7;
    }

    100% {
        transform: scale(1);
        opacity: 1;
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

.pending-transfers {
    margin-top: 20px;

    .section-title {
        font-size: 14px;
        font-weight: 600;
        color: var(--el-text-color-primary);
        margin-bottom: 12px;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--el-border-color-lighter);
    }

    .transfer-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .transfer-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 8px 12px;
        background: var(--el-bg-color-page);
        border-radius: 4px;
        border: 1px solid var(--el-border-color-lighter);
        transition: all 0.3s ease;
        font-size: 12px;

        &:hover {
            background: var(--el-bg-color);
            border-color: var(--el-border-color);
        }

        &.normal {
            border-left: 3px solid var(--el-color-primary);
        }

        &.return {
            border-left: 3px solid var(--el-color-warning);
        }

        .transfer-id {
            font-weight: 600;
            color: var(--el-text-color-primary);
            min-width: 50px;
        }

        .transfer-type {
            padding: 2px 6px;
            border-radius: 4px;
            font-size: 10px;
            font-weight: 500;
            min-width: 32px;
            text-align: center;

            &.normal {
                background: rgba(64, 158, 255, 0.1);
                color: var(--el-color-primary);
            }

            &.return {
                background: rgba(230, 162, 60, 0.1);
                color: var(--el-color-warning);
            }
        }

        .from-dealer {
            flex: 1;
            color: var(--el-text-color-primary);
            font-weight: 500;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .ship-date {
            color: var(--el-text-color-regular);
            min-width: 80px;
        }

        .days-ago {
            font-weight: 600;
            color: var(--el-text-color-primary);
            min-width: 50px;
            text-align: right;
        }
    }
}
</style>
<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">实时转运</h3>
            <div class="extra">
                <el-icon>
                    <van />
                </el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item inflow">
                    <div class="metric-value">{{ stats.transferInCount }}</div>
                    <div class="metric-label">流入中</div>
                    <div class="metric-trend warning">
                        <el-icon>
                            <loading />
                        </el-icon>
                        平均处理时长：{{ stats.avgTransitInTime.toFixed(1) }}天
                    </div>
                </div>

                <div class="metric-item outflow">
                    <div class="metric-value">{{ stats.transferOutCount }}</div>
                    <div class="metric-label">流出中</div>
                    <div class="metric-trend warning">
                        <el-icon>
                            <loading />
                        </el-icon>
                        平均处理时长：{{ stats.avgTransitOutTime.toFixed(1) }}天
                    </div>
                </div>
            </div>


            <!-- 待处理转运单列表 -->
            <div class="pending-transfers">
                <h4 class="section-title">待处理</h4>
                <div class="transfer-list" v-if="stats.pendingTransfers.length > 0">
                    <div
v-for="transfer in pendingTransfers.slice(0, 5)" :key="transfer.transferOrderNumber"
                        class="transfer-item" :class="transferTypeKey(transfer.type)">
                        <span class="transfer-id">{{ transfer.transferOrderNumber }}</span>
                        <span class="transfer-type" :class="transferTypeKey(transfer.type)">
                            {{ transferTypeLabel(transfer.type) }}
                        </span>
                        <span class="from-dealer">{{ transfer.fromDealerName }}</span>
                        <span class="ship-date">{{ transfer.transferStartTime }}</span>
                        <span class="days-ago">{{ timeFromDate(transfer.transferStartTime) }}</span>
                    </div>
                </div>
                <div v-else>
                    <p class="no-pending">暂无待处理转运单</p>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
import { Van, Loading, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime'
dayjs.extend(relativeTime)
interface TransferStats {
    transferInCount: number,
    transferOutCount: number,
    avgTransitInTime: number,
    avgTransitOutTime: number,
    pendingTransfers: PendingTransfer[],
}

interface PendingTransfer {
    transferOrderNumber: string;
    fromDealerName: string;
    transferStartTime: string;
    type: number;
    status: number;
}

// Props定义
const props = defineProps<{
    transferData?: any;
}>();

const stats = ref<TransferStats>({
    transferInCount: 0,
    transferOutCount: 0,
    avgTransitInTime: 0,
    avgTransitOutTime: 0,
    pendingTransfers: [],
});
function timeFromDate(date: string) {
    return dayjs(date).fromNow()
}
// 流转类型：0-正常 1-退货 2-调拨（与 InventoryTransferEntity.type 枚举一致）
const TRANSFER_TYPE: Record<number, { label: string; key: string }> = {
    0: { label: '正常', key: 'normal' },
    1: { label: '退货', key: 'return' },
    2: { label: '调拨', key: 'allocation' },
};
function transferTypeLabel(type: number) {
    return TRANSFER_TYPE[type]?.label || '正常';
}
function transferTypeKey(type: number) {
    return TRANSFER_TYPE[type]?.key || 'normal';
}
const pendingTransfers = ref<PendingTransfer[]>([]);

// 监听props变化，更新数据
watch(() => props.transferData, (newData) => {
    if (newData) {
        stats.value = {
            transferInCount: newData.transferInCount || 0,
            transferOutCount: newData.transferOutCount || 0,
            avgTransitInTime: newData.avgTransitInTime || 0,
            avgTransitOutTime: newData.avgTransitOutTime || 0,
            pendingTransfers: newData.pendingTransfers || [],
        };

        // 设置待处理转运单数据
        pendingTransfers.value = newData.pendingTransfers || [];
    } else {
        // 使用默认数据
        stats.value = {
            transferInCount: 38,
            transferOutCount: 24,
            avgTransitInTime: 2.8,
            avgTransitOutTime: 3.2,
            pendingTransfers: [],
        };

        pendingTransfers.value = [
            {
                transferOrderNumber: 'TR1756794125507628',
                fromDealerName: '深圳护肤品专卖',
                transferStartTime: '2024-01-13',
                type: 2, // 退货
                status: 1
            },
            {
                transferOrderNumber: 'TR1756794125507629',
                fromDealerName: '北京丽人化妆品店',
                transferStartTime: '2024-01-14',
                type: 2, // 退货
                status: 1
            },
            {
                transferOrderNumber: 'TR1756794125507630',
                fromDealerName: '上海美妆专营店',
                transferStartTime: '2024-01-15',
                type: 1, // 正常
                status: 1
            },
            {
                transferOrderNumber: 'TR1756794125507631',
                fromDealerName: '上海美妆专营店',
                transferStartTime: '2024-01-15',
                type: 1, // 正常
                status: 1
            },
            {
                transferOrderNumber: 'TR1756794125507632',
                fromDealerName: '上海美妆专营店',
                transferStartTime: '2024-01-15',
                type: 1, // 正常
                status: 1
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

        &.allocation {
            border-left: 3px solid var(--el-color-info);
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

            &.allocation {
                background: rgba(144, 147, 153, 0.1);
                color: var(--el-color-info);
            }
        }

        .from-dealer {
            flex: 1;
            min-width: 0;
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

    .no-pending {
        color: var(--el-text-color-regular);
        font-size: 12px;
        text-align: center;
        padding: 12px 0;
    }

    // 极窄屏下待处理流转单行信息自动换行压缩，避免横向溢出
    @media (max-width: 480px) {
        .transfer-item {
            flex-wrap: wrap;
            row-gap: 4px;

            .ship-date {
                display: none;
            }
        }
    }
}
</style>
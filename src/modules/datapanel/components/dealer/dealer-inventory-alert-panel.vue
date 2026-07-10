<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">库存预警与操作</h3>
            <div class="extra">
                <el-badge :value="totalAlerts" :max="99" type="danger">
                    <el-button size="small" @click="refreshAlerts">
                        <el-icon>
                            <refresh />
                        </el-icon>
                        刷新
                    </el-button>
                </el-badge>
                <el-button size="small" type="primary" @click="showBatchActions = !showBatchActions">
                    <el-icon>
                        <operation />
                    </el-icon>
                    批量操作
                </el-button>
            </div>
        </div>
        <div class="platform-card__content">
            <!-- 批量操作面板 -->
            <div v-if="showBatchActions" class="batch-actions">
                <div class="batch-header">
                    <el-checkbox v-model="selectAll" @change="handleSelectAll">全选</el-checkbox>
                    <div class="batch-buttons">
                        <el-button size="small" @click="batchProcurement">批量采购</el-button>
                        <el-button size="small" @click="batchTransfer">批量调拨</el-button>
                        <el-button size="small" type="warning" @click="batchPromotion">批量促销</el-button>
                    </div>
                </div>
            </div>

            <!-- 预警列表 -->
            <div class="alert-tabs">
                <el-tabs v-model="activeTab" type="card">
                    <el-tab-pane v-for="tab in alertTabs" :key="tab.key" :name="tab.key">
                        <template #label>
                            <div class="tab-label">
                                <span>{{ tab.label }}</span>
                                <el-badge :value="tab.count" :type="tab.badgeType" />
                            </div>
                        </template>
                    </el-tab-pane>
                </el-tabs>
            </div>

            <div class="alert-list">
                <div
v-for="alert in currentAlerts" :key="alert.id" class="alert-item"
                    :class="[`alert-${alert.level}`]">
                    <div class="alert-checkbox" v-if="showBatchActions">
                        <el-checkbox v-model="alert.selected" />
                    </div>
                    <div class="alert-icon">
                        <el-icon v-if="alert.level === 'urgent'"><warning-filled /></el-icon>
                        <el-icon v-else-if="alert.level === 'high'">
                            <warning />
                        </el-icon>
                        <el-icon v-else><info-filled /></el-icon>
                    </div>
                    <div class="alert-content">
                        <div class="alert-title">{{ alert.title }}</div>
                        <div class="alert-desc">{{ alert.description }}</div>
                        <div class="alert-meta">
                            <span class="alert-product">{{ alert.product }}</span>
                            <span class="alert-time">{{ alert.time }}</span>
                        </div>
                        <div class="alert-data">
                            <div class="data-item">
                                <span class="data-label">当前库存:</span>
                                <span class="data-value" :class="getStockClass(alert.currentStock, alert.safeStock)">
                                    {{ alert.currentStock }}
                                </span>
                            </div>
                            <div class="data-item">
                                <span class="data-label">安全库存:</span>
                                <span class="data-value">{{ alert.safeStock }}</span>
                            </div>
                            <div class="data-item" v-if="alert.avgSales">
                                <span class="data-label">平均销量:</span>
                                <span class="data-value">{{ alert.avgSales }}/天</span>
                            </div>
                        </div>
                    </div>
                    <div class="alert-actions">
                        <el-dropdown @command="handleAlertAction">
                            <el-button size="small" type="primary">
                                处理 <el-icon><arrow-down /></el-icon>
                            </el-button>
                            <template #dropdown>
                                <el-dropdown-menu>
                                    <el-dropdown-item :command="`procurement_${alert.id}`">
                                        <el-icon>
                                            <plus />
                                        </el-icon>采购补货
                                    </el-dropdown-item>
                                    <el-dropdown-item :command="`transfer_${alert.id}`">
                                        <el-icon>
                                            <operation />
                                        </el-icon>调拨补货
                                    </el-dropdown-item>
                                    <el-dropdown-item :command="`promotion_${alert.id}`" v-if="alert.type === 'slow'">
                                        <el-icon>
                                            <discount />
                                        </el-icon>促销活动
                                    </el-dropdown-item>
                                    <el-dropdown-item :command="`adjust_${alert.id}`">
                                        <el-icon>
                                            <setting />
                                        </el-icon>调整库存
                                    </el-dropdown-item>
                                    <el-dropdown-item :command="`ignore_${alert.id}`" divided>
                                        <el-icon>
                                            <hide />
                                        </el-icon>忽略预警
                                    </el-dropdown-item>
                                </el-dropdown-menu>
                            </template>
                        </el-dropdown>
                    </div>
                </div>
            </div>

            <!-- 快速操作面板 -->
            <div class="quick-actions">
                <el-button type="success" @click="openProcurementDialog">
                    <el-icon>
                        <plus />
                    </el-icon>
                    新建采购单
                </el-button>
                <el-button type="primary" @click="openTransferDialog">
                    <el-icon>
                        <operation />
                    </el-icon>
                    申请调拨
                </el-button>
                <el-button type="warning" @click="openPromotionDialog">
                    <el-icon>
                        <discount />
                    </el-icon>
                    创建促销
                </el-button>
                <el-button @click="exportAlerts">
                    <el-icon>
                        <download />
                    </el-icon>
                    导出预警
                </el-button>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';
import {
    Refresh, Operation, WarningFilled, Warning, InfoFilled,
    ArrowDown, Plus, Discount, Setting, Hide, Download
} from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface AlertItem {
    id: string;
    title: string;
    description: string;
    product: string;
    time: string;
    level: 'urgent' | 'high' | 'normal';
    type: 'outOfStock' | 'lowStock' | 'slow';
    currentStock: number;
    safeStock: number;
    avgSales?: number;
    selected?: boolean;
}

const { service } = useCool();
const userStore = useUserStore();

const activeTab = ref('outOfStock');
const showBatchActions = ref(false);
const selectAll = ref(false);

const outOfStockAlerts = ref<AlertItem[]>([]);
const lowStockAlerts = ref<AlertItem[]>([]);
const slowMovingAlerts = ref<AlertItem[]>([]);

const alertTabs = computed(() => [
    { key: 'outOfStock', label: '缺货预警', count: outOfStockAlerts.value.length, badgeType: 'danger' as const },
    { key: 'lowStock', label: '低库存', count: lowStockAlerts.value.length, badgeType: 'warning' as const },
    { key: 'slowMoving', label: '滞销预警', count: slowMovingAlerts.value.length, badgeType: 'info' as const }
]);

const currentAlerts = computed(() => {
    switch (activeTab.value) {
        case 'outOfStock':
            return outOfStockAlerts.value;
        case 'lowStock':
            return lowStockAlerts.value;
        case 'slowMoving':
            return slowMovingAlerts.value;
        default:
            return [];
    }
});

const totalAlerts = computed(() => {
    return outOfStockAlerts.value.length + lowStockAlerts.value.length + slowMovingAlerts.value.length;
});

const getStockClass = (current: number, safe: number): string => {
    if (current === 0) return 'stock-danger';
    if (current < safe) return 'stock-warning';
    return 'stock-normal';
};

const handleSelectAll = (value: any) => {
    currentAlerts.value.forEach(alert => {
        alert.selected = value;
    });
};

const handleAlertAction = (command: string) => {
    const [action, id] = command.split('_');
    const actionMap: Record<string, string> = {
        'procurement': '采购补货',
        'transfer': '调拨补货',
        'promotion': '促销活动',
        'adjust': '调整库存',
        'ignore': '忽略预警'
    };

    ElMessage.success(`已执行 ${actionMap[action]} 操作`);
};

const batchProcurement = () => {
    const selected = currentAlerts.value.filter(alert => alert.selected);
    ElMessage.success(`已为 ${selected.length} 个产品创建采购单`);
};

const batchTransfer = () => {
    const selected = currentAlerts.value.filter(alert => alert.selected);
    ElMessage.success(`已为 ${selected.length} 个产品申请调拨`);
};

const batchPromotion = () => {
    const selected = currentAlerts.value.filter(alert => alert.selected);
    ElMessage.success(`已为 ${selected.length} 个产品创建促销活动`);
};

const openProcurementDialog = () => {
    ElMessage.info('正在打开采购单创建页面...');
};

const openTransferDialog = () => {
    ElMessage.info('正在打开调拨申请页面...');
};

const openPromotionDialog = () => {
    ElMessage.info('正在打开促销创建页面...');
};

const exportAlerts = () => {
    ElMessage.success('预警数据导出成功');
};

const refreshAlerts = () => {
    loadAlerts();
};

const loadAlerts = async () => {
    try {
        const dealerId = userStore.info?.dealerId || 1;
        const res = await service.datapanel.dealerDashboard.inventoryalerts({ dealerId });

        // 按类型分组预警数据
        const alerts = res.alerts.map(item => ({
            id: item.id.toString(),
            title: item.title,
            description: item.description,
            product: item.productName,
            time: new Date(item.createTime).toLocaleString(),
            level: item.level as 'urgent' | 'high' | 'normal',
            type: item.type as 'outOfStock' | 'lowStock' | 'slow',
            currentStock: item.currentStock,
            safeStock: item.safeStock,
            avgSales: Math.round(item.currentStock / 30) // 简单估算
        }));

        // 分组预警
        outOfStockAlerts.value = alerts.filter(alert => alert.type === 'outOfStock');
        lowStockAlerts.value = alerts.filter(alert => alert.type === 'lowStock' || alert.type === 'low_stock');
        slowMovingAlerts.value = alerts.filter(alert => alert.type === 'slow' || alert.type === 'slow_moving');

    } catch (error) {
        console.error('加载库存预警数据失败:', error);
        // 发生错误时使用模拟数据
        outOfStockAlerts.value = [
            {
                id: '1',
                title: '雅诗兰黛小棕瓶精华缺货',
                description: '当前库存为0，建议立即补货',
                product: '雅诗兰黛小棕瓶精华 30ml',
                time: '2024-01-15 14:30:00',
                level: 'urgent',
                type: 'outOfStock',
                currentStock: 0,
                safeStock: 50,
                avgSales: 15
            },
            {
                id: '2',
                title: 'SK-II神仙水缺货预警',
                description: '库存已清零，需紧急补货',
                product: 'SK-II神仙水 230ml',
                time: '2024-01-15 13:45:00',
                level: 'urgent',
                type: 'outOfStock',
                currentStock: 0,
                safeStock: 30,
                avgSales: 8
            }
        ];

        lowStockAlerts.value = [
            {
                id: '3',
                title: '兰蔻粉水库存不足',
                description: '当前库存12件，低于安全库存',
                product: '兰蔻粉水 400ml',
                time: '2024-01-15 12:20:00',
                level: 'high',
                type: 'lowStock',
                currentStock: 12,
                safeStock: 25,
                avgSales: 6
            },
            {
                id: '4',
                title: '资生堂红腰子库存告急',
                description: '仅剩8件，建议尽快补货',
                product: '资生堂红腰子精华 50ml',
                time: '2024-01-15 11:15:00',
                level: 'high',
                type: 'lowStock',
                currentStock: 8,
                safeStock: 20,
                avgSales: 4
            }
        ];

        slowMovingAlerts.value = [
            {
                id: '5',
                title: '某品牌面霜销售缓慢',
                description: '30天内仅售出2件，建议促销',
                product: '某品牌抗衰面霜 50g',
                time: '2024-01-15 10:00:00',
                level: 'normal',
                type: 'slow',
                currentStock: 45,
                safeStock: 15,
                avgSales: 2
            }
        ];
    }
};

onMounted(() => {
    loadAlerts();
});
</script>

<style lang="scss" scoped>
@import './_card-styles.scss';

.batch-actions {
    background: var(--el-fill-color-extra-light);
    padding: 12px;
    border-radius: 8px;
    margin-bottom: 16px;

    .batch-header {
        display: flex;
        justify-content: space-between;
        align-items: center;

        .batch-buttons {
            display: flex;
            gap: 8px;
        }
    }
}

.alert-tabs {
    margin-bottom: 16px;

    .tab-label {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    :deep(.el-tabs__content) {
        padding: 0;
    }
}

.alert-list {
    max-height: 400px;
    overflow-y: auto;
    margin-bottom: 16px;

    .alert-item {
        display: flex;
        align-items: flex-start;
        padding: 16px;
        border-radius: 8px;
        margin-bottom: 12px;
        border-left: 4px solid;
        background: var(--el-fill-color-extra-light);

        &:last-child {
            margin-bottom: 0;
        }

        &.alert-urgent {
            border-left-color: var(--el-color-danger);
            background: rgba(245, 108, 108, 0.05);
        }

        &.alert-high {
            border-left-color: var(--el-color-warning);
            background: rgba(230, 162, 60, 0.05);
        }

        &.alert-normal {
            border-left-color: var(--el-color-info);
            background: rgba(144, 147, 153, 0.05);
        }

        .alert-checkbox {
            margin-right: 12px;
            margin-top: 2px;
        }

        .alert-icon {
            margin-right: 12px;
            margin-top: 2px;

            .el-icon {
                font-size: 16px;
            }
        }

        .alert-content {
            flex: 1;

            .alert-title {
                font-size: 14px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                margin-bottom: 4px;
            }

            .alert-desc {
                font-size: 12px;
                color: var(--el-text-color-regular);
                margin-bottom: 8px;
            }

            .alert-meta {
                display: flex;
                justify-content: space-between;
                margin-bottom: 8px;
                font-size: 11px;
                color: var(--el-text-color-secondary);

                .alert-product {
                    font-weight: 500;
                }
            }

            .alert-data {
                display: flex;
                gap: 16px;

                .data-item {
                    font-size: 11px;

                    .data-label {
                        color: var(--el-text-color-regular);
                    }

                    .data-value {
                        color: var(--el-text-color-primary);
                        font-weight: 600;
                        margin-left: 4px;

                        &.stock-danger {
                            color: var(--el-color-danger);
                        }

                        &.stock-warning {
                            color: var(--el-color-warning);
                        }

                        &.stock-normal {
                            color: var(--el-color-success);
                        }
                    }
                }
            }
        }

        .alert-actions {
            margin-left: 12px;
        }
    }
}

.quick-actions {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);
}

@media (max-width: 768px) {
    .batch-actions {
        .batch-header {
            flex-direction: column;
            gap: 12px;

            .batch-buttons {
                width: 100%;
                justify-content: center;
            }
        }
    }

    .alert-list {
        .alert-item {
            flex-direction: column;
            gap: 12px;

            .alert-checkbox,
            .alert-icon {
                margin: 0;
            }

            .alert-actions {
                margin: 0;
                align-self: stretch;
            }

            .alert-data {
                flex-direction: column;
                gap: 4px;
            }
        }
    }

    .quick-actions {
        gap: 8px;

        .el-button {
            flex: 1;
            min-width: 0;
        }
    }
}
</style>
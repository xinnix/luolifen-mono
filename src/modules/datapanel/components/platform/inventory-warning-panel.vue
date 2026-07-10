<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">库存预警</h3>
            <div class="extra">
                <el-badge :value="totalWarnings" :max="99" type="danger">
                    <el-button size="small" @click="refreshWarnings">
                        <el-icon><refresh /></el-icon>
                    </el-button>
                </el-badge>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="warning-tabs">
                <el-tabs v-model="activeTab" type="card" class="warning-tabs-container">
                    <el-tab-pane 
                        v-for="tab in warningTabs" 
                        :key="tab.key"
                        :label="tab.label"
                        :name="tab.key"
                    >
                        <template #label>
                            <div class="tab-label">
                                <span>{{ tab.label }}</span>
                                <el-badge :value="tab.count" :type="tab.type" />
                            </div>
                        </template>
                    </el-tab-pane>
                </el-tabs>
            </div>
            
            <div class="warning-list">
                <div 
                    v-for="warning in currentWarnings" 
                    :key="warning.id"
                    class="warning-item"
                    :class="[`warning-${warning.level}`]"
                >
                    <div class="warning-icon">
                        <el-icon v-if="warning.level === 'urgent'"><warning-filled /></el-icon>
                        <el-icon v-else-if="warning.level === 'high'"><warning /></el-icon>
                        <el-icon v-else><info-filled /></el-icon>
                    </div>
                    <div class="warning-content">
                        <div class="warning-title">{{ warning.title }}</div>
                        <div class="warning-desc">{{ warning.description }}</div>
                        <div class="warning-meta">
                            <span class="dealer">{{ warning.dealer }}</span>
                            <span class="time">{{ warning.time }}</span>
                        </div>
                    </div>
                    <div class="warning-actions">
                        <el-button size="small" type="primary" @click="handleWarning(warning)">
                            处理
                        </el-button>
                    </div>
                </div>
            </div>
            
            <div class="warning-summary">
                <div class="summary-stats">
                    <div class="stat-item urgent">
                        <div class="stat-value">{{ warningStats.urgent }}</div>
                        <div class="stat-label">紧急</div>
                    </div>
                    <div class="stat-item high">
                        <div class="stat-value">{{ warningStats.high }}</div>
                        <div class="stat-label">重要</div>
                    </div>
                    <div class="stat-item normal">
                        <div class="stat-value">{{ warningStats.normal }}</div>
                        <div class="stat-label">一般</div>
                    </div>
                    <div class="stat-item resolved">
                        <div class="stat-value">{{ warningStats.resolved }}</div>
                        <div class="stat-label">已处理</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';
import { Refresh, WarningFilled, Warning, InfoFilled } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

const { service } = useCool();

interface WarningItem {
    id: string;
    title: string;
    description: string;
    dealer: string;
    time: string;
    level: 'urgent' | 'high' | 'normal';
    type: 'outOfStock' | 'lowStock' | 'slowMoving';
}

interface WarningStats {
    urgent: number;
    high: number;
    normal: number;
    resolved: number;
}

const activeTab = ref('outOfStock');
const outOfStockWarnings = ref<WarningItem[]>([]);
const lowStockWarnings = ref<WarningItem[]>([]);
const slowMovingWarnings = ref<WarningItem[]>([]);
const warningStats = ref<WarningStats>({
    urgent: 0,
    high: 0,
    normal: 0,
    resolved: 0
});

const warningTabs = computed(() => [
    { key: 'outOfStock', label: '缺货', count: outOfStockWarnings.value.length, type: 'danger' },
    { key: 'lowStock', label: '低库存', count: lowStockWarnings.value.length, type: 'warning' },
    { key: 'slowMoving', label: '滞销', count: slowMovingWarnings.value.length, type: 'info' }
]);

const currentWarnings = computed(() => {
    switch (activeTab.value) {
        case 'outOfStock':
            return outOfStockWarnings.value;
        case 'lowStock':
            return lowStockWarnings.value;
        case 'slowMoving':
            return slowMovingWarnings.value;
        default:
            return [];
    }
});

const totalWarnings = computed(() => {
    return outOfStockWarnings.value.length + lowStockWarnings.value.length + slowMovingWarnings.value.length;
});

const handleWarning = (warning: WarningItem) => {
    // 处理预警逻辑
    console.log('处理预警:', warning);
};

const refreshWarnings = () => {
    loadWarnings();
};

const loadWarnings = async () => {
    try {
        const res = await service.datapanel.platformDashboard.inventoryWarningPanel();
        
        // 按照类型分类预警数据
        const warnings = res.warnings || [];
        
        outOfStockWarnings.value = warnings.filter((w: any) => w.type === 'low_stock').map((w: any, index: number) => ({
            id: w.id || index.toString(),
            title: w.title || '库存预警',
            description: w.description || '',
            dealer: w.dealer || '未知经销商',
            time: w.time || '刚刚',
            level: w.level || 'normal',
            type: 'outOfStock'
        }));
        
        lowStockWarnings.value = warnings.filter((w: any) => w.type === 'overstock').map((w: any, index: number) => ({
            id: w.id || index.toString(),
            title: w.title || '低库存预警',
            description: w.description || '',
            dealer: w.dealer || '未知经销商',
            time: w.time || '刚刚',
            level: w.level || 'normal',
            type: 'lowStock'
        }));
        
        slowMovingWarnings.value = warnings.filter((w: any) => w.type === 'slow_moving').map((w: any, index: number) => ({
            id: w.id || index.toString(),
            title: w.title || '滞销预警',
            description: w.description || '',
            dealer: w.dealer || '未知经销商',
            time: w.time || '刚刚',
            level: w.level || 'normal',
            type: 'slowMoving'
        }));
        
        warningStats.value = {
            urgent: res.summary?.urgentCount || 0,
            high: res.summary?.highCount || 0,
            normal: res.summary?.normalCount || 0,
            resolved: res.summary?.totalCount || 0
        };
        
    } catch (error) {
        console.error('加载库存预警数据失败:', error);
        // 发生错误时使用默认数据
        outOfStockWarnings.value = [];
        lowStockWarnings.value = [];
        slowMovingWarnings.value = [];
        warningStats.value = {
            urgent: 0,
            high: 0,
            normal: 0,
            resolved: 0
        };
    }
};

onMounted(() => {
    loadWarnings();
});
</script>

<style lang="scss" scoped>
.warning-tabs {
    margin-bottom: 16px;
    
    .warning-tabs-container {
        :deep(.el-tabs__header) {
            margin-bottom: 16px;
        }
        
        :deep(.el-tabs__content) {
            padding: 0;
        }
    }
    
    .tab-label {
        display: flex;
        align-items: center;
        gap: 8px;
    }
}

.warning-list {
    max-height: 300px;
    overflow-y: auto;
    margin-bottom: 16px;
    
    .warning-item {
        display: flex;
        align-items: flex-start;
        padding: 12px;
        border-radius: 8px;
        margin-bottom: 8px;
        border-left: 4px solid;
        
        &:last-child {
            margin-bottom: 0;
        }
        
        &.warning-urgent {
            background: rgba(245, 108, 108, 0.05);
            border-left-color: var(--el-color-danger);
        }
        
        &.warning-high {
            background: rgba(230, 162, 60, 0.05);
            border-left-color: var(--el-color-warning);
        }
        
        &.warning-normal {
            background: rgba(144, 147, 153, 0.05);
            border-left-color: var(--el-color-info);
        }
        
        .warning-icon {
            margin-right: 12px;
            margin-top: 2px;
            
            .el-icon {
                font-size: 16px;
            }
        }
        
        .warning-content {
            flex: 1;
            
            .warning-title {
                font-size: 14px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                margin-bottom: 4px;
            }
            
            .warning-desc {
                font-size: 12px;
                color: var(--el-text-color-regular);
                margin-bottom: 8px;
            }
            
            .warning-meta {
                display: flex;
                justify-content: space-between;
                font-size: 11px;
                color: var(--el-text-color-secondary);
                
                .dealer {
                    font-weight: 500;
                }
            }
        }
        
        .warning-actions {
            margin-left: 12px;
        }
    }
}

.warning-summary {
    .summary-stats {
        display: flex;
        justify-content: space-around;
        padding: 12px 0;
        background: var(--el-fill-color-extra-light);
        border-radius: 8px;
        
        .stat-item {
            text-align: center;
            
            .stat-value {
                font-size: 18px;
                font-weight: 600;
                margin-bottom: 4px;
            }
            
            .stat-label {
                font-size: 12px;
                color: var(--el-text-color-regular);
            }
            
            &.urgent {
                .stat-value {
                    color: var(--el-color-danger);
                }
            }
            
            &.high {
                .stat-value {
                    color: var(--el-color-warning);
                }
            }
            
            &.normal {
                .stat-value {
                    color: var(--el-color-info);
                }
            }
            
            &.resolved {
                .stat-value {
                    color: var(--el-color-success);
                }
            }
        }
    }
}

@media (max-width: 768px) {
    .warning-list {
        .warning-item {
            padding: 8px;
            
            .warning-icon {
                margin-right: 8px;
            }
            
            .warning-actions {
                margin-left: 8px;
            }
        }
    }
}
</style>
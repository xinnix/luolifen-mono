<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">库存概览</h3>
            <div class="extra">
                <el-icon><Box /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value">{{ stats.totalSku }}</div>
                    <div class="metric-label">SKU总数</div>
                    <div class="metric-trend positive">
                        <el-icon><CaretTop /></el-icon>
                        {{ stats.skuGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.totalInventory) }}</div>
                    <div class="metric-label">库存总量</div>
                    <div class="metric-trend" :class="stats.inventoryChange >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.inventoryChange >= 0"><CaretTop /></el-icon>
                        <el-icon v-else><CaretBottom /></el-icon>
                        {{ Math.abs(stats.inventoryChange) }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatMoney(stats.totalValue) }}</div>
                    <div class="metric-label">库存总值</div>
                    <div class="metric-trend" :class="stats.valueChange >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.valueChange >= 0"><CaretTop /></el-icon>
                        <el-icon v-else><CaretBottom /></el-icon>
                        {{ Math.abs(stats.valueChange) }}%
                    </div>
                </div>
            </div>
            
            <!-- 库存分布状态 -->
            <div class="inventory-status">
                <div class="status-item">
                    <div class="status-indicator normal"></div>
                    <span class="status-label">正常库存</span>
                    <span class="status-value">{{ stats.normalStock }}</span>
                </div>
                <div class="status-item">
                    <div class="status-indicator warning"></div>
                    <span class="status-label">低库存预警</span>
                    <span class="status-value">{{ stats.lowStock }}</span>
                </div>
                <div class="status-item">
                    <div class="status-indicator danger"></div>
                    <span class="status-label">缺货</span>
                    <span class="status-value">{{ stats.outOfStock }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { Box, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface InventoryStats {
    totalSku: number;
    totalInventory: number;
    totalValue: number;
    skuGrowth: number;
    inventoryChange: number;
    valueChange: number;
    normalStock: number;
    lowStock: number;
    outOfStock: number;
}

const { service } = useCool();
const userStore = useUserStore();

const stats = ref<InventoryStats>({
    totalSku: 0,
    totalInventory: 0,
    totalValue: 0,
    skuGrowth: 0,
    inventoryChange: 0,
    valueChange: 0,
    normalStock: 0,
    lowStock: 0,
    outOfStock: 0
});

const formatNumber = (num: number): string => {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

const formatMoney = (num: number): string => {
    if (num >= 100000000) {
        return '¥' + (num / 100000000).toFixed(1) + '亿';
    } else if (num >= 10000) {
        return '¥' + (num / 10000).toFixed(1) + '万';
    }
    return '¥' + num.toLocaleString();
};

const loadStats = async () => {
    try {
        const dealerId = userStore.info?.dealerId || 1;
        const res = await service.datapanel.dealerDashboard.overview({ dealerId });
        
        stats.value = {
            totalSku: res.totalSku,
            totalInventory: res.totalInventory,
            totalValue: res.totalInventoryValue,
            skuGrowth: res.trends.skuGrowth,
            inventoryChange: res.trends.inventoryChange,
            valueChange: res.trends.inventoryChange, // 假设库存变化率代表价值变化
            normalStock: res.stockDistribution.normal,
            lowStock: res.stockDistribution.low,
            outOfStock: res.stockDistribution.out
        };
    } catch (error) {
        console.error('加载库存概览数据失败:', error);
        // 发生错误时使用默认值
        stats.value = {
            totalSku: 0,
            totalInventory: 0,
            totalValue: 0,
            skuGrowth: 0,
            inventoryChange: 0,
            valueChange: 0,
            normalStock: 0,
            lowStock: 0,
            outOfStock: 0
        };
    }
};

onMounted(() => {
    loadStats();
});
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
            color: var(--el-color-primary);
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
        }
    }
}

.inventory-status {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);
    
    .status-item {
        display: flex;
        align-items: center;
        margin-bottom: 12px;
        
        &:last-child {
            margin-bottom: 0;
        }
        
        .status-indicator {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            margin-right: 8px;
            
            &.normal {
                background: var(--el-color-success);
            }
            
            &.warning {
                background: var(--el-color-warning);
            }
            
            &.danger {
                background: var(--el-color-danger);
            }
        }
        
        .status-label {
            flex: 1;
            font-size: 13px;
            color: var(--el-text-color-regular);
        }
        
        .status-value {
            font-size: 14px;
            font-weight: 600;
            color: var(--el-text-color-primary);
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
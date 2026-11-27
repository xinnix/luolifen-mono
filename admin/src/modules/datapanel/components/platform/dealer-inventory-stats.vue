<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">经销商库存</h3>
            <div class="extra">
                <el-icon><shop /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value">{{ stats.totalDealers }}</div>
                    <div class="metric-label">经销商数量</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.dealerGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.totalInventory) }}</div>
                    <div class="metric-label">总库存量</div>
                    <div class="metric-trend" :class="stats.inventoryChange >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.inventoryChange >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.inventoryChange) }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.averageInventory) }}</div>
                    <div class="metric-label">平均库存</div>
                    <div class="metric-trend" :class="stats.avgChange >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.avgChange >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.avgChange) }}%
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { Shop, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

interface DealerInventoryStats {
    totalDealers: number;
    totalInventory: number;
    averageInventory: number;
    dealerGrowth: number;
    inventoryChange: number;
    avgChange: number;
}

const { service } = useCool();

const stats = ref<DealerInventoryStats>({
    totalDealers: 0,
    totalInventory: 0,
    averageInventory: 0,
    dealerGrowth: 0,
    inventoryChange: 0,
    avgChange: 0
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
        const res = await service.datapanel.platformDashboard.dealerInventoryStats();
        
        stats.value = {
            totalDealers: res.totalDealers,
            totalInventory: res.inventoryAmount,
            averageInventory: res.avgInventory,
            dealerGrowth: res.inventoryTrend,
            inventoryChange: res.inventoryTrend,
            avgChange: res.turnoverRate
        };
    } catch (error) {
        console.error('加载经销商库存统计数据失败:', error);
        // 发生错误时使用默认数据
        stats.value = {
            totalDealers: 0,
            totalInventory: 0,
            averageInventory: 0,
            dealerGrowth: 0,
            inventoryChange: 0,
            avgChange: 0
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
            color: var(--el-color-warning);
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
<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">销售表现</h3>
            <div class="extra">
                <el-icon><TrendCharts /></el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value">{{ stats.dailySales }}</div>
                    <div class="metric-label">今日销量</div>
                    <div class="metric-trend positive">
                        <el-icon><CaretTop /></el-icon>
                        {{ stats.dailyGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatMoney(stats.dailyRevenue) }}</div>
                    <div class="metric-label">今日营收</div>
                    <div class="metric-trend positive">
                        <el-icon><CaretTop /></el-icon>
                        {{ stats.revenueGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ stats.turnoverRate }}%</div>
                    <div class="metric-label">动销率</div>
                    <div class="metric-trend" :class="stats.turnoverChange >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.turnoverChange >= 0"><CaretTop /></el-icon>
                        <el-icon v-else><CaretBottom /></el-icon>
                        {{ Math.abs(stats.turnoverChange) }}%
                    </div>
                </div>
            </div>
            
            <!-- 销售分类统计 -->
            <div class="sales-category">
                <div class="category-item">
                    <div class="category-header">
                        <span class="category-label">畅销产品</span>
                        <span class="category-count">{{ stats.hotProducts }}</span>
                    </div>
                    <div class="category-desc">占总销量 {{ stats.hotSalesRatio }}%</div>
                </div>
                <div class="category-item">
                    <div class="category-header">
                        <span class="category-label">正常销售</span>
                        <span class="category-count">{{ stats.normalProducts }}</span>
                    </div>
                    <div class="category-desc">占总销量 {{ stats.normalSalesRatio }}%</div>
                </div>
                <div class="category-item">
                    <div class="category-header">
                        <span class="category-label">滞销产品</span>
                        <span class="category-count">{{ stats.slowProducts }}</span>
                    </div>
                    <div class="category-desc">占总销量 {{ stats.slowSalesRatio }}%</div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { TrendCharts, CaretTop, CaretBottom } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';
import { useUserStore } from '../../../base/store/user';

interface SalesStats {
    dailySales: number;
    dailyRevenue: number;
    turnoverRate: number;
    dailyGrowth: number;
    revenueGrowth: number;
    turnoverChange: number;
    hotProducts: number;
    normalProducts: number;
    slowProducts: number;
    hotSalesRatio: number;
    normalSalesRatio: number;
    slowSalesRatio: number;
}

const { service } = useCool();
const userStore = useUserStore();

const stats = ref<SalesStats>({
    dailySales: 0,
    dailyRevenue: 0,
    turnoverRate: 0,
    dailyGrowth: 0,
    revenueGrowth: 0,
    turnoverChange: 0,
    hotProducts: 0,
    normalProducts: 0,
    slowProducts: 0,
    hotSalesRatio: 0,
    normalSalesRatio: 0,
    slowSalesRatio: 0
});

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
        const res = await service.datapanel.dealerDashboard.salesPerformance({ dealerId });
        
        // 计算分类占比
        const totalProducts = res.categoryBreakdown.reduce((sum, item) => sum + item.count, 0);
        const hotRatio = res.categoryBreakdown.length > 0 ? (res.categoryBreakdown[0].count / totalProducts * 100) : 0;
        const normalRatio = res.categoryBreakdown.length > 1 ? (res.categoryBreakdown[1].count / totalProducts * 100) : 0;
        const slowRatio = 100 - hotRatio - normalRatio;
        
        stats.value = {
            dailySales: res.dailySales,
            dailyRevenue: res.dailyRevenue,
            turnoverRate: res.turnoverRate,
            dailyGrowth: res.trends.salesGrowth,
            revenueGrowth: res.trends.revenueGrowth,
            turnoverChange: res.trends.turnoverChange,
            hotProducts: res.categoryBreakdown.length > 0 ? res.categoryBreakdown[0].count : 0,
            normalProducts: res.categoryBreakdown.length > 1 ? res.categoryBreakdown[1].count : 0,
            slowProducts: res.categoryBreakdown.length > 2 ? res.categoryBreakdown[2].count : 0,
            hotSalesRatio: hotRatio,
            normalSalesRatio: normalRatio,
            slowSalesRatio: slowRatio
        };
    } catch (error) {
        console.error('加载销售业绩数据失败:', error);
        // 发生错误时使用默认值
        stats.value = {
            dailySales: 0,
            dailyRevenue: 0,
            turnoverRate: 0,
            dailyGrowth: 0,
            revenueGrowth: 0,
            turnoverChange: 0,
            hotProducts: 0,
            normalProducts: 0,
            slowProducts: 0,
            hotSalesRatio: 0,
            normalSalesRatio: 0,
            slowSalesRatio: 0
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
            color: var(--el-color-success);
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

.sales-category {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);
    
    .category-item {
        margin-bottom: 14px;
        
        &:last-child {
            margin-bottom: 0;
        }
        
        .category-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 4px;
            
            .category-label {
                font-size: 13px;
                color: var(--el-text-color-regular);
            }
            
            .category-count {
                font-size: 14px;
                font-weight: 600;
                color: var(--el-text-color-primary);
            }
        }
        
        .category-desc {
            font-size: 11px;
            color: var(--el-text-color-secondary);
            text-align: right;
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
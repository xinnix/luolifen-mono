<template>
    <el-scrollbar>
        <div class="platform-dashboard">
            <!-- 核心指标卡片 -->
            <el-row :gutter="16" class="metrics-row">
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <production-stats />
                </el-col>
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <circulation-stats />
                </el-col>
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <dealer-inventory-stats />
                </el-col>
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <warning-stats />
                </el-col>
            </el-row>

            <!-- 品牌流转情况与动销率分析 -->
            <el-row :gutter="16" class="charts-row">
                <el-col :xl="16" :lg="16" :md="24" :xs="24">
                    <brand-circulation-chart />
                </el-col>
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <turnover-rate-analysis />
                </el-col>
            </el-row>

            <!-- 产品流转排行与库存预警 -->
            <el-row :gutter="16" class="analysis-row">
                <el-col :xl="12" :lg="12" :md="24" :xs="24">
                    <product-flow-ranking />
                </el-col>
                <el-col :xl="12" :lg="12" :md="24" :xs="24">
                    <inventory-warning-panel />
                </el-col>
            </el-row>

            <!-- 经销商产品分布 -->
            <el-row :gutter="16" class="distribution-row">
                <el-col :span="24">
                    <dealer-product-distribution />
                </el-col>
            </el-row>
        </div>
    </el-scrollbar>
</template>

<script lang="ts" setup>
defineOptions({
    name: 'platform-dashboard'
});

import ProductionStats from '../components/platform/production-stats.vue';
import CirculationStats from '../components/platform/circulation-stats.vue';
import DealerInventoryStats from '../components/platform/dealer-inventory-stats.vue';
import WarningStats from '../components/platform/warning-stats.vue';
import BrandCirculationChart from '../components/platform/brand-circulation-chart.vue';
import TurnoverRateAnalysis from '../components/platform/turnover-rate-analysis.vue';
import ProductFlowRanking from '../components/platform/product-flow-ranking.vue';
import InventoryWarningPanel from '../components/platform/inventory-warning-panel.vue';
import DealerProductDistribution from '../components/platform/dealer-product-distribution.vue';
</script>

<style lang="scss">
.platform-dashboard {
    padding: 20px;
    background-color: var(--el-bg-color-page);
    min-height: 100vh;

    .metrics-row {
        margin-bottom: 20px;
    }

    .charts-row {
        margin-bottom: 20px;
    }

    .analysis-row {
        margin-bottom: 20px;
    }

    .distribution-row {
        margin-bottom: 20px;
    }

    // 通用卡片样式
    .platform-card {
        background: var(--el-bg-color);
        border-radius: 12px;
        border: 1px solid var(--el-border-color-extra-light);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
        transition: all 0.3s ease;
        height: 100%;

        &:hover {
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
            transform: translateY(-2px);
        }

        &__header {
            padding: 20px 24px 16px;
            border-bottom: 1px solid var(--el-border-color-extra-light);
            display: flex;
            align-items: center;
            justify-content: space-between;

            .title {
                font-size: 16px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                margin: 0;
            }

            .extra {
                display: flex;
                align-items: center;
                gap: 8px;
            }
        }

        &__content {
            padding: 20px 24px;
            
            .stat-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 16px;

                &:last-child {
                    margin-bottom: 0;
                }

                .label {
                    font-size: 14px;
                    color: var(--el-text-color-regular);
                }

                .value {
                    font-size: 24px;
                    font-weight: 600;
                    color: var(--el-text-color-primary);
                }

                .trend {
                    font-size: 12px;
                    margin-left: 8px;
                    
                    &.up {
                        color: var(--el-color-success);
                    }
                    
                    &.down {
                        color: var(--el-color-danger);
                    }
                }
            }
        }
    }

    // 指标卡片特殊样式
    .metric-card {
        .platform-card__content {
            text-align: center;
            
            .metric-value {
                font-size: 36px;
                font-weight: 700;
                color: var(--el-color-primary);
                margin-bottom: 8px;
            }

            .metric-label {
                font-size: 14px;
                color: var(--el-text-color-regular);
                margin-bottom: 12px;
            }

            .metric-trend {
                font-size: 12px;
                
                &.positive {
                    color: var(--el-color-success);
                }
                
                &.negative {
                    color: var(--el-color-danger);
                }
            }
        }
    }

    // 图表卡片样式
    .chart-card {
        .platform-card__content {
            height: 350px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
    }

    // 表格卡片样式
    .table-card {
        .platform-card__content {
            padding: 0;
        }
    }

    // 响应式调整
    @media (max-width: 768px) {
        padding: 12px;
        
        .metrics-row, .charts-row, .analysis-row, .distribution-row {
            margin-bottom: 16px;
        }
        
        .platform-card {
            &__header {
                padding: 16px 20px 12px;
            }
            
            &__content {
                padding: 16px 20px;
            }
        }
    }
}
</style>

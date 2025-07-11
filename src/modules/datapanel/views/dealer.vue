<template>
    <el-scrollbar>
        <div class="dealer-dashboard">
            <!-- 核心指标卡片 -->
            <el-row :gutter="16" class="metrics-row">
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <dealer-inventory-overview />
                </el-col>
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <dealer-flow-statistics />
                </el-col>
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <dealer-sales-performance />
                </el-col>
                <el-col :xl="6" :lg="8" :md="12" :xs="24">
                    <dealer-transfer-status />
                </el-col>
            </el-row>

            <!-- 库存状态与流转趋势 -->
            <el-row :gutter="16" class="charts-row">
                <el-col :xl="16" :lg="16" :md="24" :xs="24">
                    <dealer-inventory-trend-chart />
                </el-col>
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <dealer-category-distribution />
                </el-col>
            </el-row>

            <!-- 产品畅销滞销分析与转运监控 -->
            <el-row :gutter="16" class="analysis-row">
                <el-col :xl="12" :lg="12" :md="24" :xs="24">
                    <dealer-product-sales-analysis />
                </el-col>
                <el-col :xl="12" :lg="12" :md="24" :xs="24">
                    <dealer-transfer-monitoring />
                </el-col>
            </el-row>

            <!-- 库存预警与操作面板 -->
            <el-row :gutter="16" class="operations-row">
                <el-col :span="24">
                    <dealer-inventory-alert-panel />
                </el-col>
            </el-row>
        </div>
    </el-scrollbar>
</template>

<script lang="ts" setup>
defineOptions({
    name: 'dealer-dashboard'
});

import DealerInventoryOverview from '../components/dealer/dealer-inventory-overview.vue';
import DealerFlowStatistics from '../components/dealer/dealer-flow-statistics.vue';
import DealerSalesPerformance from '../components/dealer/dealer-sales-performance.vue';
import DealerTransferStatus from '../components/dealer/dealer-transfer-status.vue';
import DealerInventoryTrendChart from '../components/dealer/dealer-inventory-trend-chart.vue';
import DealerCategoryDistribution from '../components/dealer/dealer-category-distribution.vue';
import DealerProductSalesAnalysis from '../components/dealer/dealer-product-sales-analysis.vue';
import DealerTransferMonitoring from '../components/dealer/dealer-transfer-monitoring.vue';
import DealerInventoryAlertPanel from '../components/dealer/dealer-inventory-alert-panel.vue';
</script>

<style lang="scss">
.dealer-dashboard {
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

    .operations-row {
        margin-bottom: 20px;
    }

    // 卡片样式由各个组件自己处理

    // 响应式调整
    @media (max-width: 768px) {
        padding: 12px;
        
        .metrics-row, .charts-row, .analysis-row, .operations-row {
            margin-bottom: 16px;
        }
    }
}
</style>

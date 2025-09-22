<template>
    <el-scrollbar>
        <div class="dealer-dashboard">
            <!-- 核心指标卡片 -->
            <el-row :gutter="16" class="metrics-row">
                <el-col :xl="8" :lg="12" :md="12" :xs="24">
                    <dealer-inventory-overview 
                        :overview-data="overviewData" 
                        :inventory-extremes="inventoryExtremes" 
                    />
                </el-col>

                <el-col :xl="8" :lg="12" :md="12" :xs="24">
                    <dealer-flow-statistics :flow-data="flowData" />
                </el-col>
                <el-col :xl="8" :lg="12" :md="12" :xs="24">
                    <dealer-transfer-status :transfer-data="transferData" />
                </el-col>
            </el-row>

            <!-- 库存状态与转运监控 -->
            <el-row :gutter="16" class="main-content-row">
                <el-col :xl="16" :lg="16" :md="24" :xs="24">
                    <dealer-inventory-trend-chart :trend-data="trendData" />
                </el-col>
                <el-col :xl="8" :lg="8" :md="24" :xs="24">
                    <dealer-category-distribution :category-data="categoryData" />
                </el-col>
            </el-row>


        </div>
    </el-scrollbar>
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue';
import { useCool } from '/@/cool';
import DealerInventoryOverview from '../components/dealer/dealer-inventory-overview.vue';
import DealerFlowStatistics from '../components/dealer/dealer-flow-statistics.vue';
import DealerTransferStatus from '../components/dealer/dealer-transfer-status.vue';
import DealerInventoryTrendChart from '../components/dealer/dealer-inventory-trend-chart.vue';
import DealerCategoryDistribution from '../components/dealer/dealer-category-distribution.vue';

defineOptions({
    name: 'dealer-dashboard'
});

const { service } = useCool();

// 响应式数据
const overviewData = ref(null);
const inventoryExtremes = ref(null);
const flowData = ref(null);
const transferData = ref(null);
const trendData = ref(null);
const categoryData = ref(null);

// 获取概览数据
const loadOverviewData = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.overview();
        overviewData.value = res;
    } catch (error) {
        console.error('加载概览数据失败:', error);
    }
};

// 获取库存极值数据
const loadInventoryExtremes = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.inventoryextremes();
        inventoryExtremes.value = res;
    } catch (error) {
        console.error('加载库存极值数据失败:', error);
    }
};

// 获取流水统计数据
const loadFlowData = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.flowstatistics();
        flowData.value = res;
    } catch (error) {
        console.error('加载流水统计数据失败:', error);
    }
};

// 获取转运状态数据
const loadTransferData = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.transferstatus();
        transferData.value = res;
    } catch (error) {
        console.error('加载转运状态数据失败:', error);
    }
};

// 获取库存趋势数据
const loadTrendData = async () => {
    try {
        const dealerId = 1; // 这里应该从路由或用户信息中获取
        const days = 30;
        const res = await service.datapanel.dealerDashboard.inventorytrend({ dealerId, days });
        trendData.value = res;
    } catch (error) {
        console.error('加载库存趋势数据失败:', error);
    }
};

// 获取分类分布数据
const loadCategoryData = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.categorydistribution();
        categoryData.value = res;
    } catch (error) {
        console.error('加载分类分布数据失败:', error);
    }
};

// 加载所有数据
const loadAllData = async () => {
    await Promise.all([
        loadOverviewData(),
        loadInventoryExtremes(),
        loadFlowData(),
        loadTransferData(),
        loadTrendData(),
        loadCategoryData()
    ]);
};

onMounted(() => {
    loadAllData();
});

</script>

<style lang="scss">
.dealer-dashboard {
    padding: 20px;
    background-color: var(--el-bg-color-page);
    min-height: 100vh;

    .metrics-row {
        margin-bottom: 20px;
    }

    .main-content-row {
        margin-bottom: 20px;
    }



    // 卡片样式由各个组件自己处理

    // 响应式调整
    @media (max-width: 768px) {
        padding: 12px;

        .metrics-row,
        .main-content-row {
            margin-bottom: 16px;
        }
    }
}
</style>

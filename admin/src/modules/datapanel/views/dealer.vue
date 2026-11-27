<template>
    <el-scrollbar>
        <div class="dealer-dashboard">
            <!-- 加载状态 -->
            <div v-if="loading" class="loading-overlay">
                <el-loading-directive :loading="true" element-loading-text="数据加载中..." />
            </div>

            <!-- 错误提示 -->
            <div v-if="loadingError" class="error-message">
                <el-alert :title="loadingError" type="error" show-icon :closable="false">
                    <template #default>
                        <el-button type="primary" size="small" @click="loadAllData">重新加载</el-button>
                    </template>
                </el-alert>
            </div>

            <!-- 页面标题和操作栏 -->
            <div class="dashboard-header">
                <div class="header-left">
                    <h2 class="header-title">
                        <el-icon><data-analysis /></el-icon>
                        经销商数据面板
                    </h2>
                    <span class="header-dealer" v-if="user.info?.dealerName">
                        <el-tag size="small" type="info" effect="plain" round>
                            {{ user.info.dealerName }}
                        </el-tag>
                    </span>
                </div>
                <div class="header-right">
                    <span class="update-time" v-if="lastUpdated">
                        <el-icon><clock /></el-icon>
                        上次更新：{{ lastUpdated }}
                    </span>
                    <el-tooltip content="库存趋势变化率、月度进出库汇总、库存趋势图为每日凌晨2点预计算；库存核心指标、转运数据为实时/近实时数据" placement="top">
                        <el-tag size="small" type="warning" effect="light" class="data-cycle-tag">
                            <el-icon style="margin-right: 2px;"><timer /></el-icon>
                            部分 T+1
                        </el-tag>
                    </el-tooltip>
                    <el-button size="small" @click="loadAllData" :loading="loading">
                        <el-icon><refresh /></el-icon>
                        刷新
                    </el-button>
                </div>
            </div>

            <!-- 核心指标卡片 -->
            <el-row :gutter="16" class="metrics-row">
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <dealer-inventory-overview :overview-data="overviewData" :inventory-extremes="inventoryExtremes" />
                </el-col>

                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <dealer-flow-statistics :flow-data="flowData" />
                </el-col>
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <dealer-transfer-status :transfer-data="transferData" />
                </el-col>
            </el-row>

            <!-- 库存趋势与分类分布 -->
            <el-row :gutter="16" class="main-content-row">
                <el-col :xl="16" :lg="12" :md="24" :xs="24">
                    <dealer-inventory-trend-chart :trend-data="trendData" @period-change="onTrendPeriodChange" />
                </el-col>
                <el-col :xl="8" :lg="12" :md="24" :xs="24">
                    <dealer-category-distribution :category-data="categoryData" />
                </el-col>
            </el-row>
        </div>
    </el-scrollbar>
</template>

<script lang="ts" setup>
import { ref, onMounted, watch } from 'vue';
import { useCool } from '/@/cool';
import { Refresh, Clock, DataAnalysis, Timer } from '@element-plus/icons-vue';
import DealerInventoryOverview from '../components/dealer/dealer-inventory-overview.vue';
import DealerFlowStatistics from '../components/dealer/dealer-flow-statistics.vue';
import DealerTransferStatus from '../components/dealer/dealer-transfer-status.vue';
import DealerInventoryTrendChart from '../components/dealer/dealer-inventory-trend-chart.vue';
import DealerCategoryDistribution from '../components/dealer/dealer-category-distribution.vue';
import { useUserStore } from '../../base/store/user';

defineOptions({
    name: 'dealer-dashboard'
});

const { service } = useCool();
const user = useUserStore()

// 响应式数据
const overviewData = ref(null);
const inventoryExtremes = ref(null);
const flowData = ref(null);
const transferData = ref(null);
const trendData = ref(null);
const categoryData = ref(null);
const loading = ref(false);
const loadingError = ref<string | null>(null);
const lastUpdated = ref<string | null>(null);

// 从概览数据中提取真实的数据时间
watch(() => overviewData.value, (data) => {
    if (!data) return;
    if (data.generatedAt) {
        // generatedAt 是后端 DB 的 datetime，格式如 "2024-01-16T02:00:00.000Z"
        const d = new Date(data.generatedAt);
        const pad = (n: number) => String(n).padStart(2, '0');
        lastUpdated.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } else if (data.reportDate) {
        // 有 reportDate 但没有 generatedAt（模拟数据回退）
        lastUpdated.value = data.reportDate;
    } else {
        lastUpdated.value = null;
    }
});

// 获取概览数据
const loadOverviewData = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.overview({
            dealerId: user.info?.dealerId
        });
        overviewData.value = res;
    } catch (error) {
        console.error('加载概览数据失败:', error);
        throw error;
    }
};

// 获取库存极值数据
const loadInventoryExtremes = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.inventoryextremes();
        inventoryExtremes.value = res;
    } catch (error) {
        console.error('加载库存极值数据失败:', error);
        throw error;
    }
};

// 获取流水统计数据
const loadFlowData = async () => {
    try {
        const dealerId = user.info?.dealerId || 1;
        const res = await service.datapanel.dealerDashboard.flowstatistics({
            dealerId,
        });
        flowData.value = res;
    } catch (error) {
        console.error('加载流水统计数据失败:', error);
        throw error;
    }
};

// 获取转运状态数据
const loadTransferData = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.transferData({
            dealerId: user.info?.dealerId
        });
        transferData.value = res;
    } catch (error) {
        console.error('加载转运状态数据失败:', error);
        throw error;
    }
};

// 获取库存趋势数据
const loadTrendData = async (days = 30) => {
    try {
        const res = await service.datapanel.dealerDashboard.inventoryTrend({ dealerId: user.info?.dealerId, days });
        trendData.value = res;
    } catch (error) {
        console.error('加载库存趋势数据失败:', error);
        throw error;
    }
};

// 切换库存流转趋势的时间段时，按新的天数重新拉取数据
const onTrendPeriodChange = async (days: number) => {
    try {
        await loadTrendData(days);
    } catch (error) {
        // loadTrendData 内部已打印日志，此处忽略，避免未捕获的 Promise 异常
    }
};

// 获取分类分布数据
const loadCategoryData = async () => {
    try {
        const res = await service.datapanel.dealerDashboard.categoryDistribution(
            {
                dealerId: user.info?.dealerId
            }
        );
        categoryData.value = res;
    } catch (error) {
        console.error('加载分类分布数据失败:', error);
        throw error;
    }
};

// 加载所有数据
const loadAllData = async () => {
    loading.value = true;
    loadingError.value = null;
    try {
        await Promise.all([
            loadOverviewData(),
            loadFlowData(),
            loadTransferData(),
            loadTrendData(),
            loadCategoryData(),
        ]);
    } catch (error) {
        loadingError.value = '数据加载失败，请重试';
    } finally {
        loading.value = false;
    }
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
    position: relative;

    .loading-overlay {
        position: fixed;
        inset: 0;
        background: rgba(255, 255, 255, 0.75);
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .error-message {
        margin-bottom: 20px;
        .el-alert { border-radius: 10px; }
    }

    // ====== Page header ======
    .dashboard-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 20px;
        padding: 16px 20px;
        background: var(--el-bg-color);
        border-radius: 12px;
        border: 1px solid var(--el-border-color-extra-light);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);

        .header-left {
            display: flex;
            align-items: center;
            gap: 12px;

            .header-title {
                margin: 0;
                font-size: 18px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                display: flex;
                align-items: center;
                gap: 8px;
            }
        }

        .header-right {
            display: flex;
            align-items: center;
            gap: 10px;

            .update-time {
                font-size: 12px;
                color: var(--el-text-color-secondary);
                display: flex;
                align-items: center;
                gap: 4px;
                white-space: nowrap;
            }

            .data-cycle-tag {
                .el-icon {
                    vertical-align: middle;
                }
            }
        }
    }

    .metrics-row {
        margin-bottom: 20px;
        // 卡片折行到下一行时提供纵向间距，避免与上一行紧贴
        row-gap: 16px;
    }

    .main-content-row {
        margin-bottom: 20px;
        row-gap: 16px;
    }

    // 中窄屏（标题+操作区一行放不下）时允许页头换行，避免挤压/溢出
    @media (max-width: 1200px) {
        .dashboard-header {
            flex-wrap: wrap;
            row-gap: 12px;
        }
    }

    // 响应式调整
    @media (max-width: 768px) {
        padding: 12px;

        .dashboard-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;

            .header-right {
                flex-wrap: wrap;
                width: 100%;

                .update-time {
                    width: 100%;
                }
            }
        }

        .metrics-row,
        .main-content-row {
            margin-bottom: 16px;
        }
    }
}
</style>

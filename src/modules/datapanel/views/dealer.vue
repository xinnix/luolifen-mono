<template>
    <el-scrollbar>
        <div class="dealer-dashboard">
            <!-- 页面头部操作栏 -->
            <div class="dashboard-header">
                <div class="header-title">
                    <h2>经销商数据看板</h2>
                    <span class="subtitle">实时监控货物流转与库存状况</span>
                </div>
                <div class="header-actions">
                    <el-button type="primary" :icon="RefreshRight" @click="refreshAllData" :loading="refreshing">
                        刷新数据
                    </el-button>
                    <el-button type="default" :icon="Download" @click="exportData">
                        导出报表
                    </el-button>
                </div>
            </div>

            <!-- 核心指标区域 -->
            <div class="metrics-section">
                <el-row :gutter="16">
                    <el-col :lg="8" :md="8" :sm="12" :xs="24">
                        <dealer-inout-count ref="inoutCountRef" />
                    </el-col>
                    <el-col :lg="8" :md="8" :sm="12" :xs="24">
                        <dealer-inventory-status ref="inventoryStatusRef" />
                    </el-col>
                    <el-col :lg="8" :md="8" :sm="24" :xs="24">
                        <dealer-alert-panel ref="alertPanelRef" />
                    </el-col>
                </el-row>
            </div>

            <!-- 图表与排行区域 -->
            <div class="charts-section">
                <el-row :gutter="16">
                    <el-col :lg="16" :md="24" :xs="24">
                        <dealer-trend-chart ref="trendChartRef" />
                    </el-col>
                    <el-col :lg="8" :md="24" :xs="24">
                        <dealer-product-ranking ref="productRankingRef" />
                    </el-col>
                </el-row>
            </div>

            <!-- 数据概览区域 -->
            <div class="overview-section">
                <el-row :gutter="16">
                    <el-col :lg="6" :md="12" :xs="24">
                        <div class="quick-stat-card">
                            <div class="stat-icon success">
                                <cl-svg name="check-circle" />
                            </div>
                            <div class="stat-content">
                                <div class="stat-value">98.5%</div>
                                <div class="stat-label">库存准确率</div>
                            </div>
                        </div>
                    </el-col>
                    <el-col :lg="6" :md="12" :xs="24">
                        <div class="quick-stat-card">
                            <div class="stat-icon warning">
                                <cl-svg name="clock" />
                            </div>
                            <div class="stat-content">
                                <div class="stat-value">2.3天</div>
                                <div class="stat-label">平均周转天数</div>
                            </div>
                        </div>
                    </el-col>
                    <el-col :lg="6" :md="12" :xs="24">
                        <div class="quick-stat-card">
                            <div class="stat-icon info">
                                <cl-svg name="trending-up" />
                            </div>
                            <div class="stat-content">
                                <div class="stat-value">+15.2%</div>
                                <div class="stat-label">月度增长率</div>
                            </div>
                        </div>
                    </el-col>
                    <el-col :lg="6" :md="12" :xs="24">
                        <div class="quick-stat-card">
                            <div class="stat-icon primary">
                                <cl-svg name="dollar-sign" />
                            </div>
                            <div class="stat-content">
                                <div class="stat-value">89.7%</div>
                                <div class="stat-label">资金周转率</div>
                            </div>
                        </div>
                    </el-col>
                </el-row>
            </div>
        </div>
    </el-scrollbar>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import { RefreshRight, Download } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';

defineOptions({
    name: 'dealer-dashboard'
});

import DealerInoutCount from '../components/dealer-inout-count.vue';
import DealerInventoryStatus from '../components/dealer-inventory-status.vue';
import DealerAlertPanel from '../components/dealer-alert-panel.vue';
import DealerTrendChart from '../components/dealer-trend-chart.vue';
import DealerProductRanking from '../components/dealer-product-ranking.vue';

// 组件引用
const inoutCountRef = ref();
const inventoryStatusRef = ref();
const alertPanelRef = ref();
const trendChartRef = ref();
const productRankingRef = ref();

const refreshing = ref(false);

// 刷新所有数据
async function refreshAllData() {
    try {
        refreshing.value = true;

        // 并行刷新所有组件数据
        await Promise.all([
            inoutCountRef.value?.refresh?.(),
            inventoryStatusRef.value?.refresh?.(),
            alertPanelRef.value?.refresh?.(),
            trendChartRef.value?.refresh?.(),
            productRankingRef.value?.refresh?.()
        ]);

        ElMessage.success('数据刷新成功');
    } catch (error) {
        console.error('刷新数据失败:', error);
        ElMessage.error('数据刷新失败，请稍后重试');
    } finally {
        refreshing.value = false;
    }
}

// 导出数据
async function exportData() {
    try {
        ElMessage.info('正在准备导出数据...');

        // 模拟导出过程
        await new Promise(resolve => setTimeout(resolve, 1000));

        // 创建虚拟下载链接
        const data = {
            timestamp: new Date().toISOString(),
            type: 'dealer-dashboard-report',
            data: '经销商数据报表内容...'
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `经销商数据报表_${new Date().toLocaleDateString()}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);

        ElMessage.success('报表导出成功');
    } catch (error) {
        console.error('导出失败:', error);
        ElMessage.error('报表导出失败，请稍后重试');
    }
}
</script>

<style lang="scss">
.dealer-dashboard {
    padding: 16px;
    background: #f8fafc;
    min-height: 100vh;

    // 页面头部样式
    .dashboard-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 24px;
        padding: 24px;
        background: var(--el-bg-color);
        border-radius: 12px;
        border: 1px solid var(--el-border-color-extra-light);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);

        .header-title {
            h2 {
                margin: 0 0 8px 0;
                font-size: 28px;
                font-weight: 700;
                color: var(--el-text-color-primary);
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                background-clip: text;
            }

            .subtitle {
                font-size: 14px;
                color: var(--el-text-color-secondary);
            }
        }

        .header-actions {
            display: flex;
            gap: 12px;
        }

        @media (max-width: 768px) {
            flex-direction: column;
            gap: 16px;
            text-align: center;

            .header-actions {
                width: 100%;
                justify-content: center;
            }
        }
    }

    // 区域间距
    .metrics-section,
    .charts-section,
    .overview-section {
        margin-bottom: 24px;
    }

    // 卡片基础样式
    .card {
        border-radius: 12px;
        margin-bottom: 0;
        border: 1px solid var(--el-border-color-extra-light);
        background-color: var(--el-bg-color);
        color: var(--el-text-color-primary);
        user-select: none;
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
        transition: all 0.3s ease;
        height: 100%;

        &:hover {
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
            transform: translateY(-2px);
        }

        &__header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 20px 24px 16px;
            min-height: auto;
            border-bottom: 1px solid var(--el-border-color-extra-light);

            .label {
                font-size: 16px;
                font-weight: 600;
                color: var(--el-text-color-primary);
            }

            .icon {
                font-size: 24px;
                background-color: var(--el-fill-color-light);
                padding: 8px;
                border-radius: 8px;
                color: var(--el-color-primary);
            }
        }

        &__container {
            padding: 20px 24px;
            min-height: auto;

            .num {
                font-size: 32px;
                font-weight: 700;
            }
        }

        &__footer {
            display: flex;
            align-items: center;
            height: auto;
            margin: 0;
            padding: 16px 24px;
            box-sizing: border-box;
            font-size: 13px;
            color: var(--el-text-color-secondary);
            background: var(--el-fill-color-lighter);
            border-radius: 0 0 12px 12px;

            .label {
                margin-right: 8px;
            }
        }
    }

    // 快速统计卡片
    .quick-stat-card {
        display: flex;
        align-items: center;
        padding: 20px;
        background: var(--el-bg-color);
        border-radius: 12px;
        border: 1px solid var(--el-border-color-extra-light);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
        transition: all 0.3s ease;
        height: 100%;

        &:hover {
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
            transform: translateY(-1px);
        }

        .stat-icon {
            width: 48px;
            height: 48px;
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-right: 16px;
            font-size: 20px;

            &.success {
                background: var(--el-color-success-light-9);
                color: var(--el-color-success);
            }

            &.warning {
                background: var(--el-color-warning-light-9);
                color: var(--el-color-warning);
            }

            &.info {
                background: var(--el-color-info-light-9);
                color: var(--el-color-info);
            }

            &.primary {
                background: var(--el-color-primary-light-9);
                color: var(--el-color-primary);
            }
        }

        .stat-content {
            flex: 1;

            .stat-value {
                font-size: 24px;
                font-weight: 700;
                color: var(--el-text-color-primary);
                line-height: 1.2;
                margin-bottom: 4px;
            }

            .stat-label {
                font-size: 13px;
                color: var(--el-text-color-secondary);
                line-height: 1.2;
            }
        }
    }

    // 响应式布局优化
    @media (max-width: 1200px) {
        .charts-section {
            .el-col:first-child {
                margin-bottom: 16px;
            }
        }
    }

    @media (max-width: 768px) {
        padding: 12px;

        .dashboard-header {
            padding: 20px;
            margin-bottom: 20px;
        }

        .metrics-section,
        .charts-section,
        .overview-section {
            margin-bottom: 20px;
        }

        .el-col {
            margin-bottom: 16px;

            &:last-child {
                margin-bottom: 0;
            }
        }

        .card {
            &__header {
                padding: 16px 20px 12px;
            }

            &__container {
                padding: 16px 20px;
            }

            &__footer {
                padding: 12px 20px;
            }
        }

        .quick-stat-card {
            padding: 16px;

            .stat-icon {
                width: 40px;
                height: 40px;
                margin-right: 12px;
                font-size: 18px;
            }

            .stat-content {
                .stat-value {
                    font-size: 20px;
                }
            }
        }
    }

    // 增强视觉层次
    .metrics-section {
        position: relative;

        &::before {
            content: '';
            position: absolute;
            top: -10px;
            left: 0;
            right: 0;
            height: 2px;
            background: linear-gradient(90deg, var(--el-color-primary) 0%, var(--el-color-success) 100%);
            border-radius: 1px;
        }
    }

    // 图表区域特殊样式
    .charts-section {
        .card {
            min-height: 500px;
        }
    }

    // 数据概览区域
    .overview-section {
        .el-row {
            .el-col {
                margin-bottom: 16px;

                &:last-child {
                    margin-bottom: 0;
                }

                @media (min-width: 1200px) {
                    margin-bottom: 0;
                }
            }
        }
    }
}
</style>

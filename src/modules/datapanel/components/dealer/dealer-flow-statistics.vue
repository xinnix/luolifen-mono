<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">进出库统计</h3>
            <div class="extra">
                <el-icon>
                    <operation />
                </el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value in">{{ stats.monthlyInbound }}</div>
                    <div class="metric-label">当月入库</div>
                    <div class="metric-trend positive">
                        <!-- <el-icon><caret-top /></el-icon> -->
                        <!-- {{ stats.inboundGrowth }}% -->
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value out">{{ stats.monthlyOutbound }}</div>
                    <div class="metric-label">当月出库</div>
                    <!-- <div class="metric-trend" :class="stats.outboundGrowth >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.outboundGrowth >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.outboundGrowth) }}%
                    </div> -->
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(totalFlow) }}</div>
                    <div class="metric-label">当月流转</div>
                    <div class="metric-trend positive">
                        <!-- <el-icon><caret-top /></el-icon> -->
                        <!-- {{ stats.monthlyGrowth }}% -->
                    </div>
                </div>
            </div>

            <!-- 进出库比例 -->
            <div class="flow-ratio">
                <div class="ratio-item">
                    <div class="ratio-header">
                        <span class="ratio-label">入库占比</span>
                        <span class="ratio-value">{{ (stats.monthlyInbound / totalFlow * 100).toFixed(2) }}%</span>
                    </div>
                    <div class="ratio-bar">
                        <div class="ratio-fill inbound"
                            :style="{ width: `${stats.monthlyInbound / totalFlow * 100}%` }"></div>
                    </div>
                </div>
                <div class="ratio-item">
                    <div class="ratio-header">
                        <span class="ratio-label">出库占比</span>
                        <span class="ratio-value">{{ (stats.monthlyOutbound / totalFlow * 100).toFixed(2) }}%</span>
                    </div>
                    <div class="ratio-bar">
                        <div class="ratio-fill outbound"
                            :style="{ width: `${stats.monthlyOutbound / totalFlow * 100}%` }"></div>
                    </div>
                </div>
            </div>

            <!-- 出入库最多产品 -->
            <div class="top-products">
                <h4 class="section-title">出入库产品统计</h4>

                <div class="products-grid">
                    <!-- 入库最多产品 -->
                    <div class="product-section">
                        <div class="section-header">
                            <el-icon class="icon-inbound">
                                <top />
                            </el-icon>
                            <span>入库最多产品</span>
                        </div>
                        <div class="product-list">
                            <div v-for="(item, index) in topInboundProducts.slice(0, 3)" :key="index"
                                class="product-item">
                                <div class="product-info">
                                    <div class="product-name">{{ item.productName }}</div>
                                    <div class="product-quantity">{{ item.quantity }} {{ item.unit }}</div>
                                </div>
                                <div class="product-bar">
                                    <div class="bar-fill inbound"
                                        :style="{ width: `${getPercentage(item.quantity, getMaxInboundQuantity())}%` }">
                                    </div>
                                </div>
                            </div>
                            <div v-if="!topInboundProducts.length" class="no-data">暂无数据</div>
                        </div>
                    </div>

                    <!-- 出库最多产品 -->
                    <div class="product-section">
                        <div class="section-header">
                            <el-icon class="icon-outbound">
                                <bottom />
                            </el-icon>
                            <span>出库最多产品</span>
                        </div>
                        <div class="product-list">
                            <div v-for="(item, index) in topOutboundProducts.slice(0, 3)" :key="index"
                                class="product-item">
                                <div class="product-info">
                                    <div class="product-name">{{ item.productName }}</div>
                                    <div class="product-quantity">{{ item.quantity }} {{ item.unit }}</div>
                                </div>
                                <div class="product-bar">
                                    <div class="bar-fill outbound"
                                        :style="{ width: `${getPercentage(item.quantity, getMaxOutboundQuantity())}%` }">
                                    </div>
                                </div>
                            </div>
                            <div v-if="!topOutboundProducts.length" class="no-data">暂无数据</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { Operation, CaretTop, CaretBottom, Top, Bottom } from '@element-plus/icons-vue';

interface FlowStats {
    monthlyInbound,
    monthlyOutbound
}

interface ProductItem {
    id: number;
    productName: string;
    quantity: number;
    unit: string;
}

// Props定义
const props = defineProps<{
    flowData?: any;
}>();

const stats = ref<FlowStats>({
    monthlyInbound: 0,
    monthlyOutbound: 0
});

const topInboundProducts = ref<ProductItem[]>([]);
const topOutboundProducts = ref<ProductItem[]>([]);

const formatNumber = (num: number): string => {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

// 计算百分比
const getPercentage = (value: number, max: number): number => {
    if (max === 0) return 0;
    return Math.min(100, (value / max) * 100);
};

// 获取入库产品最大数量
const getMaxInboundQuantity = (): number => {
    if (!topInboundProducts.value.length) return 0;
    return Math.max(...topInboundProducts.value.map(item => item.quantity));
};

// 获取出库产品最大数量
const getMaxOutboundQuantity = (): number => {
    if (!topOutboundProducts.value.length) return 0;
    return Math.max(...topOutboundProducts.value.map(item => item.quantity));
};

const totalFlow = computed(() => {
    return stats.value.monthlyInbound + stats.value.monthlyOutbound;
})

// 监听props变化，更新数据
watch(() => props.flowData, (newData) => {
    if (newData) {
        stats.value = {
            monthlyInbound: newData.monthlyInbound,
            monthlyOutbound: newData.monthlyOutbound,

        };

        // 更新出入库最多产品数据
        if (newData.topInboundProducts) {
            topInboundProducts.value = newData.topInboundProducts;
        } else {
            // 默认数据
            topInboundProducts.value = [
                { id: 1, productName: '高级润滑油', quantity: 120, unit: '桶' },
                { id: 2, productName: '机油滤清器', quantity: 85, unit: '个' },
                { id: 3, productName: '刹车片套装', quantity: 62, unit: '套' }
            ];
        }

        if (newData.topOutboundProducts) {
            topOutboundProducts.value = newData.topOutboundProducts;
        } else {
            // 默认数据
            topOutboundProducts.value = [
                { id: 1, productName: '空气滤清器', quantity: 98, unit: '个' },
                { id: 2, productName: '机油滤清器', quantity: 76, unit: '个' },
                { id: 3, productName: '刹车油', quantity: 45, unit: '瓶' }
            ];
        }
    } else {
        // 使用默认数据
        stats.value = {
            monthlyInbound: 0,
            monthlyOutbound: 0
        };

        // 默认产品数据
        topInboundProducts.value = [
            { id: 1, productName: '高级润滑油', quantity: 120, unit: '桶' },
            { id: 2, productName: '机油滤清器', quantity: 85, unit: '个' },
            { id: 3, productName: '刹车片套装', quantity: 62, unit: '套' }
        ];

        topOutboundProducts.value = [
            { id: 1, productName: '空气滤清器', quantity: 98, unit: '个' },
            { id: 2, productName: '机油滤清器', quantity: 76, unit: '个' },
            { id: 3, productName: '刹车油', quantity: 45, unit: '瓶' }
        ];
    }
}, { immediate: true });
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
            margin-bottom: 4px;

            &.in {
                color: var(--el-color-success);
            }

            &.out {
                color: var(--el-color-warning);
            }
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

.flow-ratio {
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);

    .ratio-item {
        margin-bottom: 16px;

        &:last-child {
            margin-bottom: 0;
        }

        .ratio-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;

            .ratio-label {
                font-size: 13px;
                color: var(--el-text-color-regular);
            }

            .ratio-value {
                font-size: 13px;
                font-weight: 600;
                color: var(--el-text-color-primary);
            }
        }

        .ratio-bar {
            height: 6px;
            background: var(--el-fill-color-light);
            border-radius: 3px;
            overflow: hidden;

            .ratio-fill {
                height: 100%;
                border-radius: 3px;
                transition: width 0.3s ease;

                &.inbound {
                    background: linear-gradient(90deg, var(--el-color-success-light-3), var(--el-color-success));
                }

                &.outbound {
                    background: linear-gradient(90deg, var(--el-color-warning-light-3), var(--el-color-warning));
                }
            }
        }
    }
}

.top-products {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--el-border-color-extra-light);

    .section-title {
        font-size: 14px;
        font-weight: 600;
        margin: 0 0 16px;
        color: var(--el-text-color-primary);
    }

    .products-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20px;

        @media (max-width: 768px) {
            grid-template-columns: 1fr;
            gap: 16px;
        }
    }

    .product-section {
        .section-header {
            display: flex;
            align-items: center;
            margin-bottom: 12px;
            font-size: 13px;
            font-weight: 500;
            color: var(--el-text-color-regular);

            .icon-inbound {
                color: var(--el-color-success);
                margin-right: 6px;
            }

            .icon-outbound {
                color: var(--el-color-warning);
                margin-right: 6px;
            }
        }

        .product-list {
            .product-item {
                margin-bottom: 10px;

                &:last-child {
                    margin-bottom: 0;
                }

                .product-info {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 4px;

                    .product-name {
                        font-size: 12px;
                        color: var(--el-text-color-regular);
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        max-width: 70%;
                    }

                    .product-quantity {
                        font-size: 12px;
                        font-weight: 500;
                        color: var(--el-text-color-primary);
                    }
                }

                .product-bar {
                    height: 4px;
                    background: var(--el-fill-color-light);
                    border-radius: 2px;
                    overflow: hidden;

                    .bar-fill {
                        height: 100%;
                        border-radius: 2px;
                        transition: width 0.3s ease;

                        &.inbound {
                            background: linear-gradient(90deg, var(--el-color-success-light-5), var(--el-color-success));
                        }

                        &.outbound {
                            background: linear-gradient(90deg, var(--el-color-warning-light-5), var(--el-color-warning));
                        }
                    }
                }
            }

            .no-data {
                text-align: center;
                padding: 10px;
                color: var(--el-text-color-secondary);
                font-size: 12px;
            }
        }
    }
}
</style>
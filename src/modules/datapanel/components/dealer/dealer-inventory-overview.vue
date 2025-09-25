<template>
    <div class="platform-card metric-card">
        <div class="platform-card__header">
            <h3 class="title">库存概览</h3>
            <div class="extra">
                <el-icon>
                    <box />
                </el-icon>
            </div>
        </div>
        <div class="platform-card__content">
            <div class="metrics-grid">
                <div class="metric-item">
                    <div class="metric-value">{{ stats.totalSku }}</div>
                    <div class="metric-label">SKU总数</div>
                    <div class="metric-trend positive">
                        <el-icon><caret-top /></el-icon>
                        {{ stats.skuGrowth }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatNumber(stats.totalInventory) }}</div>
                    <div class="metric-label">库存总量</div>
                    <div class="metric-trend" :class="stats.inventoryChange >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.inventoryChange >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.inventoryChange) }}%
                    </div>
                </div>
                <div class="metric-item">
                    <div class="metric-value">{{ formatMoney(stats.totalValue) }}</div>
                    <div class="metric-label">库存总值</div>
                    <div class="metric-trend" :class="stats.valueChange >= 0 ? 'positive' : 'negative'">
                        <el-icon v-if="stats.valueChange >= 0"><caret-top /></el-icon>
                        <el-icon v-else><caret-bottom /></el-icon>
                        {{ Math.abs(stats.valueChange) }}%
                    </div>
                </div>
            </div>

            <!-- 库存极值产品 -->
            <div class="inventory-extremes">
                <h4 class="section-title">库存产品统计</h4>

                <div class="products-grid">
                    <!-- 库存最高产品 -->
                    <div class="product-section">
                        <div class="section-header">
                            <el-icon class="icon-high">
                                <top />
                            </el-icon>
                            <span>高库存产品</span>
                        </div>
                        <div class="product-list">
                            <div v-for="product in highestProducts.slice(0, 5)" :key="product.productId"
                                class="product-item">
                                <div class="product-info">
                                    <div class="product-name">{{ product.productName }}</div>
                                    <div class="product-quantity">{{ formatNumber(product.currentStock) }}</div>
                                </div>
                            </div>
                            <div v-if="!highestProducts.length" class="no-data">暂无数据</div>
                        </div>
                    </div>

                    <!-- 库存最低产品 -->
                    <div class="product-section">
                        <div class="section-header">
                            <el-icon class="icon-low">
                                <bottom />
                            </el-icon>
                            <span>低库存产品</span>
                        </div>
                        <div class="product-list">
                            <div v-for="product in lowestProducts.slice(0, 5)" :key="product.productId"
                                class="product-item">
                                <div class="product-info">
                                    <div class="product-name">{{ product.productName }}</div>
                                    <div class="product-quantity">{{ formatNumber(product.currentStock) }}</div>
                                </div>
                            </div>
                            <div v-if="!lowestProducts.length" class="no-data">暂无数据</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, computed, watch } from 'vue';
import { Box, CaretTop, CaretBottom, Top, Bottom } from '@element-plus/icons-vue';

interface InventoryStats {
    totalSku: number;
    totalInventory: number;
    totalValue: number;
    skuGrowth: number;
    inventoryChange: number;
    valueChange: number;

}

interface InventoryExtreme {
    productId: number;
    productName: string;
    currentStock: number;
}

// Props定义
const props = defineProps<{
    overviewData?: any;
    inventoryExtremes?: any;
}>();

const stats = ref<InventoryStats>({
    totalSku: 0,
    totalInventory: 0,
    totalValue: 0,
    skuGrowth: 0,
    inventoryChange: 0,
    valueChange: 0,

});

interface Product {
    productId: number;
    productName: string;
    currentStock: number;
}

const highestProducts = ref<Product[]>([]);
const lowestProducts = ref<Product[]>([]);

const formatCurrency = (num: number): string => {
    return num.toLocaleString();
};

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

// 计算库存指示器宽度
const getStockIndicatorWidth = (product: Product, isHighStock: boolean): number => {
    // 找出高库存产品中的最高库存量，作为所有产品的基准
    const maxStock = Math.max(...highestProducts.value.map(p => p.currentStock));
    // 如果没有高库存产品数据，返回0
    if (maxStock === 0 || isNaN(maxStock)) return 0;

    // 计算当前产品相对于最高库存的百分比
    return (product.currentStock / maxStock) * 100;
};

// 监听props变化，更新数据
watch(() => props.overviewData, (newData) => {
    console.log(newData, 'overviewData');
    if (newData) {
        highestProducts.value = newData.highStockProducts || [];
        lowestProducts.value = newData.lowStockProducts || [];
        stats.value = {
            totalSku: newData.totalSku,
            totalInventory: newData.totalInventory,
            totalValue: newData.totalInventoryValue,
            skuGrowth: newData.trends.skuGrowth,
            inventoryChange: newData.trends.inventoryChange,
            valueChange: newData.trends.valueChange || newData.trends.inventoryChange,
        };
    } else {
        // 使用默认数据
        stats.value = {
            totalSku: 1280,
            totalInventory: 15680,
            totalValue: 3250000,
            skuGrowth: 8.5,
            inventoryChange: 15.8,
            valueChange: 12.6,
        };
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

.inventory-extremes {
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
    }

    .product-section {
        .section-header {
            display: flex;
            align-items: center;
            margin-bottom: 12px;
            font-size: 13px;
            font-weight: 500;
            color: var(--el-text-color-regular);

            .icon-high {
                color: var(--el-color-success);
                margin-right: 6px;
            }

            .icon-low {
                color: var(--el-color-warning);
                margin-right: 6px;
            }
        }

        .product-list {
            .product-item {
                    margin-bottom: 8px;
                    border-radius: 4px;
                    border-bottom: 1px solid var(--el-border-color-lighter);
                    transition: all 0.2s ease;


                    &:last-child {
                        margin-bottom: 0;
                        border-bottom: none;
                    }

                    &:hover {
                        background: var(--el-fill-color-light);
                    }

                    .product-info {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        padding: 12px 0;
                        height: 32px;
                        line-height: 32px;

                        .product-name {
                            font-size: 13px;
                            color: var(--el-text-color-primary);
                            white-space: nowrap;
                            overflow: hidden;
                            text-overflow: ellipsis;
                            max-width: 75%;
                        }

                        .product-quantity {
                            font-size: 13px;
                            font-weight: 600;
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

@media (max-width: 768px) {
    .metrics-grid {
        grid-template-columns: 1fr;
        gap: 12px;
    }

    .metric-item {
        padding: 16px;

        .metric-value {
            font-size: 20px;
        }
    }

    .inventory-extremes {
        .products-grid {
            grid-template-columns: 1fr;
            gap: 16px;
        }

        .product-section {
            .product-item {
                padding: 12px;
            }
        }
    }
}
</style>
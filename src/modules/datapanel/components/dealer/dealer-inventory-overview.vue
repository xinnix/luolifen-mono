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
                <!-- 库存最高产品 -->
                <div class="extreme-section">
                    <h5 class="section-title">库存最高产品</h5>
                    <div class="product-list">
                        <div v-for="product in highestProducts.slice(0, 3)" :key="product.productId"
                            class="product-item">
                            <div class="product-info">
                                <div class="product-name">{{ product.productName }}</div>
                            </div>
                            <div class="product-stock">
                                <div class="stock-quantity">{{ formatNumber(product.currentStock) }}</div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 库存最低产品 -->
                <div class="extreme-section">
                    <h5 class="section-title">库存最低产品</h5>
                    <div class="product-list">
                        <div v-for="product in lowestProducts.slice(0, 3)" :key="product.productId"
                            class="product-item">
                            <div class="product-info">
                                <div class="product-name">{{ product.productName }}</div>
                            </div>
                            <div class="product-stock">
                                <div class="stock-quantity">{{ formatNumber(product.currentStock) }}</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, computed, watch } from 'vue';
import { Box, CaretTop, CaretBottom } from '@element-plus/icons-vue';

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
    normalStock: 0,
    lowStock: 0,
    outOfStock: 0
});

interface Product {
    productId: number;
    productName: string;
    category: string;
    currentStock: number;
    stockValue: number;
    unitPrice: number;
    lastUpdated: string;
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

// 监听props变化，更新数据
watch(() => props.overviewData, (newData) => {
    if (newData) {
        stats.value = {
            totalSku: newData.totalSku,
            totalInventory: newData.totalInventory,
            totalValue: newData.totalInventoryValue,
            skuGrowth: newData.trends.skuGrowth,
            inventoryChange: newData.trends.inventoryChange,
            valueChange: newData.trends.valueChange || newData.trends.inventoryChange,
            normalStock: newData.stockDistribution.normal,
            lowStock: newData.stockDistribution.low,
            outOfStock: newData.stockDistribution.out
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
            normalStock: 1159,
            lowStock: 118,
            outOfStock: 3
        };
    }
}, { immediate: true });

watch(() => props.inventoryExtremes, (newData) => {
    if (newData) {
        highestProducts.value = newData.highestInventory || [];
        lowestProducts.value = newData.lowestInventory || [];
    } else {
        // 使用默认数据
        highestProducts.value = [
            {
                productId: 1001,
                productName: '雅诗兰黛小棕瓶精华',
                category: '护肤品',
                currentStock: 2850,
                stockValue: 1425000,
                unitPrice: 500,
                lastUpdated: '2024-01-15 14:30'
            },
            {
                productId: 1002,
                productName: 'SK-II神仙水',
                category: '护肤品',
                currentStock: 1680,
                stockValue: 2352000,
                unitPrice: 1400,
                lastUpdated: '2024-01-15 12:15'
            },
            {
                productId: 1003,
                productName: '兰蔻小黑瓶精华',
                category: '护肤品',
                currentStock: 3200,
                stockValue: 2240000,
                unitPrice: 700,
                lastUpdated: '2024-01-15 16:45'
            }
        ];

        lowestProducts.value = [
            {
                productId: 2001,
                productName: '迪奥烈艳蓝金唇膏',
                category: '彩妆',
                currentStock: 8,
                stockValue: 2800,
                unitPrice: 350,
                lastUpdated: '2024-01-15 09:30'
            },
            {
                productId: 2002,
                productName: '阿玛尼红管唇釉',
                category: '彩妆',
                currentStock: 12,
                stockValue: 4800,
                unitPrice: 400,
                lastUpdated: '2024-01-15 10:15'
            },
            {
                productId: 2003,
                productName: '娇兰帝皇蜂姿面霜',
                category: '护肤品',
                currentStock: 15,
                stockValue: 22500,
                unitPrice: 1500,
                lastUpdated: '2024-01-15 14:20'
            }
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
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-top: 16px;
}

.extreme-section {
    flex: 1;
    background: #f8fafc;
    border-radius: 8px;
    padding: 16px;
}

.section-title {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-regular);
    margin: 0 0 8px 0;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--el-border-color-extra-light);
}

.product-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.product-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 10px;
    background: white;
    border-radius: 4px;
    border: 1px solid #e5e7eb;
    transition: all 0.2s ease;
    min-height: 32px;
}

.product-item:hover {
    border-color: #3b82f6;
    box-shadow: 0 2px 4px rgba(59, 130, 246, 0.1);
}

.product-info {
    flex: 1;
    min-width: 0;
}

.product-name {
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-primary);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.product-stock {
    text-align: right;
    min-width: 50px;
}

.stock-quantity {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-color-primary);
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
        flex-direction: column;
        gap: 16px;
    }

    .extreme-section {
        padding: 16px;
    }

    .section-title {
        font-size: 14px;
    }

    .product-item {
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
    }

    .product-stock {
        text-align: left;
        width: 100%;
    }
}
</style>
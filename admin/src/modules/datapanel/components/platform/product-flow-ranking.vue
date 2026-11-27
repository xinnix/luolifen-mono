<template>
    <div class="platform-card">
        <div class="platform-card__header">
            <h3 class="title">产品流转排行</h3>
            <div class="extra">
                <el-segmented v-model="activeTab" :options="tabOptions" size="small" />
            </div>
        </div>
        <div class="platform-card__content">
            <div class="ranking-list">
                <div 
                    v-for="(product, index) in currentProducts" 
                    :key="product.id"
                    class="ranking-item"
                    :class="{ 'top-three': index < 3 }"
                >
                    <div class="rank-info">
                        <div class="rank-number" :class="getRankClass(index)">
                            {{ index + 1 }}
                        </div>
                        <div class="product-info">
                            <div class="product-name">{{ product.name }}</div>
                            <div class="product-category">{{ product.category }}</div>
                        </div>
                    </div>
                    <div class="flow-data">
                        <div class="flow-value">{{ formatNumber(product.flowCount) }}</div>
                        <div class="flow-trend" :class="getTrendClass(product.trend)">
                            <el-icon v-if="product.trend > 0"><caret-top /></el-icon>
                            <el-icon v-else-if="product.trend < 0"><caret-bottom /></el-icon>
                            <el-icon v-else><minus /></el-icon>
                            {{ Math.abs(product.trend) }}%
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="ranking-summary">
                <div class="summary-item">
                    <span class="label">快速流转</span>
                    <span class="value success">{{ summary.fastFlow }}</span>
                </div>
                <div class="summary-item">
                    <span class="label">正常流转</span>
                    <span class="value">{{ summary.normalFlow }}</span>
                </div>
                <div class="summary-item">
                    <span class="label">缓慢流转</span>
                    <span class="value warning">{{ summary.slowFlow }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';
import { CaretTop, CaretBottom, Minus } from '@element-plus/icons-vue';
import { useCool } from '/@/cool';

const { service } = useCool();

interface Product {
    id: string;
    name: string;
    category: string;
    flowCount: number;
    trend: number;
    speed: 'fast' | 'normal' | 'slow';
}

interface Summary {
    fastFlow: number;
    normalFlow: number;
    slowFlow: number;
}

const activeTab = ref('hottest');
const tabOptions = [
    { label: '热销产品', value: 'hottest' },
    { label: '滞销产品', value: 'slowest' }
];

const hottestProducts = ref<Product[]>([]);
const slowestProducts = ref<Product[]>([]);
const summary = ref<Summary>({
    fastFlow: 0,
    normalFlow: 0,
    slowFlow: 0
});

const currentProducts = computed(() => {
    return activeTab.value === 'hottest' ? hottestProducts.value : slowestProducts.value;
});

const formatNumber = (num: number): string => {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
};

const getRankClass = (index: number): string => {
    if (index === 0) return 'rank-first';
    if (index === 1) return 'rank-second';
    if (index === 2) return 'rank-third';
    return 'rank-normal';
};

const getTrendClass = (trend: number): string => {
    if (trend > 0) return 'trend-up';
    if (trend < 0) return 'trend-down';
    return 'trend-stable';
};

const loadData = async () => {
    try {
        // 获取热销产品数据
        const hotRes = await service.datapanel.platformDashboard.productFlowRanking({ rankingType: 'hot' });
        hottestProducts.value = hotRes.map((item: any) => ({
            id: item.rank.toString(),
            name: item.productName,
            category: item.category,
            flowCount: item.flowCount,
            trend: item.trend,
            speed: item.turnoverRate > 80 ? 'fast' : item.turnoverRate > 50 ? 'normal' : 'slow'
        }));
        
        // 获取滞销产品数据
        const slowRes = await service.datapanel.platformDashboard.productFlowRanking({ rankingType: 'slow' });
        slowestProducts.value = slowRes.map((item: any) => ({
            id: item.rank.toString(),
            name: item.productName,
            category: item.category,
            flowCount: item.flowCount,
            trend: item.trend,
            speed: 'slow'
        }));
        
        // 计算汇总数据
        const allProducts = [...hottestProducts.value, ...slowestProducts.value];
        summary.value = {
            fastFlow: allProducts.filter(p => p.speed === 'fast').length,
            normalFlow: allProducts.filter(p => p.speed === 'normal').length,
            slowFlow: allProducts.filter(p => p.speed === 'slow').length
        };
        
    } catch (error) {
        console.error('加载产品流转排行数据失败:', error);
        // 发生错误时使用默认数据
        hottestProducts.value = [];
        slowestProducts.value = [];
        summary.value = {
            fastFlow: 0,
            normalFlow: 0,
            slowFlow: 0
        };
    }
};

onMounted(() => {
    loadData();
});
</script>

<style lang="scss" scoped>
.ranking-list {
    max-height: 400px;
    overflow-y: auto;
    margin-bottom: 20px;
    
    .ranking-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 0;
        border-bottom: 1px solid var(--el-border-color-extra-light);
        
        &:last-child {
            border-bottom: none;
        }
        
        &.top-three {
            background: linear-gradient(90deg, rgba(64, 158, 255, 0.05) 0%, transparent 100%);
            margin: 0 -12px;
            padding: 12px;
            border-radius: 8px;
        }
        
        .rank-info {
            display: flex;
            align-items: center;
            gap: 12px;
            flex: 1;
            
            .rank-number {
                width: 28px;
                height: 28px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 12px;
                font-weight: 600;
                color: white;
                
                &.rank-first {
                    background: linear-gradient(45deg, #FFD700, #FFA500);
                }
                
                &.rank-second {
                    background: linear-gradient(45deg, #C0C0C0, #808080);
                }
                
                &.rank-third {
                    background: linear-gradient(45deg, #CD7F32, #8B4513);
                }
                
                &.rank-normal {
                    background: var(--el-color-info);
                }
            }
            
            .product-info {
                flex: 1;
                
                .product-name {
                    font-size: 14px;
                    font-weight: 500;
                    color: var(--el-text-color-primary);
                    margin-bottom: 2px;
                }
                
                .product-category {
                    font-size: 12px;
                    color: var(--el-text-color-regular);
                }
            }
        }
        
        .flow-data {
            text-align: right;
            
            .flow-value {
                font-size: 16px;
                font-weight: 600;
                color: var(--el-text-color-primary);
                margin-bottom: 2px;
            }
            
            .flow-trend {
                font-size: 11px;
                display: flex;
                align-items: center;
                justify-content: flex-end;
                gap: 2px;
                
                &.trend-up {
                    color: var(--el-color-success);
                }
                
                &.trend-down {
                    color: var(--el-color-danger);
                }
                
                &.trend-stable {
                    color: var(--el-text-color-regular);
                }
            }
        }
    }
}

.ranking-summary {
    display: flex;
    justify-content: space-around;
    padding: 16px 0;
    background: var(--el-fill-color-extra-light);
    border-radius: 8px;
    
    .summary-item {
        text-align: center;
        
        .label {
            display: block;
            font-size: 12px;
            color: var(--el-text-color-regular);
            margin-bottom: 4px;
        }
        
        .value {
            font-size: 18px;
            font-weight: 600;
            color: var(--el-text-color-primary);
            
            &.success {
                color: var(--el-color-success);
            }
            
            &.warning {
                color: var(--el-color-warning);
            }
        }
    }
}

@media (max-width: 768px) {
    .ranking-list {
        .ranking-item {
            &.top-three {
                margin: 0 -8px;
                padding: 8px;
            }
            
            .rank-info {
                gap: 8px;
                
                .rank-number {
                    width: 24px;
                    height: 24px;
                }
            }
        }
    }
}
</style>
<template>
    <div class="dealer-product-ranking">
        <div class="card">
            <div class="card__header">
                <span class="label">商品流转排行</span>
                <cl-select-button v-model="rankType" :options="rankOptions" @change="onRankTypeChange" size="small" />
            </div>

            <div class="card__container">
                <div class="ranking-list">
                    <div class="ranking-item" v-for="(item, index) in currentRankingData" :key="item.id"
                        :class="{ 'top-three': index < 3 }">
                        <div class="rank-number" :class="getRankClass(index)">
                            {{ index + 1 }}
                        </div>
                        <div class="product-info">
                            <div class="product-image">
                                <img :src="item.image" :alt="item.name" />
                            </div>
                            <div class="product-details">
                                <div class="product-name">{{ item.name }}</div>
                                <div class="product-category">{{ item.category }}</div>
                            </div>
                        </div>
                        <div class="rank-value">
                            <div class="value-number">{{ item.value }}</div>
                            <div class="value-unit">{{ rankType === 'inbound' ? '件' : '件' }}</div>
                        </div>
                        <div class="rank-trend" :class="item.trend">
                            <el-icon v-if="item.trend === 'up'">
                                <arrow-up />
                            </el-icon>
                            <el-icon v-else-if="item.trend === 'down'">
                                <arrow-down />
                            </el-icon>
                            <el-icon v-else>
                                <minus />
                            </el-icon>
                        </div>
                    </div>
                </div>

                <div class="ranking-summary" v-if="currentRankingData.length === 0">
                    <el-empty description="暂无数据" />
                </div>
            </div>

            <div class="card__footer">
                <span class="mr-2">统计周期</span>
                <span>近7天</span>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ArrowUp, ArrowDown, Minus } from '@element-plus/icons-vue';
import { computed, onMounted, ref } from 'vue';

const rankType = ref('inbound');

const rankOptions = [
    { label: '入库排行', value: 'inbound' },
    { label: '出库排行', value: 'outbound' }
];

const inboundRanking = ref([
    {
        id: 1,
        name: '营林若出水芙蓉霜 50ml',
        category: '面霜',
        image: '/static/product1.jpg',
        value: 2856,
        trend: 'up'
    },
    {
        id: 2,
        name: '营林若精华液 30ml',
        category: '精华',
        image: '/static/product2.jpg',
        value: 2234,
        trend: 'up'
    },
    {
        id: 3,
        name: '营林若防晒霜 50ml',
        category: '防晒',
        image: '/static/product3.jpg',
        value: 1876,
        trend: 'down'
    },
    {
        id: 4,
        name: '营林若修护面膜',
        category: '面膜',
        image: '/static/product4.jpg',
        value: 1654,
        trend: 'stable'
    },
    {
        id: 5,
        name: '营林若控油洁面',
        category: '洁面',
        image: '/static/product5.jpg',
        value: 1432,
        trend: 'up'
    }
]);

const outboundRanking = ref([
    {
        id: 1,
        name: '营林若精华液 30ml',
        category: '精华',
        image: '/static/product2.jpg',
        value: 3120,
        trend: 'up'
    },
    {
        id: 2,
        name: '营林若出水芙蓉霜 50ml',
        category: '面霜',
        image: '/static/product1.jpg',
        value: 2890,
        trend: 'up'
    },
    {
        id: 3,
        name: '营林若修护面膜',
        category: '面膜',
        image: '/static/product4.jpg',
        value: 2234,
        trend: 'stable'
    },
    {
        id: 4,
        name: '营林若防晒霜 50ml',
        category: '防晒',
        image: '/static/product3.jpg',
        value: 1998,
        trend: 'down'
    },
    {
        id: 5,
        name: '营林若保湿乳液',
        category: '乳液',
        image: '/static/product6.jpg',
        value: 1765,
        trend: 'up'
    }
]);

const currentRankingData = computed(() => {
    return rankType.value === 'inbound' ? inboundRanking.value : outboundRanking.value;
});

function getRankClass(index: number) {
    if (index === 0) return 'rank-first';
    if (index === 1) return 'rank-second';
    if (index === 2) return 'rank-third';
    return 'rank-normal';
}

function onRankTypeChange() {
    // 可以在这里调用API刷新数据
    console.log('Rank type changed to:', rankType.value);
}

// 刷新数据方法供外部调用
function refresh() {
    console.log('刷新商品排行数据');
    // 这里可以添加实际的数据刷新逻辑
}

onMounted(() => {
    // 初始化数据
});

defineExpose({
    refresh
});
</script>

<style lang="scss" scoped>
.dealer-product-ranking {
    .ranking-list {
        max-height: 400px;
        overflow-y: auto;
    }

    .ranking-item {
        display: flex;
        align-items: center;
        padding: 12px 0;
        border-bottom: 1px solid var(--el-border-color-extra-light);
        transition: all 0.3s ease;

        &:hover {
            background: var(--el-fill-color-lighter);
        }

        &.top-three {
            background: linear-gradient(90deg, var(--el-fill-color-light) 0%, transparent 100%);
        }

        &:last-child {
            border-bottom: none;
        }
    }

    .rank-number {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: bold;
        font-size: 14px;
        margin-right: 15px;

        &.rank-first {
            background: linear-gradient(135deg, #FFD700 0%, #FFA500 100%);
            color: #fff;
        }

        &.rank-second {
            background: linear-gradient(135deg, #C0C0C0 0%, #A9A9A9 100%);
            color: #fff;
        }

        &.rank-third {
            background: linear-gradient(135deg, #CD7F32 0%, #B8860B 100%);
            color: #fff;
        }

        &.rank-normal {
            background: var(--el-fill-color);
            color: var(--el-text-color-secondary);
        }
    }

    .product-info {
        display: flex;
        align-items: center;
        flex: 1;
        margin-right: 15px;

        .product-image {
            width: 40px;
            height: 40px;
            border-radius: 6px;
            overflow: hidden;
            margin-right: 12px;

            img {
                width: 100%;
                height: 100%;
                object-fit: cover;
            }
        }

        .product-details {
            flex: 1;

            .product-name {
                font-size: 14px;
                font-weight: 500;
                color: var(--el-text-color-primary);
                line-height: 1.2;
                margin-bottom: 4px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .product-category {
                font-size: 12px;
                color: var(--el-text-color-secondary);
            }
        }
    }

    .rank-value {
        text-align: right;
        margin-right: 15px;

        .value-number {
            font-size: 18px;
            font-weight: bold;
            color: var(--el-color-primary);
            line-height: 1;
        }

        .value-unit {
            font-size: 12px;
            color: var(--el-text-color-secondary);
        }
    }

    .rank-trend {
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;

        &.up {
            color: var(--el-color-success);
        }

        &.down {
            color: var(--el-color-danger);
        }

        &.stable {
            color: var(--el-text-color-secondary);
        }

        .el-icon {
            font-size: 16px;
        }
    }

    .ranking-summary {
        padding: 40px 0;
        text-align: center;
    }
}
</style>
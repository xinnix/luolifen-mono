<template>
    <div class="dealer-inventory-status">
        <div class="card">
            <div class="card__header">
                <span class="label">库存概况</span>
                <cl-svg name="goods" class="icon" />
            </div>

            <div class="card__container">
                <div class="inventory-overview">
                    <div class="overview-item">
                        <div class="overview-number">
                            <cl-number :value="data.totalSku" class="num" />
                        </div>
                        <div class="overview-label">SKU总数</div>
                    </div>
                    <div class="overview-item">
                        <div class="overview-number">
                            <cl-number :value="data.totalQuantity" class="num" />
                        </div>
                        <div class="overview-label">库存总量</div>
                    </div>
                    <div class="overview-item">
                        <div class="overview-number">
                            <cl-number :value="data.totalValue" class="num" format="currency" />
                        </div>
                        <div class="overview-label">库存价值</div>
                    </div>
                </div>

                <div class="inventory-status">
                    <div class="status-item normal">
                        <div class="status-icon">
                            <el-icon>
                                <check />
                            </el-icon>
                        </div>
                        <div class="status-info">
                            <div class="status-count">{{ data.normalCount }}</div>
                            <div class="status-label">正常库存</div>
                        </div>
                    </div>
                    <div class="status-item warning">
                        <div class="status-icon">
                            <el-icon>
                                <warning />
                            </el-icon>
                        </div>
                        <div class="status-info">
                            <div class="status-count">{{ data.lowStockCount }}</div>
                            <div class="status-label">库存不足</div>
                        </div>
                    </div>
                    <div class="status-item danger">
                        <div class="status-icon">
                            <el-icon>
                                <close />
                            </el-icon>
                        </div>
                        <div class="status-info">
                            <div class="status-count">{{ data.outOfStockCount }}</div>
                            <div class="status-label">缺货商品</div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="card__footer">
                <span class="mr-2">最近更新</span>
                <span>{{ data.lastUpdateTime }}</span>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { Check, Warning, Close } from '@element-plus/icons-vue';
import { onMounted, ref } from 'vue';
import dayjs from 'dayjs';

const data = ref({
    totalSku: 0,
    totalQuantity: 0,
    totalValue: 0,
    normalCount: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    lastUpdateTime: ''
});

async function fetchData() {
    try {
        // 模拟API请求延迟
        await new Promise(resolve => setTimeout(resolve, 300));

        // 模拟数据，实际应该调用API
        data.value = {
            totalSku: 1286,
            totalQuantity: 45698,
            totalValue: 2568900,
            normalCount: 1180,
            lowStockCount: 86,
            outOfStockCount: 20,
            lastUpdateTime: dayjs().format('MM-DD HH:mm')
        };
    } catch (error) {
        console.error('获取库存数据失败:', error);
    }
}

// 刷新数据
function refresh() {
    fetchData();
}

onMounted(() => {
    fetchData();
});

defineExpose({
    refresh
});
</script>

<style lang="scss" scoped>
.dealer-inventory-status {
    .inventory-overview {
        display: flex;
        justify-content: space-between;
        margin-bottom: 20px;
        padding-bottom: 20px;
        border-bottom: 1px solid var(--el-border-color-light);
    }

    .overview-item {
        text-align: center;
        flex: 1;

        .overview-number {
            .num {
                font-size: 28px;
                font-weight: bold;
                color: var(--el-color-primary);
            }
        }

        .overview-label {
            font-size: 12px;
            color: var(--el-text-color-secondary);
            margin-top: 5px;
        }
    }

    .inventory-status {
        display: flex;
        justify-content: space-between;
        gap: 10px;
    }

    .status-item {
        display: flex;
        align-items: center;
        flex: 1;
        padding: 10px;
        border-radius: 8px;
        background: var(--el-fill-color-lighter);

        .status-icon {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-right: 10px;

            .el-icon {
                font-size: 20px;
            }
        }

        .status-info {
            flex: 1;

            .status-count {
                font-size: 20px;
                font-weight: bold;
                line-height: 1;
            }

            .status-label {
                font-size: 12px;
                color: var(--el-text-color-secondary);
                margin-top: 2px;
            }
        }

        &.normal {
            .status-icon {
                background: var(--el-color-success-light-9);
                color: var(--el-color-success);
            }

            .status-count {
                color: var(--el-color-success);
            }
        }

        &.warning {
            .status-icon {
                background: var(--el-color-warning-light-9);
                color: var(--el-color-warning);
            }

            .status-count {
                color: var(--el-color-warning);
            }
        }

        &.danger {
            .status-icon {
                background: var(--el-color-danger-light-9);
                color: var(--el-color-danger);
            }

            .status-count {
                color: var(--el-color-danger);
            }
        }
    }
}
</style>
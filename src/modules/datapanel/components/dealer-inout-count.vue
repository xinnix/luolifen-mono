<template>
    <div class="dealer-inout-count">
        <div class="card">
            <div class="card__header">
                <span class="label">出入库流转单</span>
                <cl-svg name="document" class="icon" />
            </div>

            <div class="card__container">
                <div class="count-section">
                    <div class="count-item">
                        <cl-number :value="data.inCount" class="num in-count" />
                        <span class="count-label">入库单</span>
                    </div>
                    <div class="count-item">
                        <cl-number :value="data.outCount" class="num out-count" />
                        <span class="count-label">出库单</span>
                    </div>
                </div>

                <div class="total-section">
                    <span class="total-label">总计</span>
                    <cl-number :value="data.totalCount" class="total-num" />
                </div>
            </div>

            <div class="card__footer">
                <span class="mr-2">今日新增</span>
                <span class="today-count">{{ data.todayCount }}</span>
                <div class="rise" v-if="data.changeRate > 0">
                    <el-icon>
                        <top-right />
                    </el-icon>
                    <span>+{{ data.changeRate }}%</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { TopRight } from '@element-plus/icons-vue';
import { onMounted, reactive, ref } from 'vue';

// 定义数据类型
interface InOutFlowData {
    inCount: number;
    outCount: number;
    totalCount: number;
    todayCount: number;
    changeRate: number;
}

const loading = ref(false);
const data = reactive<InOutFlowData>({
    inCount: 0,
    outCount: 0,
    totalCount: 0,
    todayCount: 0,
    changeRate: 0
});

// 获取数据
async function fetchData() {
    try {
        loading.value = true;

        // 模拟API请求延迟
        await new Promise(resolve => setTimeout(resolve, 500));

        // 使用模拟数据
        Object.assign(data, {
            inCount: 1250,
            outCount: 980,
            totalCount: 2230,
            todayCount: 45,
            changeRate: 12.5
        });
    } catch (error) {
        console.error('获取出入库数据失败:', error);
        // 使用模拟数据作为后备
        Object.assign(data, {
            inCount: 1250,
            outCount: 980,
            totalCount: 2230,
            todayCount: 45,
            changeRate: 12.5
        });
    } finally {
        loading.value = false;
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
.dealer-inout-count {
    .count-section {
        display: flex;
        justify-content: space-between;
        margin-bottom: 20px;
    }

    .count-item {
        text-align: center;
        flex: 1;

        .num {
            font-size: 24px;
            font-weight: bold;
            display: block;
            margin-bottom: 5px;

            &.in-count {
                color: var(--el-color-success);
            }

            &.out-count {
                color: var(--el-color-warning);
            }
        }

        .count-label {
            font-size: 12px;
            color: var(--el-text-color-secondary);
        }
    }

    .total-section {
        text-align: center;
        padding: 10px 0;
        border-top: 1px solid var(--el-border-color-light);

        .total-label {
            font-size: 12px;
            color: var(--el-text-color-secondary);
            margin-right: 10px;
        }

        .total-num {
            font-size: 28px;
            font-weight: bold;
            color: var(--el-color-primary);
        }
    }

    .today-count {
        color: var(--el-color-primary);
        font-weight: bold;
    }

    .rise {
        display: inline-flex;
        align-items: center;
        margin-left: 10px;
        color: var(--el-color-success);
    }
}
</style>
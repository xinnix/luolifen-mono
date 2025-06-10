<template>
    <div class="tracing-container p-4">
        <el-card shadow="never">
            <template #header>
                <div class="card-header">
                    <span>产品/箱码溯源查询</span>
                </div>
            </template>
            <div class="search-section mb-4 flex items-center">
                <el-input v-model="searchCode" placeholder="请输入要查询的产品码或箱码" clearable class="flex-grow mr-2"
                    @keyup.enter="searchTrace" />
                <el-button type="primary" :loading="loading" @click="searchTrace">查询</el-button>
            </div>

            <div v-loading="loading" class="result-section">
                <template v-if="tracingResult">
                    <el-descriptions :title="tracingResult.isBoxCode ? '箱码信息' : '产品信息'" :column="2" border class="mb-4">
                        <el-descriptions-item label="查询码">{{ tracingResult.code }}</el-descriptions-item>
                        <el-descriptions-item label="品牌名称">{{ brandName }}</el-descriptions-item>
                        <el-descriptions-item label="产品名称">{{ productName }}</el-descriptions-item>
                        <el-descriptions-item label="当前状态" :span="2">
                            <el-tag :type="currentStatusTagType">{{ currentStatusDescription }}</el-tag>
                        </el-descriptions-item>
                        <!-- 销售信息展示 -->
                        <template v-if="tracingResult.itemcode?.soldTime">
                            <el-descriptions-item label="售出时间">{{ tracingResult.itemcode.soldTime
                            }}</el-descriptions-item>
                            <el-descriptions-item label="购买人">{{ tracingResult.buyer?.nickname || '微信用户'
                            }}</el-descriptions-item>
                            <el-descriptions-item label="购买人电话" v-if="tracingResult.buyer?.phone">{{
                                tracingResult.buyer?.phone }}</el-descriptions-item>
                            <el-descriptions-item label="推荐人" v-if="tracingResult.recommender">
                                {{ tracingResult.recommender?.name }}
                                <span v-if="tracingResult.recommender?.phone"> ({{
                                    tracingResult.recommender?.phone }})</span>
                            </el-descriptions-item>
                        </template>
                    </el-descriptions>

                    <el-card>
                        <template #header>
                            <div class="card-header">
                                <span>流转历史</span>
                            </div>
                        </template>
                        <el-timeline v-if="timelineEvents.length > 0">
                            <el-timeline-item v-for="(item, index) in timelineEvents" :key="index"
                                :timestamp="item.timestamp" :type="item.type || 'primary'" :icon="item.icon"
                                placement="top">
                                <el-card>
                                    <h4>{{ item.title }}</h4>
                                    <p v-if="item.content">{{ item.content }}</p>
                                    <p v-if="item.operator">操作人: {{ item.operator }}</p>
                                    <p v-if="item.remark">备注: {{ item.remark }}</p>
                                </el-card>
                            </el-timeline-item>
                        </el-timeline>
                        <el-empty v-else description="暂无流转历史记录"></el-empty>
                    </el-card>
                </template>
                <el-empty v-else description="请输入条码进行查询"></el-empty>
            </div>
        </el-card>
    </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';
import { ArrowUpBold, ArrowDownBold, Box, Goods, ShoppingCart, User } from '@element-plus/icons-vue'; // 引入图标

defineOptions({
    name: "itemcode-tracing"
});

interface Transfer {
    id: number;
    transferOrderNumber: string;
    fromDealerId: number;
    fromDealerName: string;
    toDealerId: number;
    toDealerName: string;
    transferStartTime: string;
    transferConfirmTime: string | null;
    remark: string | null;
    status: number; // 0: 流转中, 1: 已完成
    senderId: number;
    senderName: string;
    receiverId: number | null;
    receiverName: string | null;
    logisticsNo: string | null;
    logisticsCompany: string | null;
    productCodes: string | null; // JSON string or comma-separated
    boxCodes: string | null; // JSON string or comma-separated
    createTime: string;
    updateTime: string;
}

interface ItemCode {
    id: number;
    codeValue: string;
    productId: number;
    productName?: string; // 假设存在
    brandName?: string; // 假设存在
    batchId: number;
    packStatus: number; // 1: 已打包, 0: 未打包
    relatedBoxCode: string | null;
    soldTime?: string; // 售出时间
    buyerName?: string; // 购买人姓名
    buyerPhone?: string; // 购买人电话
    recommenderName?: string; // 推荐人姓名
    recommenderPhone?: string; // 推荐人电话
    // ... 其他字段
}

interface PackLog {
    id: number;
    boxCode: string;
    productId: number;
    productName?: string; // 假设存在
    brandName?: string; // 假设存在
    productCodes: string[]; // 产品码列表
    status: number; // 1: 整包, 2: 已拆包
    packTime?: string; // 打包时间
    packOperator?: string; // 打包操作员
    // ... 其他字段
}

interface TracingResult {
    code: string;
    isBoxCode: boolean;
    transfers: Transfer[];
    itemcode: ItemCode | null;
    packlog: PackLog | null;
    buyer: any | null;
    recommender: any | null;
}

const { service } = useCool();
const searchCode = ref('');
const loading = ref(false);
const tracingResult = ref<TracingResult | null>(null); // 使用定义的接口

// 查询溯源信息
async function searchTrace() {
    if (!searchCode.value) {
        ElMessage.warning('请输入要查询的条码');
        return;
    }
    loading.value = true;
    tracingResult.value = null; // 清空旧结果
    try {
        // 调用后端服务获取溯源信息
        const res = await service.inventory.transfer.getTraceInfo({
            code: searchCode.value
        });
        console.log('res', res);
        if (res && res.transfers) {
            // 对流转记录按开始时间升序排序（最早的在前）
            res.transfers.sort((a, b) => new Date(a.transferStartTime).getTime() - new Date(b.transferStartTime).getTime());
            tracingResult.value = res;
        } else {
            tracingResult.value = null; // 确保清空
            ElMessage.warning('未查询到该条码的相关流转信息');
        }
    } catch (error: any) {
        tracingResult.value = null; // 出错时清空
        console.error("查询溯源信息失败:", error);
        ElMessage.error(`查询失败: ${error.message || '请稍后重试'}`);
    } finally {
        loading.value = false;
    }
}

// 产品名称
const productName = computed(() => {
    if (!tracingResult.value) return '未知';
    if (tracingResult.value.isBoxCode) {
        return tracingResult.value.packlog?.productName || '未知';
    } else {
        return tracingResult.value.itemcode?.productName || '未知';
    }
});

// 品牌名称
const brandName = computed(() => {
    if (!tracingResult.value) return '未知';
    if (tracingResult.value.isBoxCode) {
        return tracingResult.value.packlog?.brandName || '未知';
    } else {
        return tracingResult.value.itemcode?.brandName || '未知';
    }
});

// 计算当前状态描述
const currentStatusDescription = computed(() => {
    if (!tracingResult.value) return '未知状态';

    // 优先检查是否已售出
    if (tracingResult.value.itemcode?.soldTime) {
        return `已售出`;
    }

    if (!tracingResult.value?.transfers || tracingResult.value.transfers.length === 0) {
        // 如果没有流转记录，可能需要根据 itemcode 或 packlog 的初始状态判断
        if (tracingResult.value?.isBoxCode) {
            return tracingResult.value.packlog ? '已打包入库 (无流转记录)' : '未知箱码状态';
        } else {
            return tracingResult.value?.itemcode ? '已生产 (无流转记录)' : '未知产品码状态';
        }
    }

    // 获取最新的流转记录
    const latestTransfer = tracingResult.value.transfers[tracingResult.value.transfers.length - 1];
    let desc = '';

    if (latestTransfer.status === 0) { // 流转中
        desc = `正在发往经销商 [${latestTransfer.toDealerName || '未知'}]`;
    } else if (latestTransfer.status === 1) { // 已完成
        desc = `已送达经销商 [${latestTransfer.toDealerName || '未知'}]`;
    } else {
        desc = '状态未知';
    }

    // 判断包装状态
    if (tracingResult.value.isBoxCode) {
        desc += `, 箱码状态: ${tracingResult.value.packlog?.status === 2 ? '已拆包' : '整包'}`;
    } else {
        if (tracingResult.value.itemcode?.packStatus === 1) {
            desc += `, 位于箱码 [${tracingResult.value.itemcode.relatedBoxCode || '未知'}] 内`;
        } else {
            desc += ', 散件';
        }
    }

    return desc;
});

// 当前状态标签类型
const currentStatusTagType = computed(() => {
    if (!tracingResult.value) return 'info';

    // 优先检查是否已售出
    if (tracingResult.value.itemcode?.soldTime) {
        return 'success'; // 已售出
    }

    if (!tracingResult.value?.transfers || tracingResult.value.transfers.length === 0) {
        return 'info';
    }
    const latestTransfer = tracingResult.value.transfers[tracingResult.value.transfers.length - 1];
    if (latestTransfer.status === 1) {
        return 'success'; // 已完成
    } else if (latestTransfer.status === 0) {
        return 'warning'; // 流转中
    }
    return 'info';
});

// 生成时间线事件
const timelineEvents = computed(() => {
    if (!tracingResult.value) return [];

    const events: any[] = [];

    // 1. 最后阶段：添加销售事件（如果已售出）
    if (tracingResult.value.itemcode?.soldTime) {
        events.push({
            timestamp: tracingResult.value.itemcode.soldTime,
            title: '已售出',
            content: `购买人: ${tracingResult.value.buyer?.nickname || '微信用户'}${tracingResult.value.buyer?.phone ? ` (${tracingResult.value.buyer?.phone})` : ''}`,
            operator: tracingResult.value.recommender ? `推荐人: ${tracingResult.value.recommender?.name}` : '',
            remark: tracingResult.value.recommender ? `推荐人电话: ${tracingResult.value.recommender?.phone}` : '',
            type: 'success',
            icon: ShoppingCart
        });
    }

    // 2. 中间阶段：添加流转事件
    if (tracingResult.value.transfers) {

        tracingResult.value.transfers.forEach(transfer => {
            let transferStatus = '';
            if (transfer.productCodes) {
                const isInProductCodes = transfer.productCodes.indexOf(tracingResult.value?.code || '') > -1;
                transferStatus = isInProductCodes ? '(散货)' : '(装箱)';
            }
            // 出库事件
            events.push({
                timestamp: transfer.transferStartTime,
                title: `从 [${transfer.fromDealerName}] 出库${transferStatus}`,
                content: `发往 [${transfer.toDealerName}]`,
                operator: transfer.senderName,
                remark: transfer.logisticsNo ? `物流单号: ${transfer.logisticsNo} (${transfer.logisticsCompany || '未知物流'})` : (transfer.remark || ''),
                type: 'primary',
                icon: ArrowUpBold
            });

            // 入库事件 (如果已完成)
            if (transfer.status === 1 && transfer.transferConfirmTime) {
                events.push({
                    timestamp: transfer.transferConfirmTime,
                    title: `抵达 [${transfer.toDealerName}]${transferStatus}`,
                    content: `由经销商确认入库`,
                    operator: transfer.receiverName || '系统',
                    remark: transfer.remark || '',
                    type: 'success',
                    icon: ArrowDownBold
                });
            }
        });
    }

    // 3. 最初阶段：添加打包事件（如果存在打包信息）
    if (tracingResult.value.packlog?.packTime) {
        events.push({
            timestamp: tracingResult.value.packlog.packTime,
            title: '商品打包',
            content: `箱码: ${tracingResult.value.packlog.boxCode}`,
            operator: tracingResult.value.packlog.packOperator || '系统',
            remark: `包含 ${tracingResult.value.packlog.productCodes?.length || 0} 个产品码`,
            type: 'info',
            icon: Box
        });
    }

    // 按时间戳排序，最新的在最上面
    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return events;
});

</script>

<style lang="scss" scoped>
.tracing-container {
    .search-section {
        max-width: 600px; // 限制搜索区域最大宽度
    }

    .el-timeline {
        padding-left: 10px; // 给时间线一些左边距
    }

    .el-descriptions {
        margin-top: 10px;
    }

    .el-timeline-item__icon {
        font-size: 16px; // 调整图标大小
    }
}

// 添加以下样式
:deep(.el-card__body) {
    overflow-y: auto;
    max-height: calc(100vh - 200px); // 设置最大高度，留出顶部空间
}

:deep(.el-timeline) {
    margin-top: 20px;
}

:deep(.el-empty) {
    margin: 40px 0;
}
</style>

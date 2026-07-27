<template>
    <div class="tracing-container">
        <!-- 三列布局 -->
        <div class="tracing-layout">
            <!-- 左侧：搜索和基本信息 -->
            <div class="left-panel">
                <!-- 搜索区域 -->
                <el-card shadow="never" class="search-card">
                    <template #header>
                        <div class="card-header">
                            <el-icon class="header-icon">
                                <search />
                            </el-icon>
                            <span class="header-title">溯源查询</span>
                        </div>
                    </template>

                    <div class="search-section">
                        <el-select
v-model="selectedBrand" :placeholder="brandClearable ? '选择品牌筛选（可选）' : '请选择品牌（必选）'"
                            :clearable="brandClearable" size="large" class="brand-select"
                            @change="onBrandChange">
                            <el-option
v-for="item in brandOptions" :key="item.value" :label="item.label"
                                :value="item.value" />
                        </el-select>
                        <el-input
v-model="searchCode" placeholder="请输入要查询的产品码或箱码" clearable size="large"
                            class="search-input" @keyup.enter="searchTrace">
                            <template #prefix>
                                <el-icon>
                                    <search />
                                </el-icon>
                            </template>
                        </el-input>
                        <el-button
type="primary" size="large" :loading="loading" @click="searchTrace"
                            class="search-btn">
                            <el-icon v-if="!loading">
                                <search />
                            </el-icon>
                            查询
                        </el-button>
                    </div>
                </el-card>

                <!-- 基本信息卡片 -->
                <el-card v-if="tracingResult" class="info-card" shadow="never">
                    <template #header>
                        <div class="info-header">
                            <el-icon class="info-icon">
                                <component :is="tracingResult.isBoxCode ? Box : Goods" />
                            </el-icon>
                            <span class="info-title">{{ tracingResult.isBoxCode ? '箱码信息' : '产品信息' }}</span>
                        </div>
                    </template>

                    <!-- 套盒提示 -->
                    <el-alert
                        v-if="tracingResult.kitInfo?.belongsToKit"
                        :title="`该条码【${tracingResult.code}】属于套盒【${tracingResult.kitInfo.kitCode}】，以下展示该套盒的流转信息`"
                        type="warning"
                        show-icon
                        :closable="false"
                        class="kit-alert"
                    />

                    <!-- 套盒内产品列表 -->
                    <div
                        v-if="tracingResult.kitInfo?.belongsToKit && tracingResult.kitInfo.attachmentCodeValues && tracingResult.kitInfo.attachmentCodeValues.length > 0"
                        class="kit-product-list">
                        <div class="kit-product-list-header">
                            <el-icon><box /></el-icon>
                            <span>套盒内含产品 ({{ tracingResult.kitInfo.productQuantity }}件):</span>
                        </div>
                        <div class="kit-codes-wrapper">
                            <el-tag
                                v-for="(pc, pi) in tracingResult.kitInfo.attachmentCodeValues"
                                :key="pi"
                                size="small"
                                :type="pc === tracingResult.kitInfo.originalCode ? 'warning' : 'info'"
                                class="kit-code-tag">
                                {{ pc }}
                            </el-tag>
                        </div>
                    </div>

                    <el-descriptions :column="1" border size="default" class="info-descriptions">
                        <el-descriptions-item label="查询码" label-class-name="desc-label">
                            <el-tag type="info" size="default" class="code-tag">{{ tracingResult.code }}</el-tag>
                        </el-descriptions-item>
                        <el-descriptions-item label="品牌名称" label-class-name="desc-label">
                            <span class="desc-value">{{ brandName }}</span>
                        </el-descriptions-item>
                        <el-descriptions-item label="产品名称" label-class-name="desc-label">
                            <span class="desc-value">{{ productName }}</span>
                        </el-descriptions-item>
                        <el-descriptions-item label="当前状态" label-class-name="desc-label">

                            {{ currentStatusDescription }}

                        </el-descriptions-item>

                        <!-- 销售信息展示 -->
                        <template v-if="tracingResult.itemcode?.soldTime">
                            <el-descriptions-item label="售出时间" label-class-name="desc-label">
                                <span class="desc-value">{{ tracingResult.itemcode.soldTime }}</span>
                            </el-descriptions-item>
                            <el-descriptions-item label="购买人" label-class-name="desc-label">
                                <div class="buyer-info">
                                    <el-icon class="buyer-icon">
                                        <user />
                                    </el-icon>
                                    <span class="desc-value">{{ tracingResult.buyer?.nickname || '微信用户' }}</span>
                                </div>
                            </el-descriptions-item>
                            <el-descriptions-item
label="购买人电话" v-if="tracingResult.buyer?.phone"
                                label-class-name="desc-label">
                                <span class="desc-value">{{ tracingResult.buyer?.phone }}</span>
                            </el-descriptions-item>
                            <el-descriptions-item
label="推荐人" v-if="tracingResult.recommender"
                                label-class-name="desc-label">
                                <div class="recommender-info">
                                    <span class="desc-value">{{ tracingResult.recommender?.name }}</span>
                                    <span v-if="tracingResult.recommender?.phone" class="phone-info">
                                        ({{ tracingResult.recommender?.phone }})
                                    </span>
                                </div>
                            </el-descriptions-item>
                        </template>
                    </el-descriptions>
                </el-card>

                <!-- 空状态 -->
                <el-card v-else-if="!loading" class="empty-card" shadow="never">
                    <el-empty description="请输入条码进行查询" :image-size="120" class="search-empty">
                        <template #image>
                            <el-icon class="search-empty-icon">
                                <search />
                            </el-icon>
                        </template>
                    </el-empty>
                </el-card>
            </div>

            <!-- 中间：流转历史 -->
            <div class="middle-panel">
                <el-card class="timeline-card" shadow="never">
                    <template #header>
                        <div class="timeline-header">
                            <el-icon class="timeline-icon">
                                <clock />
                            </el-icon>
                            <span class="timeline-title">流转历史</span>
                            <el-tag v-if="timelineEvents.length > 0" type="info" size="small" class="event-count">
                                共 {{ timelineEvents.length }} 个事件
                            </el-tag>
                        </div>
                    </template>

                    <div v-loading="loading" class="timeline-content">
                        <el-timeline v-if="timelineEvents.length > 0" class="custom-timeline">
                            <el-timeline-item
v-for="(item, index) in timelineEvents" :key="index"
                                :timestamp="item.timestamp" :type="item.type || 'primary'" :icon="item.icon"
                                placement="top" size="large"
                                :class="['timeline-item', { 'current-node': item.isCurrent }]">
                                <el-card class="event-card" :class="{ 'current-event': item.isCurrent }" shadow="hover">
                                    <div class="event-header">
                                        <h4 class="event-title">
                                            {{ item.title }}
                                            <el-tag
v-if="item.isCurrent" type="success" size="small"
                                                class="current-tag">
                                                <el-icon><location-filled /></el-icon>
                                                当前位置
                                            </el-tag>
                                        </h4>
                                        <el-tag :type="item.type" size="small" class="event-type-tag">
                                            {{ getEventTypeText(item.type) }}
                                        </el-tag>
                                    </div>

                                    <div class="event-content">
                                        <div v-if="item.content" class="event-description">
                                            <el-icon class="content-icon">
                                                <info-filled />
                                            </el-icon>
                                            <div class="content-text" v-html="item.content"></div>
                                        </div>

                                        <!-- 转运单号 -->
                                        <p v-if="item.transferOrderNumber" class="transfer-order">
                                            <el-icon class="order-icon">
                                                <document />
                                            </el-icon>
                                            <span class="order-label">转运单号：</span>
                                            <el-tag type="warning" size="small" class="order-tag">
                                                {{ item.transferOrderNumber }}
                                            </el-tag>
                                        </p>

                                        <p v-if="item.operator" class="event-operator">
                                            <el-icon class="operator-icon">
                                                <user />
                                            </el-icon>
                                            <span class="operator-label">操作人：</span>
                                            <span class="operator-name">{{ item.operator }}</span>
                                        </p>

                                        <p v-if="item.remark" class="event-remark">
                                            <el-icon class="remark-icon">
                                                <chat-dot-round />
                                            </el-icon>
                                            <span class="remark-label">备注：</span>
                                            <span class="remark-text">{{ item.remark }}</span>
                                        </p>
                                    </div>
                                </el-card>
                            </el-timeline-item>
                        </el-timeline>

                        <el-empty v-else-if="!loading" description="暂无流转历史记录" :image-size="120" class="timeline-empty">
                            <template #image>
                                <el-icon class="empty-icon">
                                    <clock />
                                </el-icon>
                            </template>
                        </el-empty>
                    </div>
                </el-card>
            </div>

            <!-- 右侧：撤销转运单 -->
            <div class="right-panel">
                <el-card class="cancelled-card" shadow="never">
                    <template #header>
                        <div class="cancelled-header">
                            <el-icon class="cancelled-icon">
                                <warning-filled />
                            </el-icon>
                            <span class="cancelled-title">撤销记录</span>
                            <el-tag
v-if="cancelledTransfers.length > 0" type="warning" size="small"
                                class="cancelled-count">
                                共 {{ cancelledTransfers.length }} 条
                            </el-tag>
                        </div>
                    </template>

                    <div v-loading="loading" class="cancelled-content">
                        <div v-if="cancelledTransfers.length > 0" class="cancelled-list">
                            <div v-for="(transfer, index) in cancelledTransfers" :key="index" class="cancelled-item">
                                <el-card class="cancelled-transfer-card" shadow="hover">
                                    <div class="cancelled-transfer-header">
                                        <h4 class="cancelled-transfer-title">
                                            转运单号：{{ transfer.transferOrderNumber }}
                                        </h4>
                                        <el-tag type="danger" size="small" class="cancelled-tag">
                                            已撤销
                                        </el-tag>
                                    </div>

                                    <div class="cancelled-transfer-content">
                                        <p class="cancelled-route">
                                            <el-icon class="route-icon">
                                                <right />
                                            </el-icon>
                                            <span>{{ transfer.fromDealerName }} → {{ transfer.toDealerName }}</span>
                                        </p>

                                        <p class="cancelled-time">
                                            <el-icon class="time-icon">
                                                <clock />
                                            </el-icon>
                                            <span>创建时间：{{ transfer.createTime }}</span>
                                        </p>

                                        <p v-if="transfer.remark" class="cancelled-remark">
                                            <el-icon class="remark-icon">
                                                <chat-dot-round />
                                            </el-icon>
                                            <span>撤销原因：{{ transfer.remark }}</span>
                                        </p>

                                        <p class="cancelled-operator">
                                            <el-icon class="operator-icon">
                                                <user />
                                            </el-icon>
                                            <span>操作人：{{ transfer.senderName }}</span>
                                        </p>
                                    </div>
                                </el-card>
                            </div>
                        </div>

                        <el-empty v-else-if="!loading" description="暂无撤销记录" :image-size="120" class="cancelled-empty">
                            <template #image>
                                <el-icon class="empty-icon">
                                    <warning-filled />
                                </el-icon>
                            </template>
                        </el-empty>
                    </div>
                </el-card>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';
import { useUserStore } from '../../base/store/user';
import {
    ArrowUpBold,
    ArrowDownBold,
    Box,
    Goods,
    ShoppingCart,
    User,
    Search,
    Clock,
    InfoFilled,
    Document,
    ChatDotRound,
    LocationFilled,
    WarningFilled,
    Right
} from '@element-plus/icons-vue';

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
    type: number; // 0-正常 1-退货 2-调拨
    isQuickReturn: number; // 0-否 1-是
}

interface ItemCode {
    id: number;
    codeValue: string;
    productId: number;
    productName?: string;
    brandName?: string;
    batchId: number;
    packStatus: number; // 1: 已打包, 0: 未打包
    relatedBoxCode: string | null;
    soldTime?: string;
    buyerName?: string;
    buyerPhone?: string;
    recommenderName?: string;
    recommenderPhone?: string;
}

interface PackLog {
    id: number;
    boxCode: string;
    productId: number;
    productName?: string;
    brandName?: string;
    productCodes: string[];
    transferStatus: number;
    packStatus: number;
    status: number; // 1: 整包, 2: 已拆包
    packTime?: string;
    packOperator?: string;
}

interface TracingResult {
    code: string;
    isBoxCode: boolean;
    transfers: Transfer[];
    cancelledTransfers?: Transfer[]; // 撤销的转运单
    itemcode: ItemCode | null;
    packlog: PackLog | null;
    buyer: any | null;
    recommender: any | null;
    kitInfo: KitInfo | null;
}

interface KitInfo {
    belongsToKit: boolean;
    originalCode: string;
    kitCode: string;
    attachmentCodeValues: string[];
    productQuantity: number;
}

const { service } = useCool();
const user = useUserStore();

// 非超管不允许清空品牌筛选（必须选择品牌才能追踪）
const brandClearable = !user.info?.brandIds?.length;

const brandList = ref<any[]>([]);
// 当前选中的品牌（默认第一个服务品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 品牌列表加载
async function loadBrandList() {
    try {
        const res = await service.brand.brand.list();
        brandList.value = res || [];
    } catch (error) {
        console.error('加载品牌列表失败:', error);
    }
}

// 按当前管理员可管理品牌过滤下拉选项（超管 / 未配置品牌 → 全部品牌）
function buildBrandOptions() {
    const userBrandIds = user.info?.brandIds;
    let opts = brandList.value.map((x: any) => ({
        label: x.name,
        value: x.id
    }));
    if (userBrandIds && userBrandIds.length > 0) {
        opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
    }
    return opts;
}

const brandOptions = computed(() => buildBrandOptions());

// 品牌变更时自动触发查询
function onBrandChange() {
    // 如果已有查询结果，不清除，用户需重新点击查询
}

const searchCode = ref('');
const loading = ref(false);
const tracingResult = ref<TracingResult | null>(null);

// 撤销的转运单列表
const cancelledTransfers = computed(() => {
    return tracingResult.value?.cancelledTransfers || [];
});

// 查询溯源信息
async function searchTrace() {
    if (!searchCode.value) {
        ElMessage.warning('请输入要查询的条码');
        return;
    }
    // 非超管必须选择品牌
    const userBrandIds = user.info?.brandIds;
    if (userBrandIds && userBrandIds.length > 0 && !selectedBrand.value) {
        ElMessage.warning('请先选择品牌');
        return;
    }
    loading.value = true;
    tracingResult.value = null;
    try {
        const params: any = {
            code: searchCode.value
        };
        if (selectedBrand.value) {
            params.brandId = selectedBrand.value;
        }
        const res = await service.inventory.transfer.getTraceInfo(params);
        console.log('res', res);
        if (res && res.transfers) {
            res.transfers.sort((a, b) => new Date(a.transferStartTime).getTime() - new Date(b.transferStartTime).getTime());
            tracingResult.value = res;
        } else {
            tracingResult.value = null;
            ElMessage.warning('未查询到该条码的相关流转信息');
        }
    } catch (error: any) {
        tracingResult.value = null;
        console.error("查询溯源信息失败:", error);
        // 品牌不匹配时提示友好信息
        if (error.message && error.message.includes('溯源产品品牌不符')) {
            ElMessage.warning(error.message);
        } else {
            ElMessage.error(`查询失败: ${error.message || '请稍后重试'}`);
        }
    } finally {
        loading.value = false;
    }
}

// 获取事件类型文本
function getEventTypeText(type: string) {
    const typeMap = {
        'success': '已完成',
        'primary': '已确认',
        'warning': '待处理',
        'info': '信息'
    };
    return typeMap[type] || '未知';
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

    if (tracingResult.value.itemcode?.soldTime) {
        return `已售出`;
    }
    let desc = '';

    if (!tracingResult.value?.transfers || tracingResult.value.transfers.length === 0) {
        if (tracingResult.value?.isBoxCode) {
            desc = tracingResult.value.packlog ? '已收包入库 (无有效流转记录)' : '未知箱码状态';
        } else {
            desc = tracingResult.value?.itemcode ? '已生产入库 (无有效流转记录)' : '未知产品码状态';
        }
    }

    // 由于后端已经过滤了撤销和取消的流转单，这里的transfers只包含有效记录
    const latestTransfer = tracingResult.value.transfers[tracingResult.value.transfers.length - 1];
    if (latestTransfer) {
        if (latestTransfer.status === 0) {
            desc = `正在发往经销商 [${latestTransfer.toDealerName || '未知'}]`;
        } else if (latestTransfer.status === 1) {
            desc = `已送达经销商 [${latestTransfer.toDealerName || '未知'}]`;
        } else {
            // 理论上不应该出现其他状态，因为后端已过滤
            desc = '状态异常';
        }

    }



    if (tracingResult.value.isBoxCode) {
        desc += `, 箱码状态: ${tracingResult.value.packlog?.packStatus === 2 ? '已拆包' : '整包'}`;
    } else {
        if (tracingResult.value.kitInfo?.belongsToKit) {
            desc += `, 属于套盒 [${tracingResult.value.kitInfo.kitCode}] (内含${tracingResult.value.kitInfo.productQuantity}件)`;
        }
        if (tracingResult.value.packlog?.packStatus === 1) {
            desc += `, 位于箱码 [${tracingResult.value.itemcode?.relatedBoxCode || '未知'}] 内`;
        } else if (!tracingResult.value.kitInfo?.belongsToKit) {
            desc += ', 散件';
        }
    }

    return desc;
});

// 当前状态标签类型
const currentStatusTagType = computed(() => {
    if (!tracingResult.value) return 'info';

    if (tracingResult.value.itemcode?.soldTime) {
        return 'success';
    }

    if (!tracingResult.value?.transfers || tracingResult.value.transfers.length === 0) {
        return 'info';
    }
    const latestTransfer = tracingResult.value.transfers[tracingResult.value.transfers.length - 1];
    if (latestTransfer.status === 1) {
        return 'success';
    } else if (latestTransfer.status === 0) {
        return 'warning';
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
            icon: ShoppingCart,
            isCurrent: true // 已售出是最终状态
        });
    }

    // 2. 中间阶段：添加流转事件
    if (tracingResult.value.transfers) {
        tracingResult.value.transfers.forEach((transfer, index) => {
            let transferStatus = '';
            if (transfer.productCodes) {
                const isInProductCodes = transfer.productCodes.indexOf(tracingResult.value?.code || '') > -1;
                transferStatus = isInProductCodes ? '(散货)' : '(装箱)';
            }

            // 获取转运类型标识和样式
            const getTransferTypeInfo = (type: number, isQuickReturn: number) => {
                let typeLabel = '';
                let typeClass = '';
                let bgColor = '';
                
                switch (type) {
                    case 1: 
                        typeLabel = '退货';
                        typeClass = 'return-type';
                        bgColor = '#f56c6c';
                        break;
                    case 2: 
                        typeLabel = '调拨';
                        typeClass = 'transfer-type';
                        bgColor = '#409eff';
                        break;
                    default: 
                        typeLabel = '正常';
                        typeClass = 'normal-type';
                        bgColor = '#67c23a';
                        break;
                }
                
                const quickReturnInfo = isQuickReturn === 1 ? {
                    label: '快捷退货',
                    class: 'quick-return-type',
                    bgColor: '#e6a23c'
                } : null;
                
                return { typeLabel, typeClass, bgColor, quickReturnInfo };
            };

            const typeInfo = getTransferTypeInfo(transfer.type, transfer.isQuickReturn);
            
            // 构建类型标签HTML
            let typeTagsHtml = `<span class="transfer-type-tag ${typeInfo.typeClass}" style="background-color: ${typeInfo.bgColor}; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin-right: 4px;">${typeInfo.typeLabel}</span>`;
            
            if (typeInfo.quickReturnInfo) {
                typeTagsHtml = `<span class="transfer-type-tag ${typeInfo.quickReturnInfo.class}" style="background-color: ${typeInfo.quickReturnInfo.bgColor}; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin-right: 4px; font-weight: bold;">${typeInfo.quickReturnInfo.label}</span>` + typeTagsHtml;
            }

            // 出库事件
            events.push({
                timestamp: transfer.transferStartTime,
                title: `从 [${transfer.fromDealerName}] 出库${transferStatus}`,
                content: `<div>发往 [${transfer.toDealerName}]</div><div style="margin-top: 4px;">${typeTagsHtml}</div>`,
                operator: transfer.senderName,
                remark: transfer.logisticsNo ? `物流单号: ${transfer.logisticsNo} (${transfer.logisticsCompany || '未知物流'})` : (transfer.remark || ''),
                transferOrderNumber: transfer.transferOrderNumber,
                type: transfer.status == 1 ? 'primary' : 'warning',
                icon: ArrowUpBold,
                isCurrent: false,
                sortOrder: 1 // 出库事件排序优先级
            });

            // 入库事件 (如果已完成)
            if (transfer.status === 1 && transfer.transferConfirmTime) {
                const isLastTransfer = index === tracingResult.value!.transfers.length - 1;
                const isNotSold = !tracingResult.value!.itemcode?.soldTime;

                events.push({
                    timestamp: transfer.transferConfirmTime,
                    title: `抵达 [${transfer.toDealerName}]${transferStatus}`,
                    content: `<div>由经销商确认入库</div><div style="margin-top: 4px;">${typeTagsHtml}</div>`,
                    operator: transfer.receiverName || '系统',
                    remark: transfer.remark || '',
                    transferOrderNumber: transfer.transferOrderNumber,
                    type: 'success',
                    icon: ArrowDownBold,
                    isCurrent: isLastTransfer && isNotSold, // 最后一个流转且未售出时标记为当前位置
                    sortOrder: 2 // 入库事件排序优先级
                });
            } else if (transfer.status === 0) {
                // 流转中的状态，标记为当前位置
                const lastEvent = events[events.length - 1];
                if (lastEvent) {
                    lastEvent.isCurrent = true;
                }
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
            icon: Box,
            isCurrent: false
        });
    }

    // 按时间戳排序，最新的在最上面
    // 对于相同时间戳的事件，确保出库事件在入库事件之前
    events.sort((a, b) => {
        const timeA = new Date(a.timestamp).getTime();
        const timeB = new Date(b.timestamp).getTime();

        // 首先按时间排序（最新的在前）
        if (timeA !== timeB) {
            return timeB - timeA;
        }

        // 时间相同时，按sortOrder排序（出库事件优先）
        const orderA = a.sortOrder || 0;
        const orderB = b.sortOrder || 0;
        return orderA - orderB;
    });

    return events;
});

// 初始化加载品牌列表并设置默认品牌（非超管默认选中第一个）
onMounted(async () => {
    await loadBrandList();
    const opts = buildBrandOptions();
    if (opts.length > 0) {
        selectedBrand.value = opts[0].value;
    }
});
</script>

<style lang="scss" scoped>
.tracing-container {
    padding: 20px;
    background: #f5f7fa;
    min-height: calc(100vh - 40px);

    .tracing-layout {
        display: flex;
        gap: 20px;
        height: calc(100vh - 80px);

        .left-panel {
            width: 550px;
            flex-shrink: 0;
            display: flex;
            flex-direction: column;
            gap: 20px;

            .search-card,
            .info-card,
            .empty-card {
                border-radius: 12px;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);

                .card-header,
                .info-header {
                    display: flex;
                    align-items: center;
                    gap: 12px;

                    .header-icon,
                    .info-icon {
                        font-size: 18px;
                        color: #409eff;
                    }

                    .header-title,
                    .info-title {
                        font-size: 16px;
                        font-weight: 600;
                        color: #303133;
                    }
                }

                .timeline-empty {
                    padding: 60px 20px;

                    .empty-icon {
                        font-size: 80px;
                        color: #e6a23c;
                    }

                    :deep(.el-empty__description) {
                        font-size: 16px;
                        color: #909399;
                        margin-top: 16px;
                    }
                }
            }

            .search-section {
                display: flex;
                flex-direction: column;
                gap: 12px;

                .brand-select {
                    width: 100%;

                    :deep(.el-input__inner) {
                        font-size: 16px;
                        height: 48px;
                        border-radius: 8px;
                    }
                }

                .search-input {
                    :deep(.el-input__inner) {
                        font-size: 16px;
                        height: 48px;
                        border-radius: 8px;
                    }
                }

                .search-btn {
                    height: 48px;
                    border-radius: 8px;
                    font-size: 16px;
                    font-weight: 500;
                }
            }

            .info-descriptions {
                :deep(.el-descriptions__label) {
                    font-size: 14px;
                    font-weight: 500;
                    color: #606266;
                    width: 140px;
                }

                .desc-value {
                    font-size: 14px;
                    color: #303133;
                }

                .code-tag {
                    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
                    font-size: 13px;
                    font-weight: 500;
                }

                .status-tag {
                    font-size: 13px;
                    font-weight: 500;
                }

                .buyer-info,
                .recommender-info {
                    display: flex;
                    align-items: center;
                    gap: 8px;

                    .buyer-icon {
                        font-size: 14px;
                        color: #409eff;
                    }

                    .phone-info {
                        color: #909399;
                        font-size: 13px;
                    }
                }
            }

            .search-empty {
                padding: 40px 0;

                .search-empty-icon {
                    font-size: 80px;
                    color: #c0c4cc;
                }

                :deep(.el-empty__description) {
                    font-size: 16px;
                    color: #909399;
                    margin-top: 16px;
                }
            }
        }

        .middle-panel {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;

            .timeline-card {
                height: 100%;
                border-radius: 12px;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
                display: flex;
                flex-direction: column;

                :deep(.el-card__body) {
                    padding: 0;
                    display: flex;
                    flex-direction: column;
                    height: 100%;
                    overflow: hidden;
                }

                .timeline-header {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 20px 20px 0 20px;
                    flex-shrink: 0;

                    .timeline-icon {
                        font-size: 18px;
                        color: #e6a23c;
                    }

                    .timeline-title {
                        font-size: 16px;
                        font-weight: 600;
                        color: #303133;
                    }

                    .event-count {
                        margin-left: auto;
                        font-size: 12px;
                    }
                }
            }
        }

        .right-panel {
            width: 400px;
            flex-shrink: 0;
            display: flex;
            flex-direction: column;

            .cancelled-card {
                height: 100%;
                border-radius: 12px;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
                display: flex;
                flex-direction: column;

                :deep(.el-card__body) {
                    padding: 0;
                    display: flex;
                    flex-direction: column;
                    height: 100%;
                    overflow: hidden;
                }

                .cancelled-header {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 20px 20px 0 20px;
                    flex-shrink: 0;

                    .cancelled-icon {
                        font-size: 18px;
                        color: #e6a23c;
                    }

                    .cancelled-title {
                        font-size: 16px;
                        font-weight: 600;
                        color: #303133;
                    }

                    .cancelled-count {
                        margin-left: auto;
                        font-size: 12px;
                    }
                }

                .cancelled-content {
                    flex: 1;
                    padding: 20px;
                    overflow-y: auto;

                    .cancelled-list {
                        display: flex;
                        flex-direction: column;
                        gap: 16px;

                        .cancelled-item {
                            .cancelled-transfer-card {
                                border: 1px solid #f0f0f0;
                                border-radius: 8px;
                                transition: all 0.3s ease;
                                padding: 16px;

                                :deep(.el-card__body) {
                                    padding: 0;
                                }

                                &:hover {
                                    border-color: #e6a23c;
                                    box-shadow: 0 4px 12px rgba(230, 162, 60, 0.15);
                                }

                                .cancelled-transfer-header {
                                    display: flex;
                                    justify-content: space-between;
                                    align-items: flex-start;
                                    margin-bottom: 16px;

                                    .cancelled-transfer-title {
                                        font-size: 14px;
                                        font-weight: 600;
                                        color: #303133;
                                        margin: 0;
                                        line-height: 1.4;
                                    }

                                    .cancelled-tag {
                                        flex-shrink: 0;
                                    }
                                }

                                .cancelled-transfer-content {

                                    .cancelled-route,
                                    .cancelled-time,
                                    .cancelled-remark,
                                    .cancelled-operator {
                                        display: flex;
                                        align-items: center;
                                        gap: 8px;
                                        margin: 0 0 12px 0;
                                        font-size: 13px;
                                        color: #606266;
                                        line-height: 1.6;

                                        &:last-child {
                                            margin-bottom: 0;
                                        }

                                        .route-icon,
                                        .time-icon,
                                        .remark-icon,
                                        .operator-icon {
                                            font-size: 14px;
                                            color: #909399;
                                            flex-shrink: 0;
                                        }

                                        span {
                                            word-break: break-all;
                                        }
                                    }

                                    .cancelled-route {
                                        .route-icon {
                                            color: #e6a23c;
                                        }
                                    }

                                    .cancelled-time {
                                        .time-icon {
                                            color: #409eff;
                                        }
                                    }

                                    .cancelled-remark {
                                        .remark-icon {
                                            color: #f56c6c;
                                        }
                                    }

                                    .cancelled-operator {
                                        .operator-icon {
                                            color: #67c23a;
                                        }
                                    }
                                }
                            }
                        }
                    }

                    .cancelled-empty {
                        padding: 60px 20px;

                        .empty-icon {
                            font-size: 80px;
                            color: #e6a23c;
                        }

                        :deep(.el-empty__description) {
                            font-size: 16px;
                            color: #909399;
                            margin-top: 16px;
                        }
                    }
                }
            }
        }
    }

    // 响应式布局
    @media (max-width: 1400px) {
        .tracing-layout {
            .left-panel {
                width: 450px;
            }

            .right-panel {
                width: 350px;
            }
        }
    }

    @media (max-width: 1200px) {
        .tracing-layout {
            flex-direction: column;
            height: auto;

            .left-panel,
            .middle-panel,
            .right-panel {
                width: 100%;
                flex-shrink: 1;
            }

            .middle-panel .timeline-card,
            .right-panel .cancelled-card {
                height: 600px;
            }
        }
    }

    @media (max-width: 768px) {
        padding: 10px;

        .tracing-layout {
            gap: 10px;

            .left-panel {
                .search-section {

                    .search-input,
                    .search-btn {
                        height: 40px;
                    }
                }

                .info-descriptions {
                    :deep(.el-descriptions__label) {
                        width: 100px;
                        font-size: 13px;
                    }
                }
            }

            .middle-panel .timeline-card,
            .right-panel .cancelled-card {
                height: 500px;
            }
        }
    }

    // 时间线内容样式
    .timeline-content {
        flex: 1;
        overflow-y: auto;
        padding: 20px;
        min-height: 0;

        .custom-timeline {
            .timeline-item {
                &.current-node {
                    :deep(.el-timeline-item__icon) {
                        background: #67c23a !important;
                        border-color: #67c23a !important;
                        color: #fff !important;
                        animation: pulse 2s infinite;
                        display: flex !important;
                        align-items: center !important;
                        justify-content: center !important;
                    }

                    :deep(.el-timeline-item__tail) {
                        border-left: 2px solid #67c23a;
                    }
                }

                :deep(.el-timeline-item__icon) {
                    font-size: 14px !important;
                    width: 20px !important;
                    height: 20px !important;
                    display: flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    border-radius: 50% !important;
                    background: #409eff !important;
                    border: 2px solid #409eff !important;
                    color: #fff !important;

                    .el-icon {
                        font-size: 12px !important;
                    }
                }

                :deep(.el-timeline-item__timestamp) {
                    font-size: 13px;
                    color: #909399;
                    font-weight: 500;
                }

                .event-card {
                    border-radius: 8px;
                    border: 1px solid #ebeef5;
                    transition: all 0.3s ease;
                    margin-bottom: 16px;
                    padding: 16px;

                    &.current-event {
                        border-color: #67c23a;
                        background: linear-gradient(135deg, #f0f9ff 0%, #ecfdf5 100%);
                        box-shadow: 0 4px 12px rgba(103, 194, 58, 0.15);
                    }

                    &:hover {
                        border-color: #409eff;
                        box-shadow: 0 4px 12px rgba(64, 158, 255, 0.1);
                    }

                    :deep(.el-card__body) {
                        padding: 0 !important;
                    }

                    .event-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: flex-start;
                        margin-bottom: 16px;

                        .event-title {
                            font-size: 16px;
                            font-weight: 600;
                            color: #303133;
                            margin: 0;
                            display: flex;
                            align-items: center;
                            gap: 8px;
                            flex: 1;

                            .current-tag {
                                font-size: 11px;
                                display: flex;
                                align-items: center;
                                gap: 4px;
                            }
                        }

                        .event-type-tag {
                            font-size: 11px;
                            flex-shrink: 0;
                        }
                    }

                    .event-content {

                        .event-description,
                        .transfer-order,
                        .event-operator,
                        .event-remark {
                            display: flex;
                            align-items: flex-start;
                            gap: 8px;
                            margin: 0 0 12px 0;
                            font-size: 14px;
                            line-height: 1.6;

                            &:last-child {
                                margin-bottom: 0;
                            }

                            .content-icon,
                            .order-icon,
                            .operator-icon,
                            .remark-icon {
                                font-size: 14px;
                                margin-top: 2px;
                                flex-shrink: 0;
                            }

                            .content-icon {
                                color: #409eff;
                            }

                            .order-icon {
                                color: #e6a23c;
                            }

                            .operator-icon {
                                color: #67c23a;
                            }

                            .remark-icon {
                                color: #909399;
                            }
                        }

                        .transfer-order {
                            .order-label {
                                font-weight: 500;
                                color: #606266;
                            }

                            .order-tag {
                                font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
                                font-size: 12px;
                            }
                        }

                        .event-operator {
                            .operator-label {
                                font-weight: 500;
                                color: #606266;
                            }

                            .operator-name {
                                color: #303133;
                                font-weight: 500;
                            }
                        }

                        .event-remark {
                            .remark-label {
                                font-weight: 500;
                                color: #606266;
                            }

                            .remark-text {
                                color: #606266;
                            }
                        }

                        .event-description {
                            .content-text {
                                .transfer-type-tag {
                                    display: inline-block;
                                    font-weight: 500;
                                    border: none;
                                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
                                    
                                    &.quick-return-type {
                                        animation: pulse 2s infinite;
                                        font-weight: bold;
                                        box-shadow: 0 2px 6px rgba(230, 162, 60, 0.3);
                                    }
                                    
                                    &.return-type {
                                        box-shadow: 0 2px 6px rgba(245, 108, 108, 0.3);
                                    }
                                    
                                    &.transfer-type {
                                        box-shadow: 0 2px 6px rgba(64, 158, 255, 0.3);
                                    }
                                    
                                    &.normal-type {
                                        box-shadow: 0 2px 6px rgba(103, 194, 58, 0.3);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        .timeline-empty {
            padding: 60px 0;
            text-align: center;

            .empty-icon {
                font-size: 64px;
                color: #c0c4cc;
            }

            :deep(.el-empty__description) {
                font-size: 14px;
                color: #909399;
            }
        }
    }
}



// 深度样式覆盖
:deep(.el-card__body) {
    padding: 20px;
    overflow: visible;
    height: auto;
}

// 时间线卡片特殊处理
.timeline-card :deep(.el-card__body) {
    padding: 0 !important;
    display: flex !important;
    flex-direction: column !important;
    height: 100% !important;
    overflow: hidden !important;
}

:deep(.el-descriptions__body) {
    background: #fafbfc;
}

// 快捷退货标签脉冲动画
// 套盒提示区域样式
.kit-alert {
    margin-bottom: 16px;
    border-radius: 8px;

    :deep(.el-alert__title) {
        font-size: 14px;
        line-height: 1.6;
    }
}

.kit-product-list {
    margin-bottom: 16px;
    padding: 12px;
    background: #fdf6ec;
    border: 1px solid #faecd8;
    border-radius: 8px;

    .kit-product-list-header {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 10px;
        font-size: 13px;
        font-weight: 500;
        color: #e6a23c;
    }

    .kit-codes-wrapper {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .kit-code-tag {
        font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
        font-size: 11px;
    }
}

:deep(.el-descriptions__table) {
    border-radius: 8px;
    overflow: hidden;
}

:deep(.el-descriptions__cell) {
    padding: 12px 16px;
}

:deep(.el-timeline-item__content) {
    padding-left: 20px;
}

// 当前节点脉冲动画
@keyframes pulse {
    0% {
        box-shadow: 0 0 0 0 rgba(103, 194, 58, 0.7);
    }

    70% {
        box-shadow: 0 0 0 10px rgba(103, 194, 58, 0);
    }

    100% {
        box-shadow: 0 0 0 0 rgba(103, 194, 58, 0);
    }
}
</style>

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

                    <!-- 生命周期状态条 -->
                    <div v-if="tracingResult" class="lifecycle-bar">
                        <div class="step-row">
                            <div
                                v-for="(step, si) in lifecycleSteps"
                                :key="si"
                                class="step-item"
                                :class="{
                                    reached: step.reached,
                                    current: step.current,
                                    future: !step.reached && !step.current
                                }">
                                <div class="step-icon">
                                    <el-icon><component :is="step.icon" /></el-icon>
                                </div>
                                <div class="step-label">{{ step.label }}</div>
                                <div v-if="step.current" class="step-marker">
                                    <el-icon><location-filled /></el-icon>
                                </div>
                            </div>
                            <template v-for="(step, si) in lifecycleSteps" :key="'wrap-' + si">
                                <div v-if="si < lifecycleSteps.length - 1" class="step-connector"
                                    :class="{ reached: step.reached }" />
                            </template>
                        </div>
                        <div class="stage-hint">
                            <el-tag
                                :type="(currentStageData?.tagType || 'info') as any"
                                size="small"
                                effect="dark"
                                class="stage-tag">
                                <el-icon style="margin-right: 4px;">
                                    <component :is="currentStageData?.icon" />
                                </el-icon>
                                {{ currentStageData?.label || '未知状态' }}
                            </el-tag>
                            <span class="stage-desc">{{ currentStageText }}</span>
                        </div>
                    </div>

                    <!-- 当前所在位置卡片 -->
                    <div v-if="tracingResult && currentLocationText" class="location-card">
                        <el-icon class="location-pin">
                            <location-filled />
                        </el-icon>
                        <span class="location-text">当前位置：</span>
                        <span class="location-value">{{ currentLocationText }}</span>
                    </div>

                    <el-descriptions :column="1" border size="default" class="info-descriptions">
                        <el-descriptions-item label="查询条码" label-class-name="desc-label">
                            <div class="code-display">
                                <el-tag :type="tracingResult.isBoxCode ? 'warning' : 'info'" size="default" class="code-tag">{{ tracingResult.code }}</el-tag>
                                <el-tag v-if="tracingResult.isBoxCode" size="small" type="warning" effect="plain" class="code-type-tag">箱码</el-tag>
                                <el-tag v-else size="small" type="info" effect="plain" class="code-type-tag">产品码</el-tag>
                            </div>
                        </el-descriptions-item>
                        <el-descriptions-item label="品牌名称" label-class-name="desc-label">
                            <span class="desc-value">{{ brandName }}</span>
                        </el-descriptions-item>
                        <el-descriptions-item label="产品名称" label-class-name="desc-label">
                            <span class="desc-value">{{ productName }}</span>
                        </el-descriptions-item>
                        <el-descriptions-item label="包装形态" label-class-name="desc-label">
                            <div class="package-info">
                                <template v-if="!tracingResult.isBoxCode">
                                    <el-tag v-if="tracingResult.kitInfo?.belongsToKit" size="small" type="warning" class="package-tag">
                                        套盒 {{ tracingResult.kitInfo.kitCode }}
                                    </el-tag>
                                    <el-tag v-if="tracingResult.packlog?.packStatus === 1" size="small" type="warning" class="package-tag">
                                        箱装 {{ tracingResult.itemcode?.relatedBoxCode || '' }}
                                    </el-tag>
                                    <el-tag v-if="!tracingResult.kitInfo?.belongsToKit && tracingResult.packlog?.packStatus !== 1" size="small" type="info" class="package-tag">
                                        散件
                                    </el-tag>
                                </template>
                                <template v-else>
                                    <el-tag size="small" :type="tracingResult.packlog?.packStatus === 2 ? 'danger' : 'success'" class="package-tag">
                                        {{ tracingResult.packlog?.packStatus === 2 ? '已拆包' : '整包' }}
                                    </el-tag>
                                </template>
                            </div>
                        </el-descriptions-item>

                        <!-- 销售信息展示 -->
                        <template v-if="tracingResult.itemcode?.soldTime">
                            <el-descriptions-item label="售出时间" label-class-name="desc-label">
                                <div class="sold-info">
                                    <el-icon><shopping-cart /></el-icon>
                                    <span class="desc-value">{{ formatTime(tracingResult.itemcode.soldTime) }}</span>
                                </div>
                            </el-descriptions-item>
                            <el-descriptions-item label="购买人" label-class-name="desc-label">
                                <div class="buyer-info">
                                    <el-icon class="buyer-icon">
                                        <user />
                                    </el-icon>
                                    <span class="desc-value">{{ tracingResult.buyer?.nickname || "微信用户" }}</span>
                                </div>
                            </el-descriptions-item>
                            <el-descriptions-item
                                label="购买人电话" v-if="tracingResult.buyer?.phone"
                                label-class-name="desc-label">
                                <el-icon><iphone /></el-icon>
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
                </el-card>  <!-- 空状态 -->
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
                            <span class="timeline-title">产品流转轨迹</span>
                            <el-tag v-if="timelineEvents.length > 0" type="info" size="small" class="event-count">
                                共 {{ timelineEvents.length }} 个事件
                            </el-tag>
                        </div>
                        <div v-if="timelineEvents.length > 0" class="timeline-subtitle">
                            按时间倒序排列，最新事件显示在最上方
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
                            <el-tooltip content="已被取消或撤销的转运单，不参与当前实际物流" placement="top">
                                <el-icon class="cancelled-info-icon"><info-filled /></el-icon>
                            </el-tooltip>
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
    Right,
    Iphone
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
    currentDealerName?: string;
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
    currentDealerName?: string;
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
        'success': '✅ 已完成',
        'primary': '🔵 已确认',
        'warning': '⏳ 待处理',
        'info': 'ℹ️ 信息'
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

// 格式化时间
function formatTime(date: string | Date | undefined | null): string {
    if (!date) return '';
    const d = new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${h}:${min}`;
}

// ---- 生命周期状态计算 ----

// 当前产品所处的生命周期阶段（0-4）
const lifecycleStage = computed(() => {
    if (!tracingResult.value) return 0;
    const r = tracingResult.value;

    // 已售出是最高阶段
    if (r.itemcode?.soldTime) return 5;

    // 有已完成（status===1）的流转记录 → 已入库
    if (r.transfers && r.transfers.some(t => t.status === 1)) return 4;

    // 有流转中（status===0）的流转记录 → 出库中
    if (r.transfers && r.transfers.some(t => t.status === 0)) return 3;

    // 有打包记录 → 已打包
    if (r.packlog) return 2;

    // 有码信息 → 已生产入库
    if (r.itemcode) return 1;

    return 0;
});

// 生命周期各阶段定义
const lifecycleSteps = computed(() => {
    if (!tracingResult.value) return [];
    const stage = lifecycleStage.value;

    // 箱码和产品码有不同的生命周期
    if (tracingResult.value.isBoxCode) {
        return [
            { label: '收包入库', icon: Box, reached: stage >= 1, current: stage === 1 },
            { label: '出库', icon: ArrowUpBold, reached: stage >= 2, current: stage === 2 },
            { label: '到货入库', icon: ArrowDownBold, reached: stage >= 3, current: stage === 3 },
            { label: '已售出', icon: ShoppingCart, reached: stage >= 4, current: stage === 4 },
        ].slice(0, 4);
    }

    return [
        { label: '生产入库', icon: Goods, reached: stage >= 1, current: stage === 1 },
        { label: '已打包', icon: Box, reached: stage >= 2, current: stage === 2 },
        { label: '出库', icon: ArrowUpBold, reached: stage >= 3, current: stage === 3 },
        { label: '到货入库', icon: ArrowDownBold, reached: stage >= 4, current: stage === 4 },
        { label: '已售出', icon: ShoppingCart, reached: stage >= 5, current: stage === 5 },
    ];
});

// 当前阶段的数据（标签、图标、颜色）
const currentStageData = computed(() => {
    if (!tracingResult.value) return null;
    const stage = lifecycleStage.value;
    const r = tracingResult.value;

    if (stage === 5) return { label: '已售出', icon: ShoppingCart, tagType: 'success' };
    if (stage >= 4) return { label: '已入库', icon: ArrowDownBold, tagType: 'success' };
    if (stage >= 3) {
        const transfer = r.transfers && r.transfers.find(t => t.status === 0) || (r.transfers && r.transfers[r.transfers.length - 1]);
        return { label: '出库中', icon: ArrowUpBold, tagType: 'warning', transfer };
    }
    if (stage >= 2) return { label: '已打包', icon: Box, tagType: 'info' };
    if (stage >= 1) return { label: '在库', icon: Goods, tagType: 'info' };
    return { label: '未知', icon: Goods, tagType: 'info' };
});

// 当前阶段详细文本
const currentStageText = computed(() => {
    if (!tracingResult.value) return '';
    const r = tracingResult.value;

    if (r.itemcode?.soldTime) {
        return `已于 ${formatTime(r.itemcode.soldTime)} 售出给 ${r.buyer?.nickname || '微信用户'}`;
    }

    if (r.transfers && r.transfers.length > 0) {
        const last = r.transfers[r.transfers.length - 1];
        if (last.status === 0) {
            return `从 ${last.fromDealerName} 发往 ${last.toDealerName}，转运中`;
        }
        if (last.status === 1) {
            return `已由 ${last.receiverName || '经销商'} 签收，位于 ${last.toDealerName}`;
        }
    }

    if (r.isBoxCode) {
        return r.packlog ? '已完成收包，在库待流转' : '箱码信息待确认';
    }
    return r.itemcode ? '已生产入库，在库待流转' : '';
});

// 当前位置文本
const currentLocationText = computed(() => {
    if (!tracingResult.value) return '';
    const r = tracingResult.value;

    // 已售出：显示购买方位置
    if (r.itemcode?.soldTime) return '';

    // 有已完成在途中的流转
    if (r.transfers && r.transfers.length > 0) {
        const last = r.transfers[r.transfers.length - 1];
        if (last.status === 1) {
            // 已完成
            return `${last.toDealerName}`;
        }
        if (last.status === 0) {
            // 流转中
            return `${last.fromDealerName} → ${last.toDealerName}`;
        }
    }

    // 无流转记录，显示初始位置
    if (r.isBoxCode && r.packlog) {
        return r.packlog.currentDealerName || '总部';
    }
    if (r.itemcode) {
        return r.itemcode.currentDealerName || '总部';
    }
    return '';
});

// 生成时间线事件
const timelineEvents = computed(() => {
    if (!tracingResult.value) return [];

    const events: any[] = [];

    // 1. 最后阶段：添加销售事件（如果已售出）
    if (tracingResult.value.itemcode?.soldTime) {
        let buyerInfo = `${tracingResult.value.buyer?.nickname || '微信用户'}`;
        if (tracingResult.value.buyer?.phone) {
            buyerInfo += ` (${tracingResult.value.buyer?.phone})`;
        }
        events.push({
            timestamp: tracingResult.value.itemcode.soldTime,
            title: '🛒 已售出',
            content: `购买人: ${buyerInfo}`,
            operator: tracingResult.value.recommender?.name || '',
            remark: tracingResult.value.recommender?.phone ? `推荐人电话: ${tracingResult.value.recommender?.phone}` : '',
            type: 'success',
            icon: ShoppingCart,
            isCurrent: true // 已售出是最终状态
        });
    }

    // 2. 中间阶段：添加流转事件
    if (tracingResult.value.transfers) {
        tracingResult.value.transfers.forEach((transfer, index) => {
            // 在productCodes字段中追踪的是散货还是装箱
            const isPacked = !!(transfer.boxCodes && transfer.boxCodes.indexOf(tracingResult.value?.code || '') > -1);
            const isUnpacked = !!(transfer.productCodes && transfer.productCodes.indexOf(tracingResult.value?.code || '') > -1);
            let modeLabel = '';
            if (transfer.productCodes || transfer.boxCodes) {
                if (index === 0) { /* first event: always packed */ }
                modeLabel = isPacked ? '装箱' : (isUnpacked ? '散货' : '');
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
                        typeLabel = '正常流转';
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

            // 运单方向描述
            const direction = `${transfer.fromDealerName} → ${transfer.toDealerName}`;

            // 出库事件
            events.push({
                timestamp: transfer.transferStartTime,
                title: `🚚 从 ${transfer.fromDealerName} 出库`,
                content: `<div>发往 <strong>${transfer.toDealerName}</strong></div><div style="margin-top: 6px;">${typeTagsHtml}${modeLabel ? ' <span class="transfer-type-tag" style="background-color: #909399; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin-left: 4px;">' + modeLabel + '</span>' : ''}</div>`,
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
                    title: `📦 已到达 ${transfer.toDealerName}`,
                    content: `<div>由 <strong>${transfer.receiverName || '经销商'}</strong> 确认签收</div><div style="margin-top: 6px;">${typeTagsHtml}${modeLabel ? ' <span class="transfer-type-tag" style="background-color: #909399; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin-left: 4px;">' + modeLabel + '</span>' : ''}</div>`,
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
            title: '📋 打包装箱',
            content: `箱码: <strong>${tracingResult.value.packlog.boxCode}</strong>`,
            operator: tracingResult.value.packlog.packOperator || '系统',
            remark: `本箱包含 ${tracingResult.value.packlog.productCodes?.length || 0} 个产品码`,
            type: 'info',
            icon: Box,
            isCurrent: false,
            sortOrder: 0
        });
    }    // 按时间戳排序，最新的在最上面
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

            // 生命周期状态条
            .lifecycle-bar {
                margin-bottom: 16px;
                padding: 16px;
                background: #f8faff;
                border: 1px solid #e8edf5;
                border-radius: 10px;

                .step-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 12px;
                    position: relative;

                    .step-item {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 6px;
                        position: relative;
                        z-index: 1;

                        .step-icon {
                            width: 36px;
                            height: 36px;
                            border-radius: 50%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            font-size: 16px;
                            transition: all 0.3s ease;

                            .el-icon { font-size: 16px; }
                        }

                        .step-label {
                            font-size: 11px;
                            color: #909399;
                            white-space: nowrap;
                            font-weight: 500;
                        }

                        .step-marker {
                            position: absolute;
                            top: -6px;
                            right: -6px;
                            color: #67c23a;
                            font-size: 14px;
                            animation: pulse-marker 1.5s ease-in-out infinite;
                        }

                        // 状态：已到达
                        &.reached {
                            .step-icon {
                                background: #e6f7e6;
                                color: #67c23a;
                                border: 2px solid #67c23a;
                            }
                            .step-label { color: #67c23a; font-weight: 600; }
                        }

                        // 状态：当前位置
                        &.current {
                            .step-icon {
                                background: #67c23a;
                                color: #fff;
                                border: 2px solid #67c23a;
                                box-shadow: 0 2px 8px rgba(103, 194, 58, 0.4);
                                transform: scale(1.08);
                            }
                            .step-label { color: #67c23a; font-weight: 600; }
                        }

                        // 状态：未到达
                        &.future {
                            .step-icon {
                                background: #f5f7fa;
                                color: #c0c4cc;
                                border: 2px solid #e4e7ed;
                            }
                            .step-label { color: #c0c4cc; }
                        }
                    }

                    .step-connector {
                        flex: 1;
                        height: 2px;
                        background: #e4e7ed;
                        margin: 0 4px;
                        position: relative;
                        top: -12px;

                        &.reached {
                            background: #67c23a;
                        }
                    }
                }

                .stage-hint {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    padding-top: 12px;
                    border-top: 1px dashed #e8edf5;

                    .stage-tag {
                        flex-shrink: 0;
                        display: flex;
                        align-items: center;
                        font-size: 12px;
                        padding: 4px 10px;
                    }

                    .stage-desc {
                        font-size: 13px;
                        color: #606266;
                        line-height: 1.5;
                    }
                }
            }

            // 当前位置卡片
            .location-card {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-bottom: 16px;
                padding: 10px 14px;
                background: linear-gradient(135deg, #f0f9ff 0%, #e6f7ff 100%);
                border: 1px solid #bae7ff;
                border-radius: 8px;

                .location-pin {
                    font-size: 16px;
                    color: #409eff;
                    flex-shrink: 0;
                }
                .location-text {
                    font-size: 13px;
                    font-weight: 500;
                    color: #606266;
                    flex-shrink: 0;
                }
                .location-value {
                    font-size: 14px;
                    font-weight: 600;
                    color: #409eff;
                }
            }

            // 查询码行内标签
            .code-display {
                display: flex;
                align-items: center;
                gap: 6px;

                .code-tag {
                    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
                    font-size: 13px;
                    font-weight: 500;
                }
                .code-type-tag {
                    font-size: 11px;
                }
            }

            // 包装形态标签组
            .package-info {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;

                .package-tag {
                    font-size: 12px;
                }
            }

            // 售出信息
            .sold-info {
                display: flex;
                align-items: center;
                gap: 6px;
                color: #67c23a;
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

// 时间线副标题
.timeline-subtitle {
    font-size: 12px;
    color: #909399;
    padding: 0 0 4px 28px;
    margin-top: -8px;
}

// 撤销记录信息图标
.cancelled-info-icon {
    font-size: 14px;
    color: #c0c4cc;
    cursor: help;
    flex-shrink: 0;
    &:hover {
        color: #909399;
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

// 生命周期当前位置跳动动画
@keyframes pulse-marker {
    0%, 100% {
        opacity: 1;
        transform: scale(1);
    }
    50% {
        opacity: 0.6;
        transform: scale(1.3);
    }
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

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
                        <!-- 可选品牌 ≤1 → 隐藏品牌筛选（用户不感知多品牌，数据固定该品牌） -->
                        <el-select
v-if="brandOptions.length > 1" v-model="selectedBrand" :placeholder="brandClearable ? '选择品牌筛选（可选）' : '请选择品牌（必选）'"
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

                    <!-- 收货异常挂起提示 -->
                    <el-alert
                        v-if="tracingResult.itemcode?.exceptionPending === 1"
                        :title="`该码当前处于收货异常挂起状态（转运单ID: ${tracingResult.itemcode.exceptionTransferId || '-'}）`"
                        type="error"
                        show-icon
                        :closable="false"
                        class="kit-alert"
                    />

                    <!-- 整箱收货异常挂起提示（箱码查询） -->
                    <el-alert
                        v-if="tracingResult.isBoxCode && tracingResult.packlog?.exceptionPending === 1"
                        :title="`该整箱当前处于收货异常挂起状态（转运单ID: ${tracingResult.packlog.exceptionTransferId || '-'}）`"
                        type="error"
                        show-icon
                        :closable="false"
                        class="kit-alert"
                    />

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
                                    <span class="desc-value">{{ tracingResult.buyer?.nickName || "微信用户" }}</span>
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

                        <!-- 质量问题标记（退货数据明细只在流转轨迹时间线展示，信息卡仅提示质量状态） -->
                        <el-descriptions-item
                            label="质量问题" v-if="tracingResult.itemcode?.isQualityIssue === 1"
                            label-class-name="desc-label">
                            <el-tag type="danger" size="small">是</el-tag>
                        </el-descriptions-item>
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
                            <!-- 截图导出 -->
                            <el-button
                                v-if="timelineEvents.length > 0"
                                type="primary" plain size="small"
                                :loading="exporting"
                                class="export-btn"
                                @click="exportTimelineImage">
                                <el-icon v-if="!exporting"><camera /></el-icon>
                                截图
                            </el-button>
                        </div>
                        <div v-if="timelineEvents.length > 0" class="timeline-subtitle">
                            按时间倒序排列，最新事件显示在最上方
                        </div>
                        <el-alert
                            v-if="isDealerTrace"
                            :title="traceScopeTitle"
                            type="warning"
                            show-icon
                            :closable="false"
                            class="scope-alert"
                        />
                    </template>

                    <div v-loading="loading" class="timeline-content">
                        <el-timeline v-if="timelineEvents.length > 0" class="custom-timeline">
                            <el-timeline-item
v-for="(item, index) in timelineEvents" :key="index"
                                :timestamp="item.timestamp" :type="item.type || 'primary'" 
                                placement="top" size="large"
                                :class="['timeline-item', { 'current-node': item.isCurrent }]">
                                <div class="event-card" :class="{ 'current-event': item.isCurrent, 'is-collapsed': collapsedEvents.has(index) }">
                                    <div class="event-header" @click="toggleEvent(index)">
                                        <h4 class="event-title">
                                            {{ item.title }}
                                            <el-tag
v-if="item.isCurrent" type="success" size="small"
                                                class="current-tag">
                                                <el-icon><location-filled /></el-icon>
                                                当前位置
                                            </el-tag>
                                        </h4>
                                        <div class="header-right">
                                            <el-tag :type="item.type" size="small" class="event-type-tag">
                                                {{ item.eventTypeText || getEventTypeText(item.type) }}
                                            </el-tag>
                                            <el-icon class="collapse-arrow">
                                                <arrow-down />
                                            </el-icon>
                                        </div>
                                    </div>

                                    <!-- 收起时的副标题:方向/签收信息,展开后内容区已有,不重复显示 -->
                                    <div v-if="item.subtitle && collapsedEvents.has(index)" class="event-subtitle">
                                        {{ item.subtitle }}
                                    </div>

                                    <div v-show="!collapsedEvents.has(index)" class="event-content">
                                        <div v-if="item.content" class="event-description">
                                            <div class="content-text" v-html="item.content"></div>
                                        </div>

                                        <!-- 转运单号 -->
                                        <p v-if="item.transferOrderNumber" class="transfer-order">
                                            <span class="order-label">转运单号：</span>
                                            <el-tag type="warning" size="small" class="order-tag">
                                                {{ item.transferOrderNumber }}
                                            </el-tag>
                                        </p>

                                        <p v-if="item.operator" class="event-operator">
                                            <span class="operator-label">操作人：</span>
                                            <span class="operator-name">{{ item.operator }}</span>
                                        </p>

                                        <p v-if="item.remark" class="event-remark">
                                            <span class="remark-label">备注：</span>
                                            <span class="remark-text">{{ item.remark }}</span>
                                        </p>
                                    </div>
                                </div>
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
                                <div class="cancelled-transfer-header">
                                    <div class="cancelled-num">
                                        <el-tag type="warning" size="small" class="cancelled-order-tag">
                                            {{ transfer.transferOrderNumber }}
                                        </el-tag>
                                    </div>
                                    <el-tag type="danger" size="small" class="cancelled-status-tag">
                                        已撤销
                                    </el-tag>
                                </div>

                                <div class="cancelled-route">
                                    <span class="route-from">{{ transfer.fromDealerName }}</span>
                                    <span class="route-arrow">→</span>
                                    <span class="route-to">{{ transfer.toDealerName }}</span>
                                </div>

                                <div class="cancelled-details">
                                    <div class="detail-row">
                                        <span class="detail-label">创建时间</span>
                                        <span class="detail-value">{{ transfer.createTime }}</span>
                                    </div>
                                    <div class="detail-row">
                                        <span class="detail-label">操作人</span>
                                        <span class="detail-value">{{ transfer.senderName }}</span>
                                    </div>
                                    <div v-if="transfer.remark" class="detail-row detail-row-full">
                                        <span class="detail-label">撤销原因</span>
                                        <span class="detail-value">{{ transfer.remark }}</span>
                                    </div>
                                </div>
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

        <!-- 截图导出专用模板：渲染在屏幕外，仅用于生成流转轨迹长图 -->
        <div v-if="exportVisible" ref="exportRef" class="export-template">
            <div class="export-header">
                <div class="export-title-row">
                    <span class="export-title">产品流转轨迹</span>
                    <span class="export-time">导出时间：{{ formatTime(new Date()) }}</span>
                </div>
                <div class="export-meta">
                    <div class="meta-item meta-item-full">
                        <span class="meta-label">查询条码</span>
                        <span class="meta-value mono">{{ tracingResult?.code }}</span>
                        <span class="meta-chip">{{ tracingResult?.isBoxCode ? '箱码' : '产品码' }}</span>
                    </div>
                    <div class="meta-item">
                        <span class="meta-label">品牌名称</span>
                        <span class="meta-value">{{ brandName }}</span>
                    </div>
                    <div class="meta-item">
                        <span class="meta-label">产品名称</span>
                        <span class="meta-value">{{ productName }}</span>
                    </div>
                    <div class="meta-item">
                        <span class="meta-label">包装形态</span>
                        <span class="meta-value">{{ exportPackText }}</span>
                    </div>
                    <div class="meta-item" v-if="currentLocationTitle">
                        <span class="meta-label">当前位置</span>
                        <span class="meta-value">{{ currentLocationTitle }}</span>
                    </div>
                    <div class="meta-item" v-if="isDealerTrace">
                        <span class="meta-label">溯源范围</span>
                        <span class="meta-value">{{ traceScopeTitle }}</span>
                    </div>
                    <div class="meta-item" v-if="tracingResult?.returnRecords?.length">
                        <span class="meta-label">用户退货</span>
                        <span class="meta-value">共 {{ tracingResult.returnRecords.length }} 次 · 最近 {{ formatTime(tracingResult.returnRecords[0].createTime) }}</span>
                    </div>
                    <div class="meta-item">
                        <span class="meta-label">事件数量</span>
                        <span class="meta-value">共 {{ timelineEvents.length }} 个事件（按时间倒序）</span>
                    </div>
                </div>
            </div>

            <div class="export-body">
                <div
                    v-for="(item, index) in timelineEvents"
                    :key="index"
                    class="export-event"
                    :class="{ 'is-current': item.isCurrent }">
                    <div class="event-rail">
                        <span class="rail-dot"></span>
                        <span v-if="index < timelineEvents.length - 1" class="rail-line"></span>
                    </div>
                    <div class="event-main">
                        <div class="event-time">{{ formatTime(item.timestamp) }}</div>
                        <div class="event-row">
                            <span class="event-name">{{ item.title }}</span>
                            <span class="event-chip" :class="`chip-${item.type || 'info'}`">
                                {{ item.eventTypeText || getEventTypeText(item.type) }}
                            </span>
                            <span v-if="item.isCurrent" class="event-chip chip-current">当前位置</span>
                        </div>
                        <div v-if="item.content" class="event-html" v-html="item.content"></div>
                        <div v-if="item.transferOrderNumber" class="event-line">
                            <span class="line-label">转运单号：</span>
                            <span class="line-value mono">{{ item.transferOrderNumber }}</span>
                        </div>
                        <div v-if="item.operator" class="event-line">
                            <span class="line-label">操作人：</span>
                            <span class="line-value">{{ item.operator }}</span>
                        </div>
                        <div v-if="item.remark" class="event-line">
                            <span class="line-label">备注：</span>
                            <span class="line-value">{{ item.remark }}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div class="export-footer">罗丽芬数字化系统 · 一物一码溯源</div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, nextTick } from 'vue';
import { ElMessage } from 'element-plus';
import html2canvas from 'html2canvas';
import { useCool } from '/@/cool';
import { useUserStore } from '../../base/store/user';
import {
    ArrowDown,
    ArrowUpBold,
    ArrowDownBold,
    Box,
    Camera,
    Goods,
    ShoppingCart,
    User,
    Search,
    Clock,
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
    toDealerParentName?: string; // 总部直发门店时，门店的上级经销商名称（后端附加，无则为空）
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
    receiptMode?: string; // scan/manual-confirm/auto
    receiptMeta?: any;
    exceptionStatus?: number; // 0-无异常 1-待处理 2-已解决
    exceptionMeta?: any;
    codeTrace?: string; // 被查码在本单中的收货状态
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
    currentDealerId?: number;
    exceptionPending?: number; // 收货异常挂起 0-否 1-是
    exceptionTransferId?: number;
    exceptionType?: string; // missing-缺货 extra-多货
    isQualityIssue?: number; // 质量问题退货标记 0-否 1-是（退货时写入，不自动清除）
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
    exceptionPending?: number; // 收货异常挂起 0-否 1-是
    exceptionTransferId?: number;
    exceptionType?: string;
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
    traceMode?: 'global' | 'dealer'; // global-全局溯源 dealer-经销商溯源
    traceDealerName?: string; // 经销商溯源时当前查询经销商的名称
    verifyFlows?: VerifyFlow[]; // 扫码验证流水(每次扫码一条)
    legacyVerifyLog?: LegacyVerifyLog | null; // 老数据回退的按码汇总行
    returnRecords?: ReturnRecord[]; // 终端消费者退货退款记录(按产品码;箱码/套盒为空)
}

interface KitInfo {
    belongsToKit: boolean;
    originalCode: string;
    kitCode: string;
    attachmentCodeValues: string[];
    productQuantity: number;
}

// 扫码验证流水(每次扫码一条)
interface VerifyFlow {
    id: number;
    code: string;
    verifyTime: string;
    verifyResult: number; // 0-假 1-真
    userId: number | null; // null=未登录
    identity: string | null; // 扫码人身份快照 user-用户 expert-美容师 guide-美导
    userNickName: string | null; // 昵称快照
    productName?: string | null;
    brandName?: string | null;
    longitude?: number | null;
    latitude?: number | null;
}

// 老数据回退:按码汇总行(流水功能上线前的合并记录)
interface LegacyVerifyLog {
    code: string;
    verifyTime: string;
    verifyResult: number;
    verifyCount: number;
    productName?: string | null;
}

// 终端消费者退货退款记录(后端 inventory_return_records,按产品码存储)
interface ReturnRecord {
    id: number;
    codeValue: string;
    returnOrderNumber?: string | null; // 退货单号
    productName?: string | null;
    catNumber?: string | null;
    soldDealerName?: string | null; // 原售出门店
    dealerName?: string | null; // 退货处理门店
    buyerName?: string | null;
    recommenderName?: string | null;
    soldTime?: string | null; // 原售出时间快照(退货后码上的售出信息会被清空,快照是唯一出处)
    createTime: string; // 退货时间
    isQualityIssue: number; // 0-否 1-是
    qualityIssueTime?: string | null;
    isPointsReclaimed: number; // 是否回收积分 0-否 1-是
    reclaimedPointsTotal: number;
    reclaimedPurchasePoints: number;
    reclaimedSalePoints: number;
    operatorName?: string | null; // 退货经办店员
    remark?: string | null;
    status: number; // 0-正常 1-已撤销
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
        const res = await service.brand.brand.list({ status: 1 });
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

// 收起的流转卡片索引集合（收起后仅显示标题行）
const collapsedEvents = ref<Set<number>>(new Set());

// 切换卡片收起/展开
function toggleEvent(index: number) {
    const next = new Set(collapsedEvents.value);
    if (next.has(index)) {
        next.delete(index);
    } else {
        next.add(index);
    }
    collapsedEvents.value = next;
}

// 撤销的转运单列表
const cancelledTransfers = computed(() => {
    return tracingResult.value?.cancelledTransfers || [];
});

// 当前查询结果是否为经销商溯源（后端已按经销商范围截取链路）
const isDealerTrace = computed(() => tracingResult.value?.traceMode === 'dealer');

const traceScopeTitle = computed(() => {
    if (!isDealerTrace.value) return '';
    const name = tracingResult.value?.traceDealerName || '当前经销商';
    return `溯源范围：经销商【${name}】经手链路（自您接手起至最终去向）`;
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
    collapsedEvents.value = new Set(); // 新查询重置卡片展开状态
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
        // 无权限 / 品牌不匹配时提示友好信息
        if (error.message && error.message.includes('未经您经手')) {
            ElMessage.warning('该条码未经您经手，无法查询溯源信息');
        } else if (error.message && error.message.includes('溯源产品品牌不符')) {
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
        'danger': '验真失败',
        'info': '信息'
    };
    return typeMap[type] || '未知';
}

// 扫码人身份文案(与 userapp 对齐:expert-美容师 / guide-美导)
function identityText(identity: string | null | undefined): string {
    if (identity === 'expert') return '美容师';
    if (identity === 'guide') return '美导';
    if (identity === 'user') return '用户';
    return '';
}

// 扫码人展示名:身份 · 昵称
function scanUserDisplay(flow: VerifyFlow): string {
    if (!flow.userId) return '游客(未登录)';
    const role = identityText(flow.identity);
    const name = flow.userNickName || '微信用户';
    return role ? `${role} · ${name}` : name;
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

// ===== 流转轨迹截图导出 =====

const exporting = ref(false);
const exportVisible = ref(false); // 导出模板可见性（渲染在屏幕外，截图后隐藏）
const exportRef = ref<HTMLElement | null>(null);

// 包装形态文本（与页面左侧信息卡保持一致，供截图头部使用）
const exportPackText = computed(() => {
    const r = tracingResult.value;
    if (!r) return '未知';
    if (r.isBoxCode) {
        return r.packlog?.packStatus === 2 ? '已拆包' : '整包';
    }
    if (r.kitInfo?.belongsToKit) {
        return `套盒 ${r.kitInfo.kitCode}`;
    }
    if (r.packlog?.packStatus === 1) {
        return `箱装 ${r.itemcode?.relatedBoxCode || ''}`;
    }
    return '散件';
});

// 当前位置（取时间线上标记"当前位置"的事件标题）
const currentLocationTitle = computed(() => {
    const cur = timelineEvents.value.find((e: any) => e.isCurrent);
    return cur ? cur.title : '';
});

// 修正 html2canvas 的文字基线测量环境，返回还原函数
//
// html2canvas@1.4.1 的 FontMetrics.parseMetrics 会往「主文档」body 里插一个 visibility:hidden
// 的容器 + 一张 1x1 透明 gif，用 `img.offsetTop - span.offsetTop + 2` 当作基线高度，
// 再按「文字落笔点 = 文本盒顶部 + 基线」绘制。这里有两个坑：
// 1. Tailwind Preflight 的全局 `img { display: block }` 让那张 gif 掉到下一行，
//    量出来的"基线"变成一个行盒的高度（12px 字号量成 18px，真实约 13px），
//    所有文字整体下移 5~10px —— 带底色的标签里表现最明显（实测偏下 5~9.75px）；
// 2. 末尾那个经验性的 `+ 2` 在本项目字体下多加了约 1px（实测残留偏下 0.75~1.5px）。
// 基线测量发生在主文档而不是 onclone 拿到的克隆文档，所以必须往 document.head 注入样式，
// 在 onclone 里改 line-height 是无效的。
function patchHtml2canvasMetrics(): () => void {
    const style = document.createElement('style');
    style.textContent = `
        body > div[style*="visibility: hidden"] > img[src^="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP"] {
            display: inline !important;    /* 还原占位图的行内盒，基线不再被量成行盒高度 */
            margin-bottom: 1px !important; /* 上移 1px，抵消 parseMetrics 末尾的 +2 补偿 */
        }
    `;
    document.head.appendChild(style);
    return () => style.remove();
}

// 生成流转轨迹截图并下载
async function exportTimelineImage() {
    if (!tracingResult.value || exporting.value) return;
    exporting.value = true;
    exportVisible.value = true;
    // 基线测量修正样式，截图结束后移除
    const unpatchMetrics = patchHtml2canvasMetrics();
    try {
        await nextTick();
        // 等待一帧，确保屏幕外模板渲染完成
        await new Promise((resolve) => requestAnimationFrame(resolve));

        // 超长轨迹时降低缩放，避免超出浏览器 canvas 尺寸上限
        const height = exportRef.value?.scrollHeight || 0;
        const scale = height > 12000 ? 1 : height > 7000 ? 1.5 : 2;

        const canvas = await html2canvas(exportRef.value as HTMLElement, {
            scale,
            backgroundColor: '#f5f7fa',
            useCORS: true
        });

        // 下载图片
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const t = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}`;
        a.href = url;
        a.download = `流转轨迹_${tracingResult.value.code}_${t}.png`;
        a.click();
        ElMessage.success('流转轨迹截图已生成');
    } catch (e: any) {
        console.error('生成流转轨迹截图失败:', e);
        ElMessage.error(`生成截图失败: ${e?.message || '请稍后重试'}`);
    } finally {
        unpatchMetrics();
        exportVisible.value = false;
        exporting.value = false;
    }
}

// 提取 HTML 内容首个块(无块则整段)的纯文本,作为卡片收起时的副标题
function firstBlockText(html: string): string {
    const m = html.match(/<div[^>]*>([\s\S]*?)<\/div>/i);
    const seg = m ? m[1] : html;
    return seg.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
}

// 异常解决动作文案
function resolveActionText(action: string, type: string) {
  if (type === 'missing') {
    if (action === 'back_to_source') return '退回发货方';
    if (action === 'received_at_destination') return '追认到货（收货方）';
    if (action === 'write_off') return '确认丢失写销';
  } else {
    if (action === 'receive_at_destination') return '收货方追认接收';
    if (action === 'return_to_owner') return '退回原持有人';
  }
  return action;
}

// 生成时间线事件
const timelineEvents = computed(() => {
    if (!tracingResult.value) return [];

    const events: any[] = [];

    // 终端消费者退货退款上下文（后端已按 createTime DESC 返回，[0] 即最近一次退货）
    const returnRecords = tracingResult.value.returnRecords || [];
    const isSoldNow = !!tracingResult.value.itemcode?.soldTime;
    // 最后一条流转的时间点（出库/入库取较晚者），用于判断退货是否是该码最新动向
    const lastTransferTs = (tracingResult.value.transfers || []).reduce((max, t) => {
        const outTs = t.transferStartTime ? new Date(t.transferStartTime).getTime() : new Date(t.createTime).getTime();
        const inTs = t.transferConfirmTime ? new Date(t.transferConfirmTime).getTime() : 0;
        return Math.max(max, outTs, inTs);
    }, 0);
    // 最新退货晚于最后一条流转、且当前未复售 → 退货才是"当前位置"
    // （不能只看"有退货且未售出"，否则退→出库→入库后入库事件会被错误压制）
    const hasOpenReturn =
        returnRecords.length > 0 && !isSoldNow &&
        new Date(returnRecords[0].createTime).getTime() > lastTransferTs;

    // 1. 最后阶段：添加销售事件（如果已售出）
    if (tracingResult.value.itemcode?.soldTime) {
        // 实体字段为 nickName（user_info 表 nickname 为历史遗留列）
        let buyerInfo = `${tracingResult.value.buyer?.nickName || '微信用户'}`;
        if (tracingResult.value.buyer?.phone) {
            buyerInfo += ` (${tracingResult.value.buyer?.phone})`;
        }
        events.push({
            timestamp: tracingResult.value.itemcode.soldTime,
            title: '已售出',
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
            
            // 构建类型标签HTML（内联样式，页面与导出截图共用；行高 normal 与导出模板标签保持一致）
            let typeTagsHtml = `<span class="transfer-type-tag ${typeInfo.typeClass}" style="background-color: ${typeInfo.bgColor}; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; line-height: normal; margin-right: 4px;">${typeInfo.typeLabel}</span>`;

            if (typeInfo.quickReturnInfo) {
                typeTagsHtml = `<span class="transfer-type-tag ${typeInfo.quickReturnInfo.class}" style="background-color: ${typeInfo.quickReturnInfo.bgColor}; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; line-height: normal; margin-right: 4px; font-weight: bold;">${typeInfo.quickReturnInfo.label}</span>` + typeTagsHtml;
            }

            // 运单方向描述
            const direction = `${transfer.fromDealerName} → ${transfer.toDealerName}`;

            // 总部直发门店时，展示门店的上级经销商（后端 getTraceInfo 附加，非总部直发为空）
            const parentText = transfer.toDealerParentName
                ? `（上级：${transfer.toDealerParentName}）`
                : '';
            // content 为 v-html（页面与导出截图共用），沿用内联样式；灰色弱化为辅助信息
            const parentHtml = transfer.toDealerParentName
                ? ` <span style="color: #909399; font-size: 13px;">（上级：${transfer.toDealerParentName}）</span>`
                : '';

            // 出库事件
            events.push({
                timestamp: transfer.transferStartTime,
                title: `从 ${transfer.fromDealerName} 出库`,
                subtitle: `发往 ${transfer.toDealerName}${parentText}`, // 收起时仍可见的方向信息
                content: `<div>发往 <strong>${transfer.toDealerName}</strong>${parentHtml}</div><div style="margin-top: 6px;">${typeTagsHtml}${modeLabel ? ' <span class="transfer-type-tag" style="background-color: #909399; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; line-height: normal; margin-left: 4px;">' + modeLabel + '</span>' : ''}</div>`,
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
                const isNotSold = !tracingResult.value!.itemcode?.soldTime && !hasOpenReturn;
                const codeTrace = transfer.codeTrace || 'manual_received';
                const modeLabelHtml = modeLabel ? ` <span class="transfer-type-tag" style="background-color: #909399; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; line-height: normal; margin-left: 4px;">${modeLabel}</span>` : '';

                // 按被查码在本单中的实际收货状态渲染（诚实展示：声称≠到货）
                let title = `已到达 ${transfer.toDealerName}`;
                let desc = `由 <strong>${transfer.receiverName || '经销商'}</strong> 确认签收`;
                let evtType = 'success';
                let isCurrent = isLastTransfer && isNotSold;

                if (codeTrace === 'in_transit') {
                    // 流转中，不做入库事件
                } else if (codeTrace === 'missing_pending') {
                    title = `发货已确认，但该码未实际到货（异常挂起）`;
                    desc = `<div>声称发往 <strong>${transfer.toDealerName}</strong>，实际未收到</div><div>当前位置：<strong>${transfer.fromDealerName}（发货方）</strong></div>`;
                    evtType = 'warning';
                    isCurrent = false;
                } else if (codeTrace === 'extra_pending') {
                    title = `多收货物（异常挂起）`;
                    desc = `<div>该码不在转运单清单中，已挂起等待解决</div><div>当前位置：<strong>${transfer.toDealerName}（收货方）</strong></div>`;
                    evtType = 'warning';
                    isCurrent = false;
                } else if (codeTrace === 'box_missing') {
                    title = `整箱声称发货但实际未到（异常挂起）`;
                    desc = `<div>箱内产品码挂起待处理</div><div>当前位置：<strong>${transfer.fromDealerName}（发货方）</strong></div>`;
                    evtType = 'warning';
                    isCurrent = false;
                } else if (codeTrace === 'box_partial') {
                    title = `整箱部分收到（已拆包）`;
                    desc = `<div>箱内部分产品到货、部分缺失，已拆包挂起待处理</div>`;
                    evtType = 'warning';
                    isCurrent = false;
                } else if (codeTrace === 'box_extra_pending') {
                    title = `多收整箱（异常挂起）`;
                    desc = `<div>该整箱不在转运单清单中，与箱内码一起挂起等待解决</div><div>当前位置：<strong>${transfer.toDealerName}（收货方）</strong></div>`;
                    evtType = 'warning';
                    isCurrent = false;
                } else if (codeTrace === 'box_extra_resolved') {
                    title = `多收整箱已处理`;
                    desc = `<div>箱内挂起码已全部处理</div>`;
                    evtType = 'success';
                    isCurrent = false;
                } else if (codeTrace === 'manual_received' || codeTrace === 'box_manual_received') {
                    // 标题体现入库经销商，确认方式细节放描述
                    title = `已入库 ${transfer.toDealerName}`;
                    desc = `由 <strong>${transfer.receiverName || '经销商'}</strong> 整单人工确认签收（未逐码核验）`;
                    evtType = 'info';
                } else if (codeTrace === 'auto_received' || codeTrace === 'box_auto_received') {
                    title = `已入库 ${transfer.toDealerName}`;
                    desc = `超期未人工确认，由系统自动确认收货`;
                    evtType = 'info';
                } else if (codeTrace.startsWith('missing_resolved_')) {
                    const action = codeTrace.replace('missing_resolved_', '');
                    title = `异常处理：${resolveActionText(action, 'missing')}`;
                    desc = `缺失码已处理：${resolveActionText(action, 'missing')}`;
                    evtType = 'success';
                    isCurrent = isLastTransfer && isNotSold;
                } else if (codeTrace.startsWith('extra_resolved_')) {
                    const action = codeTrace.replace('extra_resolved_', '');
                    title = `异常处理：${resolveActionText(action, 'extra')}`;
                    desc = `多出码已处理：${resolveActionText(action, 'extra')}`;
                    evtType = 'success';
                    isCurrent = false;
                }

                events.push({
                    timestamp: transfer.transferConfirmTime,
                    title,
                    subtitle: firstBlockText(desc), // 收起时仍可见的签收信息
                    content: `<div>${desc}</div><div style="margin-top: 6px;">${typeTagsHtml}${modeLabelHtml}</div>`,
                    operator: transfer.receiverName || '系统',
                    remark: transfer.remark || '',
                    transferOrderNumber: transfer.transferOrderNumber,
                    type: evtType,
                    icon: ArrowDownBold,
                    isCurrent,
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
            title: '打包装箱',
            content: `箱码: <strong>${tracingResult.value.packlog.boxCode}</strong>`,
            operator: tracingResult.value.packlog.packOperator || '系统',
            remark: `本箱包含 ${tracingResult.value.packlog.productCodes?.length || 0} 个产品码`,
            type: 'info',
            icon: Box,
            isCurrent: false,
            sortOrder: 0
        });
    }

    // 4. 扫码验证事件(每次扫码一条;老数据无流水时回退展示按码汇总)
    const flows = tracingResult.value.verifyFlows || [];
    if (flows.length > 0) {
        flows.forEach(flow => {
            const isFake = flow.verifyResult === 0;
            // 被扫的可能是套盒父码(查询的是套盒内产品码时),标注避免混淆
            const codeNote =
                flow.code !== tracingResult.value?.code
                    ? `(套盒码 ${flow.code} 被扫)`
                    : '';
            const coordText =
                flow.longitude != null && flow.latitude != null
                    ? `扫码坐标: ${Number(flow.longitude).toFixed(5)}, ${Number(flow.latitude).toFixed(5)}`
                    : '';
            events.push({
                timestamp: flow.verifyTime,
                title: isFake
                    ? `被扫码验证${codeNote}(验真失败)`
                    : `被扫码验证${codeNote}`,
                content: isFake
                    ? `<div>扫码人: <strong>${scanUserDisplay(flow)}</strong></div><div style="color:#f56c6c;margin-top:4px;">该码验真失败,疑似假码或无效码</div>`
                    : `<div>扫码人: <strong>${scanUserDisplay(flow)}</strong></div>`,
                operator: '',
                remark: coordText,
                type: isFake ? 'danger' : 'success',
                isCurrent: false, // 扫码是验证行为,不改变货物位置,不参与"当前位置"判定
                sortOrder: 3, // 同一时间戳时排在流转事件之后
                eventTypeText: isFake ? '验真失败' : '扫码验真' // 覆盖通用 tag 文案
            });
        });
    } else if (tracingResult.value.legacyVerifyLog) {
        // 老数据回退:合并记录未逐次落流水,展示粗粒度汇总
        const lv = tracingResult.value.legacyVerifyLog;
        events.push({
            timestamp: lv.verifyTime, // 首次验真时间,事件出现在时间线对应位置
            title: '历史扫码记录',
            content: `<div>历史扫码 <strong>${lv.verifyCount}</strong> 次,首次验真时间 ${formatTime(lv.verifyTime)}</div><div>当时未逐次记录明细</div>`,
            operator: '',
            remark: lv.verifyResult === 0 ? '最近验真结果: 失败' : '',
            type: lv.verifyResult === 0 ? 'warning' : 'info',
            isCurrent: false,
            sortOrder: 3,
            eventTypeText: '扫码验真'
        });
    }

    // 5. 用户退货退款：每条退货记录一个事件，多轮"退→复售→再退"按各自退货时间自然穿插。
    // 原售出时间用记录里的 soldTime 快照（退货后码上的售出信息已被清空，快照是唯一出处）
    returnRecords.forEach((r, idx) => {
        const qualityTag = r.isQualityIssue === 1
            ? ` <span class="transfer-type-tag" style="background-color: #f56c6c; color: white; padding: 2px 6px; border-radius: 4px; font-size: 12px; line-height: normal; margin-left: 4px;">质量问题</span>`
            : '';
        const pointsText = r.isPointsReclaimed
            ? `回收积分 ${r.reclaimedPointsTotal}（购 ${r.reclaimedPurchasePoints ?? 0} / 销 ${r.reclaimedSalePoints ?? 0}）`
            : '未回收积分';
        events.push({
            timestamp: r.createTime, // 退货时间；原售出时间放 content，不与"已售出"事件抢位
            title: '用户退货退款',
            content:
                `<div>退货门店：<strong>${r.dealerName || '未知'}</strong>${qualityTag}</div>` +
                `<div style="margin-top: 6px;">原售出：${r.soldTime ? formatTime(r.soldTime) : '—'} · ${r.soldDealerName || '未知门店'}</div>` +
                `<div style="margin-top: 6px;">购买人：${r.buyerName || '微信用户'}${r.recommenderName ? '　推荐人：' + r.recommenderName : ''}</div>` +
                `<div style="margin-top: 6px;">${pointsText}</div>`,
            operator: r.operatorName || '',
            remark: r.remark || '',
            transferOrderNumber: r.returnOrderNumber || '',
            type: 'danger', // 红色与页面既有"经销商退货"标签(#f56c6c)同色系
            eventTypeText: '用户退货', // 必须显式覆盖：getEventTypeText.danger 默认文案是"验真失败"
            isCurrent: hasOpenReturn && idx === 0, // 退货是最新动向时，仅最近一次退货标"当前位置"
            sortOrder: 3 // 与扫码同档（消费者行为）；同秒按插入顺序，实践中不构成问题
        });
    });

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
// 溯源模式提示
.scope-alert {
    margin-top: 8px;
}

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

                    .export-btn {
                        margin-left: 0;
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
                            background: #fff;
                            border: 1px solid #f0f0f0;
                            border-radius: 8px;
                            padding: 14px;
                            transition: border-color 0.2s ease;

                            &:hover {
                                border-color: #e6a23c;
                            }

                            .cancelled-transfer-header {
                                display: flex;
                                justify-content: space-between;
                                align-items: center;
                                margin-bottom: 12px;

                                .cancelled-order-tag {
                                    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
                                    font-size: 11px;
                                }
                            }

                            .cancelled-route {
                                display: flex;
                                align-items: center;
                                gap: 8px;
                                margin-bottom: 12px;
                                padding: 8px 10px;
                                background: #fafafa;
                                border-radius: 6px;

                                .route-from,
                                .route-to {
                                    font-size: 13px;
                                    font-weight: 500;
                                    color: #303133;
                                }

                                .route-arrow {
                                    font-size: 14px;
                                    color: #bfbfbf;
                                }
                            }

                            .cancelled-details {
                                .detail-row {
                                    display: flex;
                                    padding: 3px 0;
                                    font-size: 13px;
                                    line-height: 1.6;

                                    .detail-label {
                                        width: 70px;
                                        flex-shrink: 0;
                                        color: #bfbfbf;
                                        font-size: 12px;
                                    }

                                    .detail-value {
                                        flex: 1;
                                        color: #303133;
                                        font-size: 13px;
                                        font-weight: 500;
                                        word-break: break-all;
                                    }

                                    &.detail-row-full {
                                        flex-direction: column;

                                        .detail-label {
                                            width: auto;
                                            margin-bottom: 2px;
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
                        width: 14px !important;
                        height: 14px !important;
                        border-radius: 50% !important;
                        background: #67c23a !important;
                        border: none !important;
                        margin: 4px 0;
                        display: block !important;
                    }

                    :deep(.el-timeline-item__tail) {
                        border-left: 2px solid #67c23a;
                    }
                }

                :deep(.el-timeline-item__icon) {
                    width: 10px !important;
                    height: 10px !important;
                    border-radius: 50% !important;
                    background: #c0c4cc !important;
                    border: none !important;
                    margin: 6px 2px;
                    display: block !important;
                }

                :deep(.el-timeline-item__timestamp) {
                    font-size: 13px;
                    color: #909399;
                    font-weight: 500;
                }

                .event-card {
                    background: #fff;
                    border: 1px solid #f0f0f0;
                    border-radius: 8px;
                    padding: 14px;
                    margin-bottom: 16px;
                    transition: border-color 0.2s ease;

                    &.current-event {
                        border-color: #67c23a;
                    }

                    &:hover {
                        border-color: #409eff;
                    }

                    .event-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: flex-start;
                        margin-bottom: 16px;
                        cursor: pointer;
                        user-select: none;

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

                        .header-right {
                            display: flex;
                            align-items: center;
                            gap: 8px;
                            flex-shrink: 0;
                            margin-left: 8px;

                            .event-type-tag {
                                font-size: 11px;
                            }

                            .collapse-arrow {
                                font-size: 14px;
                                color: #909399;
                                transition: transform 0.2s ease;
                            }
                        }
                    }

                    // 收起后仅显示标题行
                    &.is-collapsed {
                        .event-header {
                            margin-bottom: 0;
                        }

                        .collapse-arrow {
                            transform: rotate(-90deg);
                        }
                    }

                    // 收起时展示的副标题(发货方向/签收信息)
                    .event-subtitle {
                        font-size: 13px;
                        color: #909399;
                        margin: 2px 0 12px 0;
                        line-height: 1.5;
                        word-break: break-all;
                    }

                    .event-content {

                        .event-description,
                        .transfer-order,
                        .event-operator,
                        .event-remark {
                            margin: 0 0 12px 0;
                            font-size: 14px;
                            line-height: 1.6;

                            &:last-child {
                                margin-bottom: 0;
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
    padding: 6px 0 4px 28px;
}

// 撤销记录信息图标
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


// 查询码行内标签
.code-display {
    display: flex;
    align-items: center;
    gap: 6px;
}
.code-type-tag { font-size: 11px; }

// 包装形态标签组
.package-info {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}
.package-tag { font-size: 12px; }

// 售出信息
.sold-info {
    display: flex;
    align-items: center;
    gap: 6px;
    color: #67c23a;
}

// ===== 流转轨迹截图导出模板（渲染在屏幕外，仅用于生成图片） =====
.export-template {
    position: fixed;
    left: -10000px;
    top: 0;
    width: 820px;
    z-index: -1;
    background: #f5f7fa;
    padding: 24px;
    font-family: 'Helvetica Neue', Helvetica, 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif;

    .mono {
        font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    }

    .export-header {
        background: #fff;
        border-radius: 12px;
        padding: 20px 24px;
        margin-bottom: 20px;
        border-top: 4px solid #409eff;

        .export-title-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 16px;

            .export-title {
                font-size: 22px;
                font-weight: 700;
                color: #303133;
            }

            .export-time {
                font-size: 13px;
                color: #909399;
            }
        }

        .export-meta {
            display: flex;
            flex-wrap: wrap;

            .meta-item {
                width: 50%;
                display: flex;
                align-items: center;
                padding: 6px 0;
                font-size: 14px;

                &.meta-item-full {
                    width: 100%;
                }

                .meta-label {
                    width: 80px;
                    flex-shrink: 0;
                    color: #909399;
                    font-size: 13px;
                }

                .meta-value {
                    color: #303133;
                    font-weight: 500;
                    word-break: break-all;

                    &.mono {
                        font-size: 14px;
                    }
                }

                .meta-chip {
                    // 垂直空间由 padding 撑开，行高 normal 只为了让标签更紧凑；
                    // 文字能否居中取决于基线测量，见 patchHtml2canvasMetrics
                    display: inline-block;
                    margin-left: 8px;
                    background: #ecf5ff;
                    color: #409eff;
                    border: 1px solid #d9ecff;
                    border-radius: 4px;
                    padding: 3px 8px;
                    font-size: 12px;
                    line-height: normal;
                }
            }
        }
    }

    .export-body {
        background: #fff;
        border-radius: 12px;
        padding: 24px;

        .export-event {
            display: flex;

            .event-rail {
                width: 20px;
                flex-shrink: 0;
                display: flex;
                flex-direction: column;
                align-items: center;

                .rail-dot {
                    width: 12px;
                    height: 12px;
                    border-radius: 50%;
                    background: #c0c4cc;
                    margin-top: 4px;
                    flex-shrink: 0;
                }

                .rail-line {
                    width: 2px;
                    flex: 1;
                    background: #e4e7ed;
                    margin: 4px 0;
                }
            }

            &.is-current .event-rail .rail-dot {
                background: #67c23a;
            }

            .event-main {
                flex: 1;
                min-width: 0;
                padding: 0 0 24px 12px;

                .event-time {
                    font-size: 13px;
                    color: #909399;
                    font-weight: 500;
                    margin-bottom: 6px;
                }

                .event-row {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    margin-bottom: 8px;

                    .event-name {
                        font-size: 16px;
                        font-weight: 600;
                        color: #303133;
                        margin-right: 8px;
                    }

                    .event-chip {
                        // 同 .meta-chip：行高 normal 只为紧凑，居中靠基线测量修正
                        display: inline-block;
                        border-radius: 4px;
                        padding: 3px 8px;
                        font-size: 12px;
                        line-height: normal;

                        &.chip-success {
                            background: #f0f9eb;
                            color: #67c23a;
                        }

                        &.chip-primary {
                            background: #ecf5ff;
                            color: #409eff;
                        }

                        &.chip-warning {
                            background: #fdf6ec;
                            color: #e6a23c;
                        }

                        &.chip-danger {
                            background: #fef0f0;
                            color: #f56c6c;
                        }

                        &.chip-info {
                            background: #f4f4f5;
                            color: #909399;
                        }

                        &.chip-current {
                            background: #67c23a;
                            color: #fff;
                            font-weight: 500;
                        }
                    }
                }

                .event-html {
                    font-size: 14px;
                    color: #606266;
                    line-height: normal;

                    :deep(strong) {
                        color: #303133;
                    }

                    // v-html 内的类型标签已有内联样式，这里兜底间距
                    .transfer-type-tag {
                        display: inline-block;
                    }
                }

                .event-line {
                    font-size: 13px;
                    line-height: normal;
                    margin-top: 4px;

                    .line-label {
                        color: #909399;
                    }

                    .line-value {
                        color: #303133;
                        font-weight: 500;
                        word-break: break-all;
                    }
                }
            }

            &:last-child .event-main {
                padding-bottom: 0;
            }
        }
    }

    .export-footer {
        text-align: center;
        font-size: 12px;
        color: #c0c4cc;
        padding-top: 16px;
    }
}

</style>

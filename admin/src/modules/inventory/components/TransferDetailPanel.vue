<template>
    <el-drawer v-model="visible" title="流转单明细" size="65%" :destroy-on-close="true">
        <template #default>
            <div class="detail-drawer-content">
                <!-- 顶部操作区域：确认收货和核验按钮 -->
                <div v-if="props.isInbound && props.transferData?.status === 0" class="top-action-section mb-4">
                    <div v-if="!isCheckMode" class="action-buttons-container">
                        <div class="action-header">
                            <span class="action-title">收货操作</span>
                            <el-tag type="warning" size="small">待收货</el-tag>
                        </div>
                        <div class="action-buttons">
                            <el-button type="primary" @click="enterCheckMode">
                                <el-icon class="mr-1">
                                    <camera />
                                </el-icon>
                                详情核验
                            </el-button>
                            <el-button type="success" @click="confirmReceipt" :disabled="!props.transferData">
                                <el-icon class="mr-1">
                                    <check />
                                </el-icon>
                                快速签收
                            </el-button>
                        </div>
                    </div>
                </div>

                <!-- 核验模式界面 -->
                <div
v-if="isCheckMode && props.isInbound && props.transferData?.status === 0"
                    class="check-mode-panel mb-4">
                    <div class="check-mode-header">
                        <div class="mode-info">
                            <el-icon class="mr-1">
                                <camera />
                            </el-icon>
                            <span>核验模式</span>
                            <el-tag type="success" size="small" class="ml-2">激活</el-tag>
                        </div>
                        <div class="mode-actions">
                            <el-button type="danger" @click="exitCheckMode">
                                <el-icon class="mr-1">
                                    <close />
                                </el-icon>
                                退出核验
                            </el-button>
                            <!-- 核验完毕按钮 -->
                            <el-button type="primary" @click="completeCheck">
                                <el-icon class="mr-1">
                                    <check />
                                </el-icon>
                                核验完毕
                            </el-button>
                        </div>
                    </div>

                    <div class="check-mode-content">
                        <!-- 进度统计 -->
                        <div class="progress-section mb-3">
                            <div class="progress-header">
                                <span>核验进度</span>
                                <span class="progress-stats">{{ scannedCount }}/{{ totalCodesCount }}</span>
                            </div>
                            <el-progress
:percentage="progressPercentage" :color="progressColor" :stroke-width="6"
                                class="mb-2" />
                            <div class="progress-details">
                                <el-tag type="success" size="small">
                                    整箱: {{ scannedBoxCount }}/{{ expectedBoxCount }}
                                </el-tag>
                                <el-tag v-if="expectedSingleCount > 0" type="info" size="small" class="ml-2">
                                    散件: {{ scannedSingleCount }}/{{ expectedSingleCount }}
                                </el-tag>
                                <el-tag v-if="isAllScanned" type="success" size="small" class="ml-2">
                                    <el-icon class="mr-1">
                                        <check />
                                    </el-icon>
                                    全部完成
                                </el-tag>
                            </div>
                        </div>

                        <!-- 扫码输入 -->
                        <div class="scan-section mb-3">
                            <div class="scan-input-row mb-3">
                                <el-input
v-model="scanCodeInput" placeholder="请扫描或输入条码" clearable
                                    @keyup.enter="handleScanCode" class="scan-input" size="large">
                                    <template #prefix>
                                        <el-icon>
                                            <camera />
                                        </el-icon>
                                    </template>
                                </el-input>
                                <el-button type="primary" @click="handleScanCode" size="small" class="scan-button">
                                    <el-icon class="mr-1">
                                        <camera />
                                    </el-icon>
                                    核对
                                </el-button>
                            </div>

                            <!-- 扫码结果 -->
                            <div v-if="lastScanResult" :class="['scan-result', 'mt-2', lastScanResult.type]">
                                <el-icon class="mr-1">
                                    <check v-if="lastScanResult.type === 'success'" />
                                    <warning v-else-if="lastScanResult.type === 'extra'" />
                                    <close v-else />
                                </el-icon>
                                <span>{{ lastScanResult.message }}</span>
                            </div>
                        </div>

                        <!-- 额外码显示区域 -->
                        <div v-if="extraCodes.size > 0" class="extra-codes-section mb-3">
                            <div class="extra-codes-header">
                                <el-icon class="mr-1">
                                    <warning />
                                </el-icon>
                                <span>不在原转运单中的码</span>
                                <el-tag type="warning" size="small" class="ml-2">{{ extraCodes.size }} 个</el-tag>
                            </div>
                            <div class="extra-codes-list">
                                <div v-for="code in Array.from(extraCodes)" :key="code" class="extra-code-item">


                                    <el-tag type="danger" closable @close="removeExtraCode(code)">{{ code }}</el-tag>
                                </div>
                            </div>
                        </div>

                        <!-- 核验操作按钮 -->
                        <div class="check-actions">
                            <!-- 核验完毕按钮已移动到顶部 -->
                        </div>
                    </div>
                </div>
                <el-row :gutter="24">
                    <!-- 左侧：基本信息和产品明细 -->
                    <el-col :span="12">
                        <!-- 基本信息卡片 -->
                        <div class="info-card mb-4">
                            <div class="card-header">
                                <el-icon class="header-icon">
                                    <document />
                                </el-icon>
                                <span class="header-title">基本信息</span>
                            </div>
                            <div class="card-content">
                                <el-descriptions :column="1" border size="default">
                                    <el-descriptions-item label="流转单号" label-class-name="desc-label">
                                        <span class="desc-value">{{
                                            transferData?.transferOrderNumber
                                        }}</span>
                                    </el-descriptions-item>
                                    <el-descriptions-item label="发货经销商" label-class-name="desc-label">
                                        <span class="desc-value">{{
                                            transferData?.fromDealerName
                                        }}</span>
                                    </el-descriptions-item>
                                    <el-descriptions-item label="目标经销商" label-class-name="desc-label">
                                        <span class="desc-value">{{
                                            transferData?.toDealerName
                                        }}</span>
                                    </el-descriptions-item>
                                    <el-descriptions-item label="发货时间" label-class-name="desc-label">
                                        <span class="desc-value">{{
                                            transferData?.transferStartTime
                                        }}</span>
                                    </el-descriptions-item>
                                    <el-descriptions-item v-if="transferData?.remark" label="备注" label-class-name="desc-label">
                                        <span class="desc-value">{{ transferData?.remark }}</span>
                                    </el-descriptions-item>
                                </el-descriptions>
                            </div>
                        </div>

                        <!-- 物流信息卡片 -->
                        <div class="info-card">
                            <div class="card-header">
                                <el-icon class="header-icon">
                                    <van />
                                </el-icon>
                                <span class="header-title">物流信息</span>
                                <el-button
                                    v-if="!props.isInbound && logisticsNo && !logisticsEditing" type="text"
                                    size="small" class="header-edit-btn" @click="startEditLogistics">
                                    <el-icon>
                                        <edit />
                                    </el-icon>
                                    修改
                                </el-button>
                            </div>
                            <div class="card-content">
                                <!-- 编辑模式：出库侧录入/修改物流单号 -->
                                <el-form
                                    v-if="logisticsEditing" :model="logisticsForm" label-width="88px"
                                    @submit.prevent>
                                    <el-form-item label="物流单号">
                                        <el-input
                                            v-model="logisticsForm.logisticsNo" placeholder="请输入或扫描物流单号"
                                            @change="handleLogisticsNoChange" @input="handleLogisticsNoInput"
                                            clearable />
                                    </el-form-item>
                                    <el-form-item label="物流公司">
                                        <el-input
                                            v-model="logisticsForm.logisticsCompany" placeholder="请输入物流公司名称"
                                            clearable />
                                    </el-form-item>
                                    <div class="logistics-form-actions">
                                        <el-button size="small" @click="cancelEditLogistics">取消</el-button>
                                        <el-button
                                            size="small" type="primary" :loading="isSubmittingLogistics"
                                            @click="submitLogisticsInfo">
                                            保存
                                        </el-button>
                                    </div>
                                </el-form>

                                <!-- 展示模式 -->
                                <template v-else>
                                    <!-- 无物流单号 -->
                                    <div v-if="!logisticsNo" class="logistics-empty">
                                        <el-empty description="暂无物流信息" :image-size="48">
                                            <el-button
                                                v-if="!props.isInbound" type="primary" size="small"
                                                @click="startEditLogistics">
                                                录入物流信息
                                            </el-button>
                                        </el-empty>
                                    </div>
                                    <!-- 有物流单号：摘要（号码+当前位置）+ 可展开轨迹 -->
                                    <template v-else>
                                        <div class="logistics-summary">
                                            <div class="logistics-row">
                                                <span class="logistics-label">物流单号</span>
                                                <span class="logistics-number">{{ logisticsNo }}</span>
                                                <el-button
                                                    type="text" size="small" class="copy-btn"
                                                    @click="copyLogisticsNo(logisticsNo)">
                                                    <el-icon>
                                                        <copy-document />
                                                    </el-icon>
                                                    复制
                                                </el-button>
                                            </div>
                                            <div v-if="logisticsCompany" class="logistics-row">
                                                <span class="logistics-label">物流公司</span>
                                                <span class="logistics-value">{{ logisticsCompany }}</span>
                                            </div>
                                            <div class="logistics-row">
                                                <span class="logistics-label">当前位置</span>
                                                <span class="logistics-value logistics-location">
                                                    {{ currentLogisticsLocation }}
                                                </span>
                                            </div>
                                        </div>
                                        <div class="logistics-detail-toggle">
                                            <el-button type="text" @click="toggleLogisticsDetail">
                                                <el-icon>
                                                    <arrow-down v-if="!logisticsExpanded" />
                                                    <arrow-up v-else />
                                                </el-icon>
                                                {{ logisticsExpanded ? '收起物流流转详情' : '查看物流流转详情' }}
                                            </el-button>
                                        </div>

                                        <!-- 展开的轨迹时间线 -->
                                        <div v-if="logisticsExpanded" class="logistics-timeline-block">
                                            <div v-if="isQueryingLogistics" class="timeline-loading">
                                                <el-icon class="is-loading">
                                                    <loading />
                                                </el-icon>
                                                <span>正在查询物流轨迹...</span>
                                            </div>
                                            <el-empty
                                                v-else-if="logisticsTracking.length === 0" description="暂无物流轨迹信息"
                                                :image-size="48">
                                                <el-button
                                                    type="primary" size="small" @click="queryLogisticsTracking">
                                                    查询物流轨迹
                                                </el-button>
                                            </el-empty>
                                            <el-timeline v-else class="logistics-timeline">
                                                <el-timeline-item
                                                    v-for="(item, index) in logisticsTracking" :key="index"
                                                    :timestamp="item.time" :type="index === 0 ? 'primary' : 'info'"
                                                    :color="index === 0 ? '#409EFF' : '#909399'">
                                                    <div class="timeline-item">
                                                        <div
                                                            class="timeline-status"
                                                            :class="{ 'current': index === 0 }">
                                                            {{ item.status }}
                                                        </div>
                                                        <div v-if="item.location" class="timeline-location">
                                                            <el-icon>
                                                                <location />
                                                            </el-icon>
                                                            {{ item.location }}
                                                        </div>
                                                        <div v-if="item.description" class="timeline-desc">
                                                            {{ item.description }}
                                                        </div>
                                                    </div>
                                                </el-timeline-item>
                                            </el-timeline>
                                        </div>
                                    </template>
                                </template>
                            </div>
                        </div>

                        <!-- 产品明细卡片 -->
                        <div class="info-card">
                            <div class="card-header">
                                <el-icon class="header-icon">
                                    <box />
                                </el-icon>
                                <span class="header-title">产品明细</span>
                                <el-tag v-if="productDetails.length > 0" type="info" size="small" class="count-tag">
                                    {{ productDetails.length }} 种产品
                                </el-tag>
                            </div>
                            <div class="card-content">
                                <div class="table-container">
                                    <template v-if="productDetails.length > 0">
                                        <el-table
:data="productDetails" size="default" stripe
                                            style="width: 100%; font-size: 14px" :height="480">
                                            <el-table-column
prop="catNumber" label="货号" width="120"
                                                show-overflow-tooltip>
                                                <template #default="{ row }">
                                                    <span class="product-id">{{
                                                        row.catNumber || '-'
                                                    }}</span>
                                                </template>
                                            </el-table-column>
                                            <el-table-column
prop="productName" label="产品名" min-width="140"
                                                show-overflow-tooltip>
                                                <template #default="{ row }">
                                                    <span class="product-name">{{ row.productName || '未知产品'
                                                    }}{{
                                                            row.source === 'miduo' ? ' [米多]' : ''
                                                        }}</span>
                                                </template>
                                            </el-table-column>
                                            <el-table-column
prop="packedBoxCount" label="整箱数" width="90"
                                                align="center">
                                                <template #default="{ row }">
                                                    <el-tag type="success" size="small" effect="light">
                                                        {{ row.packedBoxCount }}
                                                    </el-tag>
                                                </template>
                                            </el-table-column>
                                            <el-table-column
prop="unpackedProductCount" label="散件数" width="90"
                                                align="center">
                                                <template #default="{ row }">
                                                    <el-tag type="info" size="small" effect="light">
                                                        {{ row.unpackedProductCount }}
                                                    </el-tag>
                                                </template>
                                            </el-table-column>
                                            <el-table-column
prop="totalProductCount" label="总数量" width="90"
                                                align="center">
                                                <template #default="{ row }">
                                                    <el-tag type="warning" size="small" effect="light">
                                                        {{ row.totalProductCount }}
                                                    </el-tag>
                                                </template>
                                            </el-table-column>
                                        </el-table>
                                    </template>
                                    <el-empty v-else description="暂无产品明细数据" :image-size="80">
                                        <template #image>
                                            <el-icon size="80" style="color: #d1d5db"><data-line /></el-icon>
                                        </template>
                                    </el-empty>
                                </div>
                            </div>
                        </div>
                    </el-col>

                    <!-- 右侧：一物一码明细 -->
                    <el-col :span="12">
                        <div class="info-card">
                            <div class="card-header">
                                <el-icon class="header-icon">
                                    <tickets />
                                </el-icon>
                                <span class="header-title">一物一码明细</span>
                                <el-tag v-if="filteredCodes.length > 0" type="info" size="small" class="count-tag">
                                    {{ filteredCodes.length }} 个码
                                </el-tag>
                                <el-button
v-if="filteredCodes.length > 0" type="danger" size="small"
                                    style="margin-left: 16px" @click="exportTransferDetailExcel">
                                    <el-icon style="margin-right: 4px">
                                        <download />
                                    </el-icon>
                                    导出明细
                                </el-button>
                            </div>
                            <div class="card-content">
                                <!-- 搜索框 -->
                                <div class="search-container mb-3">
                                    <el-input
v-model="codeSearchQuery" placeholder="输入箱码或产品码搜索" clearable
                                        @input="handleCodeSearch" size="default">
                                        <template #prefix>
                                            <el-icon>
                                                <search-icon />
                                            </el-icon>
                                        </template>
                                    </el-input>
                                </div>

                                <!-- 码值列表 -->
                                <div class="code-list-container">
                                    <template v-if="filteredCodes.length > 0">
                                        <el-collapse v-model="activeCodeItems" class="code-collapse">
                                            <template v-for="item in filteredCodes" :key="item.code">
                                                <!-- 箱码使用折叠面板 -->
                                                <el-collapse-item
v-if="item.type === 'box'" :name="item.code"
                                                    class="box-collapse-item"
                                                    :class="{ 'verified': isCodeVerified(item.code) && isCheckMode }">
                                                    <template #title>
                                                        <div class="collapse-title">
                                                            <el-tag
:type="item.status === 1
                                                                ? 'success'
                                                                : 'warning'
                                                                " size="small" class="status-tag">
                                                                {{
                                                                    item.status === 1
                                                                        ? '整包'
                                                                        : '拆包'
                                                                }}
                                                            </el-tag>
                                                            <span class="code-text">{{
                                                                item.code
                                                            }}</span>
                                                            <span class="product-name-text">{{ item.catNumber ?
                                                                `[${item.catNumber}] ` : '' }}{{ item.productName ||
                                                                    '未知产品'
                                                                }}{{
                                                                    item.source === 'miduo'
                                                                        ? ' [米多]'
                                                                        : ''
                                                                }}</span>
                                                            <el-tag type="info" size="small" class="count-tag">
                                                                {{
                                                                    item.productCodes?.length || 0
                                                                }}件
                                                            </el-tag>
                                                            <el-icon
v-if="isCodeVerified(item.code) && isCheckMode"
                                                                class="verified-icon">
                                                                <check />
                                                            </el-icon>
                                                        </div>
                                                    </template>
                                                    <div class="collapse-content">
                                                        <div class="product-info mb-3">
                                                            <el-descriptions :column="2" size="small" border>
                                                                <el-descriptions-item label="产品名称">
                                                                    {{ item.catNumber ? `[${item.catNumber}] ` : '' }}{{
                                                                        item.productName ||
                                                                        '未知产品'
                                                                    }}{{
                                                                        item.source === 'miduo'
                                                                            ? ' [米多]'
                                                                            : ''
                                                                    }}
                                                                </el-descriptions-item>
                                                                <el-descriptions-item label="箱状态">
                                                                    {{
                                                                        item.status === 1
                                                                            ? '整包'
                                                                            : '拆包'
                                                                    }}
                                                                </el-descriptions-item>
                                                                <el-descriptions-item label="产品数量" :span="2">
                                                                    {{
                                                                        item.productCodes?.length ||
                                                                        0
                                                                    }}
                                                                    件
                                                                </el-descriptions-item>
                                                            </el-descriptions>
                                                        </div>
                                                        <div v-if="item.productCodes?.length" class="product-codes">
                                                            <h5 class="codes-title">
                                                                箱内产品码：
                                                            </h5>
                                                            <div class="codes-grid">
                                                                <div
v-for="code in item.productCodes" :key="code"
                                                                    class="code-item"
                                                                    :class="{ 'verified': isCodeVerified(code) && isCheckMode }">
                                                                    <span
v-if="
                                                                        codeSearchQuery &&
                                                                        code
                                                                            .toLowerCase()
                                                                            .includes(
                                                                                codeSearchQuery.toLowerCase()
                                                                            )
                                                                    " class="highlighted-code">{{ code }}</span>
                                                                    <span v-else class="normal-code">{{ code }}</span>
                                                                    <el-icon
v-if="isCodeVerified(code) && isCheckMode"
                                                                        class="verified-icon">
                                                                        <check />
                                                                    </el-icon>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </el-collapse-item>
                                            </template>
                                        </el-collapse>

                                        <!-- 单独的产品码 -->
                                        <div class="single-codes">
                                            <template v-for="item in filteredCodes" :key="item.code">
                                                <div
v-if="item.type !== 'box'" class="single-code-item"
                                                    :class="{ 'verified': isCodeVerified(item.code) && isCheckMode }">
                                                    <div class="single-code-header">
                                                        <div class="collapse-title">
                                                            <el-tag type="primary" size="small" class="status-tag">
                                                                产品码
                                                            </el-tag>
                                                            <span class="code-text">{{
                                                                item.code
                                                            }}</span>
                                                            <span class="product-name-text">{{ item.catNumber ?
                                                                `[${item.catNumber}] ` : '' }}{{ item.productName ||
                                                                    '未知产品'
                                                                }}{{
                                                                    item.source === 'miduo'
                                                                        ? ' [米多]'
                                                                        : ''
                                                                }}</span>
                                                            <el-icon
v-if="isCodeVerified(item.code) && isCheckMode"
                                                                class="verified-icon">
                                                                <check />
                                                            </el-icon>
                                                        </div>
                                                    </div>
                                                </div>
                                            </template>
                                        </div>
                                    </template>
                                    <el-empty v-else description="未找到相关码值" :image-size="80">
                                        <template #image>
                                            <el-icon size="80" style="color: #d1d5db"><search-icon /></el-icon>
                                        </template>
                                    </el-empty>
                                </div>
                            </div>
                        </div>
                    </el-col>
                </el-row>
            </div>
        </template>
    </el-drawer>

    <!-- 核验信息弹窗 -->
    <el-dialog
v-model="showCheckResultDialog" title="核验结果" width="600px" :close-on-click-modal="false"
        custom-class="check-result-dialog">
        <!-- 核验统计概览 -->
        <div class="verification-summary">
            <div class="summary-title">
                <el-icon><data-analysis /></el-icon>
                核验统计概览
            </div>
            <div class="summary-grid">
                <div class="summary-item">
                    <div class="summary-label">应核验</div>
                    <div class="summary-value">{{ expectedUnitsText }}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">已核验</div>
                    <div class="summary-value">{{ scannedUnitsText }}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">核验进度</div>
                    <div class="summary-value">{{ progressPercentage }}%</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">额外码数</div>
                    <div class="summary-value" :class="extraCodes.size > 0 ? 'text-warning' : 'text-success'">
                        {{ extraCodes.size }}
                    </div>
                </div>
            </div>
        </div>

        <!-- 对比数据 -->
        <!-- <div class="comparison-section">
            <div class="comparison-title">
                <el-icon><trend-charts /></el-icon>
                与原转运单对比
            </div>
            <div class="comparison-grid">
                <div class="comparison-item">
                    <div class="comparison-label">原单产品种类</div>
                    <div class="comparison-value">{{ productDetails.length }} 种</div>
                </div>
                <div class="comparison-item">
                    <div class="comparison-label">原单总码数</div>
                    <div class="comparison-value">{{ totalCodesCount }} 个</div>
                </div>
                <div class="comparison-item">
                    <div class="comparison-label">实际核验码数</div>
                    <div class="comparison-value">{{ scannedCount }} 个</div>
                </div>
                <div class="comparison-item">
                    <div class="comparison-label">差异情况</div>
                    <div class="comparison-value" :class="getDifferenceClass(totalExpectedCodes, scannedCodes.size)">
                        {{ getDifferenceText(totalExpectedCodes, scannedCodes.size) }}
                    </div>
                </div>
            </div>
        </div> -->


        <template #footer>
            <div class="dialog-actions">
                <!-- 返回继续核验按钮 -->
                <el-button class="dialog-btn dialog-btn-secondary" @click="returnToContinueCheck">
                    <el-icon class="mr-1">
                        <arrow-left />
                    </el-icon>
                    返回继续核验
                </el-button>

                <!-- 100%核验且无额外码：显示确认收货 -->
                <template v-if="isCheckPerfect">
                    <el-button class="dialog-btn dialog-btn-primary" @click="confirmReceiptFromDialog">
                        <el-icon class="mr-1">
                            <check />
                        </el-icon>
                        确认收货
                    </el-button>
                </template>

                <!-- 有异常：显示确认收货并标记异常 -->
                <template v-else>
                    <el-button class="dialog-btn dialog-btn-warning" @click="confirmReceiptWithExceptionFromDialog">
                        <el-icon class="mr-1">
                            <warning />
                        </el-icon>
                        确认收货并标记异常
                    </el-button>
                </template>
            </div>
        </template>
    </el-dialog>
</template>

<script lang="ts" setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useCool } from '/@/cool';
import { useUserStore } from '../../base/store/user';
import {
    Search as SearchIcon,
    Download,
    Document,
    Box,
    DataLine,
    Tickets,
    Camera,
    Check,
    Close,
    Warning,
    ArrowLeft,
    ArrowDown,
    ArrowUp,
    DataAnalysis,
    TrendCharts,
    DocumentCopy,
    Delete,
    InfoFilled,
    Van,
    Edit,
    Location,
    Loading,
    CopyDocument
} from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import { playSuccessSound, playErrorSound, initAudioEffects } from '/@/utils/audioEffects';

const { service } = useCool();
const user = useUserStore();

// 定义props
interface Props {
    visible: boolean;
    transferData: any;
    isInbound?: boolean; // 新增：是否为入库页面调用
}

const props = withDefaults(defineProps<Props>(), {
    visible: false,
    transferData: null,
    isInbound: false
});

// 定义emits
const emit = defineEmits<{
    'update:visible': [value: boolean];
    'confirmed': []; // 新增：确认收货后的事件
    'logistics-updated': []; // 新增：物流信息更新后的事件（父页面刷新列表）
}>();

// 计算属性：弹窗显示状态
const visible = computed({
    get: () => props.visible,
    set: value => emit('update:visible', value)
});

// ===== 物流信息模块状态 =====
const logisticsForm = reactive({
    id: null as number | null,
    logisticsNo: '',
    logisticsCompany: ''
});
const logisticsEditing = ref(false); // 编辑模式（仅出库侧）
const logisticsExpanded = ref(false); // 是否展开物流流转详情
const originalLogistics = ref<any>(null); // 编辑前快照，用于取消还原
const logisticsTracking = ref<any[]>([]);
const isQueryingLogistics = ref(false);
const isSubmittingLogistics = ref(false);

// 面板开关时初始化物流模块
watch(() => props.visible, (val) => {
    if (val) {
        initLogistics();
    }
});

// 初始化物流模块（从 transferData 读取，有单号则自动查轨迹）
function initLogistics() {
    const d = props.transferData;
    logisticsForm.id = d?.id ?? null;
    logisticsForm.logisticsNo = d?.logisticsNo || '';
    logisticsForm.logisticsCompany = d?.logisticsCompany || '';
    logisticsTracking.value = [];
    logisticsExpanded.value = false;
    logisticsEditing.value = false;
    isQueryingLogistics.value = false;
    isSubmittingLogistics.value = false;
    originalLogistics.value = null;
    if (logisticsForm.logisticsNo) {
        queryLogisticsTracking();
    }
}

// 展示用的物流单号/公司（本地表单为准，保存后同步回写）
const logisticsNo = computed(() => logisticsForm.logisticsNo || '');
const logisticsCompany = computed(() => logisticsForm.logisticsCompany || '');

// 当前位置 = 轨迹最新一条的 location（轨迹按最新在前排列）
const currentLogisticsLocation = computed(() => {
    if (logisticsTracking.value.length === 0) return '—';
    return logisticsTracking.value[0]?.location || '—';
});

// 查询物流轨迹（模拟数据，实际项目应接入真实物流查询接口）
async function queryLogisticsTracking() {
    if (!logisticsForm.logisticsNo) {
        ElMessage.warning('请先输入物流单号');
        return;
    }

    isQueryingLogistics.value = true;
    try {
        await new Promise(resolve => setTimeout(resolve, 800));

        logisticsTracking.value = [
            {
                time: '2024-01-15 14:30:00',
                status: '已签收',
                location: '北京市朝阳区',
                description: '快件已被签收，签收人：张三'
            },
            {
                time: '2024-01-15 08:20:00',
                status: '派送中',
                location: '北京市朝阳区',
                description: '快件正在派送中，派送员：李四 13800138000'
            },
            {
                time: '2024-01-14 22:15:00',
                status: '到达目的地',
                location: '北京朝阳分拣中心',
                description: '快件已到达目的地分拣中心'
            },
            {
                time: '2024-01-14 15:45:00',
                status: '运输中',
                location: '天津转运中心',
                description: '快件正在运输途中'
            },
            {
                time: '2024-01-13 18:30:00',
                status: '已发货',
                location: '上海浦东分拣中心',
                description: '快件已从发货地发出'
            }
        ];

        ElMessage.success('物流轨迹查询成功');
    } catch (error: any) {
        console.error('查询物流轨迹失败:', error);
        ElMessage.error('查询物流轨迹失败，请稍后重试');
    } finally {
        isQueryingLogistics.value = false;
    }
}

// 展开/收起物流流转详情；首次展开且有单号但未拉取轨迹时自动查询
function toggleLogisticsDetail() {
    logisticsExpanded.value = !logisticsExpanded.value;
    if (logisticsExpanded.value && logisticsTracking.value.length === 0 && logisticsNo.value) {
        queryLogisticsTracking();
    }
}

// 复制物流单号
function copyLogisticsNo(logisticsNoText: string) {
    navigator.clipboard.writeText(logisticsNoText).then(() => {
        ElMessage.success('复制成功');
    }).catch(() => {
        ElMessage.error('复制失败');
    });
}

// ===== 出库侧编辑物流信息 =====
function startEditLogistics() {
    originalLogistics.value = {
        logisticsNo: logisticsForm.logisticsNo,
        logisticsCompany: logisticsForm.logisticsCompany
    };
    logisticsEditing.value = true;
}

function cancelEditLogistics() {
    if (originalLogistics.value) {
        logisticsForm.logisticsNo = originalLogistics.value.logisticsNo;
        logisticsForm.logisticsCompany = originalLogistics.value.logisticsCompany;
    }
    logisticsEditing.value = false;
    originalLogistics.value = null;
}

// 清理物流单号输入，只保留数字和字母
function handleLogisticsNoChange(value: string) {
    const cleanValue = value.replace(/[^a-zA-Z0-9]/g, '');
    if (cleanValue !== value) {
        logisticsForm.logisticsNo = cleanValue;
    }
}

// 物流单号输入（回车/长度足够时尝试自动识别物流公司）
function handleLogisticsNoInput() {
    if (logisticsForm.logisticsNo && logisticsForm.logisticsNo.length >= 8) {
        autoDetectLogisticsCompany();
    }
}

// 自动识别物流公司（简单规则匹配）
function autoDetectLogisticsCompany() {
    const trackingNo = logisticsForm.logisticsNo;
    if (!trackingNo) return;

    if (trackingNo.startsWith('SF') || trackingNo.startsWith('sf')) {
        logisticsForm.logisticsCompany = '顺丰速运';
    } else if (trackingNo.startsWith('YT') || trackingNo.startsWith('yt')) {
        logisticsForm.logisticsCompany = '圆通速递';
    } else if (trackingNo.startsWith('ZTO') || trackingNo.startsWith('zto')) {
        logisticsForm.logisticsCompany = '中通快递';
    } else if (trackingNo.startsWith('STO') || trackingNo.startsWith('sto')) {
        logisticsForm.logisticsCompany = '申通快递';
    } else if (trackingNo.startsWith('YD') || trackingNo.startsWith('yd')) {
        logisticsForm.logisticsCompany = '韵达速递';
    } else if (trackingNo.startsWith('JT') || trackingNo.startsWith('jt')) {
        logisticsForm.logisticsCompany = '极兔速递';
    } else if (trackingNo.startsWith('JD') || trackingNo.startsWith('jd')) {
        logisticsForm.logisticsCompany = '京东物流';
    } else if (trackingNo.startsWith('EMS') || trackingNo.startsWith('ems')) {
        logisticsForm.logisticsCompany = '中国邮政EMS';
    } else if (!logisticsForm.logisticsCompany) {
        logisticsForm.logisticsCompany = '';
    }
}

// 提交物流信息
async function submitLogisticsInfo() {
    if (!logisticsForm.id) {
        ElMessage.error('缺少流转单ID');
        return;
    }
    if (!logisticsForm.logisticsNo) {
        ElMessage.warning('请填写物流单号');
        return;
    }
    if (logisticsForm.logisticsNo.length < 8) {
        ElMessage.warning('物流单号长度不能少于8位');
        return;
    }

    isSubmittingLogistics.value = true;
    try {
        await service.inventory.transfer.update({
            id: logisticsForm.id,
            logisticsNo: logisticsForm.logisticsNo,
            logisticsCompany: logisticsForm.logisticsCompany
        });
        ElMessage.success('物流信息更新成功');

        // 回写面板与父列表数据，即时刷新显示
        if (props.transferData) {
            props.transferData.logisticsNo = logisticsForm.logisticsNo;
            props.transferData.logisticsCompany = logisticsForm.logisticsCompany;
        }
        logisticsEditing.value = false;
        originalLogistics.value = null;
        logisticsExpanded.value = true;
        await queryLogisticsTracking();
        emit('logistics-updated');
    } catch (error: any) {
        console.error('更新物流信息失败:', error);
        ElMessage.error(`更新物流信息失败: ${error.message || '请稍后重试'}`);
    } finally {
        isSubmittingLogistics.value = false;
    }
}

// 计算属性 - 码值统计信息
const codeStatistics = computed(() => {
    const codes = allCodes.value;
    let boxCount = 0;
    let singleCount = 0;
    let totalProductCount = 0;

    codes.forEach(item => {
        if (item.type === 'box') {
            boxCount++;
            totalProductCount += item.productCodes?.length || 0;
        } else {
            singleCount++;
            totalProductCount++;
        }
    });

    return {
        boxCount,
        singleCount,
        totalCount: totalProductCount
    };
});

// 计算属性 - 扫码统计（计算实际扫描的产品数量）
const scannedCount = computed(() => {
    let count = 0;
    scannedCodes.value.forEach(code => {
        // 查找这个码对应的条目
        const item = allCodes.value.find(item => item.code === code);
        if (item) {
            if (item.type === 'box') {
                // 如果是箱码，计算箱内产品数量
                count += item.productCodes?.length || 0;
            } else {
                // 如果是单独产品码，计算为1
                count += 1;
            }
        } else {
            // 如果是箱内产品码，计算为1
            let foundInBox = false;
            for (const boxItem of allCodes.value) {
                if (
                    boxItem.type === 'box' &&
                    boxItem.productCodes &&
                    boxItem.productCodes.includes(code)
                ) {
                    foundInBox = true;
                    count += 1;
                    break;
                }
            }
            if (!foundInBox) {
                // 如果不在任何箱子里，可能是独立的产品码
                count += 1;
            }
        }
    });
    return count;
});

const totalCodesCount = computed(() => {
    let total = 0;
    allCodes.value.forEach(item => {
        if (item.type === 'box') {
            total += item.productCodes?.length || 0;
        } else {
            total++;
        }
    });
    return total;
});

// ===== 核验单位统计：整箱按 1 个单位、散件产品码按 1 个单位 =====
// 不能按箱内码数量累加 —— 整箱发货 1 箱 5 码时，实际只需扫 1 个箱码，
// 累加箱内码会显示成「应核验 5」，与实际核验动作不符。
const expectedBoxCount = computed(
    () => allCodes.value.filter(item => item.type === 'box').length
);

const expectedSingleCount = computed(
    () => allCodes.value.filter(item => item.type !== 'box').length
);

// 整箱已核验：扫了箱码，或箱内产品码被逐个扫全
const isBoxVerified = (item: any) => {
    if (scannedCodes.value.has(item.code)) return true;
    const inner: string[] = item.productCodes || [];
    return inner.length > 0 && inner.every(code => scannedCodes.value.has(code));
};

const scannedBoxCount = computed(
    () => allCodes.value.filter(item => item.type === 'box' && isBoxVerified(item)).length
);

const scannedSingleCount = computed(
    () =>
        allCodes.value.filter(
            item => item.type !== 'box' && scannedCodes.value.has(item.code)
        ).length
);

// 单位文案：「1 箱 + 2 码」；只展示本单期望存在的类别，便于应/已核验两栏对齐比较
const formatVerifyUnits = (boxCount: number, singleCount: number) => {
    const parts: string[] = [];
    if (expectedBoxCount.value > 0) parts.push(`${boxCount} 箱`);
    if (expectedSingleCount.value > 0) parts.push(`${singleCount} 码`);
    return parts.length > 0 ? parts.join(' + ') : '0';
};

const expectedUnitsText = computed(() =>
    formatVerifyUnits(expectedBoxCount.value, expectedSingleCount.value)
);

const scannedUnitsText = computed(() =>
    formatVerifyUnits(scannedBoxCount.value, scannedSingleCount.value)
);

// 计算是否所有码都已扫描
const isAllScanned = computed(() => {
    return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算核验是否完成（用于确认收货按钮的禁用状态）
const isCheckComplete = computed(() => {
    return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算是否完美核验（100%核验且无额外码）
const isCheckPerfect = computed(() => {
    return isCheckComplete.value && extraCodes.value.size === 0;
});

// 计算预期总码数
const totalExpectedCodes = computed(() => {
    return totalCodesCount.value;
});

// 计算进度百分比
const progressPercentage = computed(() => {
    if (totalCodesCount.value === 0) return 0;
    return Math.round((scannedCount.value / totalCodesCount.value) * 100);
});

// 进度条颜色
const progressColor = computed(() => {
    if (progressPercentage.value < 30) return '#f56c6c';
    if (progressPercentage.value < 70) return '#e6a23c';
    return '#67c23a';
});

// 响应式变量
const codeSearchQuery = ref('');
const activeCodeItems = ref<string[]>([]);
const allCodes = ref<any[]>([]);
const filteredCodes = ref<any[]>([]);
const productDetails = ref<any[]>([]);

// 核验模式相关状态
const isCheckMode = ref(false);
const scanCodeInput = ref('');
const scannedCodes = ref<Set<string>>(new Set());
const extraCodes = ref<Set<string>>(new Set()); // 额外扫描的码（不在原装运单中）
const lastScanResult = ref<{ type: 'success' | 'error' | 'extra'; message: string } | null>(null);
const checkCompleted = ref(false); // 是否已点击核验完毕
const showCheckResultDialog = ref(false); // 核验结果弹窗显示状态

// 监听transferData变化，解析数据
watch(() => props.transferData, (newData) => {
    if (newData) {
        try {
            // 解析产品明细数据
            if (newData.productStats) {
                productDetails.value = Object.values(newData.productStats || {});
            } else {
                productDetails.value = [];
            }

            // 获取码值数据
            if (newData.scannedMetadata) {
                const metadata = newData.scannedMetadata;
                allCodes.value = metadata.map((item: any) => ({
                    code: item.code,
                    type: item.type,
                    productName: item.productName,
                    catNumber: item.catNumber,
                    status: item.status,
                    source: item.source,
                    productCodes: item.productCodes || [],
                    productId: item.productId
                }));
                filteredCodes.value = allCodes.value;
            } else {
                allCodes.value = [];
                filteredCodes.value = [];
            }
        } catch (error) {
            console.error('解析明细数据失败:', error);
            ElMessage.error('解析明细数据失败');
            productDetails.value = [];
            allCodes.value = [];
            filteredCodes.value = [];
        }
    }
}, { immediate: true });

// 处理码值搜索
function handleCodeSearch() {
    if (!codeSearchQuery.value) {
        filteredCodes.value = allCodes.value;
        activeCodeItems.value = []; // 清空展开状态
        return;
    }

    const query = codeSearchQuery.value.toLowerCase();
    const matchedBoxCodes: string[] = []; // 存储需要展开的箱码

    filteredCodes.value = allCodes.value.filter(item => {
        // 检查箱码本身是否匹配
        const codeMatches = item.code.toLowerCase().includes(query);

        // 检查箱内产品码是否匹配
        const productCodeMatches =
            item.productCodes &&
            item.productCodes.some((code: string) => code.toLowerCase().includes(query));

        // 如果箱内产品码匹配，记录这个箱码需要展开
        if (productCodeMatches && item.type === 'box') {
            matchedBoxCodes.push(item.code);
        }

        return codeMatches || productCodeMatches;
    });

    // 自动展开包含匹配产品码的箱码
    activeCodeItems.value = matchedBoxCodes;
}

// 核验模式相关方法
function enterCheckMode() {
    isCheckMode.value = true;
    codeSearchQuery.value = '';
    filteredCodes.value = allCodes.value;
    ElMessage.success('已进入核验模式，请使用扫码枪扫描条码');
}

function exitCheckMode() {
    isCheckMode.value = false;
    lastScanResult.value = null;
    checkCompleted.value = false;
    // 清空已扫描的记录
    scannedCodes.value.clear();
    extraCodes.value.clear();
    ElMessage.info('已退出核验模式');
}

// 扫码处理
function handleScanCode() {
    if (!scanCodeInput.value.trim()) {
        ElMessage.warning('请输入条码');
        return;
    }

    handleScanResult(scanCodeInput.value.trim());
    scanCodeInput.value = '';
}

function handleScanResult(code: string) {
    // 检查是否已经扫过（包括正常码和额外码）
    if (isCodeScanned(code) || extraCodes.value.has(code)) {
        lastScanResult.value = {
            type: 'error',
            message: `条码 ${code} 已经核验过了`
        };
        playErrorSound();
        return;
    }

    // 检查条码是否在列表中
    let found = false;
    let scanMessage = '';

    // 检查是否是箱码
    for (const item of allCodes.value) {
        if (item.code === code && item.type === 'box') {
            found = true;
            const productCount = item.productCodes?.length || 0;
            scanMessage = `箱码 ${code} 核验成功，包含 ${productCount} 个产品`;
            break;
        }
    }

    // 如果不是箱码，检查是否是产品码
    if (!found) {
        for (const item of allCodes.value) {
            // 检查独立产品码
            if (item.code === code && item.type !== 'box') {
                found = true;
                scanMessage = `产品码 ${code} 核验成功`;
                break;
            }

            // 检查箱内产品码
            if (item.type === 'box' && item.productCodes && item.productCodes.includes(code)) {
                // 检查箱码是否已被扫描
                if (scannedCodes.value.has(item.code)) {
                    lastScanResult.value = {
                        type: 'error',
                        message: `产品码 ${code} 所在箱码已核验，无需重复扫描`
                    };
                    playErrorSound();
                    return;
                }
                found = true;
                scanMessage = `产品码 ${code} 核验成功`;
                break;
            }
        }
    }

    if (found) {
        scannedCodes.value.add(code);
        lastScanResult.value = {
            type: 'success',
            message: scanMessage
        };
        playSuccessSound();
    } else {
        // 不在原装运单中的额外码
        extraCodes.value.add(code);
        lastScanResult.value = {
            type: 'extra',
            message: `额外码 ${code} 已记录（不在原装运单中）`
        };
        playErrorSound(); // 使用错误音效提醒这是额外码
    }

    // 自动清除结果提示
    setTimeout(() => {
        lastScanResult.value = null;
    }, 3000);
}

function isCodeScanned(code: string): boolean {
    // 只检查直接扫描，不检查箱码间接扫描
    return scannedCodes.value.has(code);
}

// 判断某个码是否已经被核验（包括直接扫描和通过箱码间接核验）
function isCodeVerified(code: string): boolean {
    // 检查是否直接扫描过
    if (scannedCodes.value.has(code)) {
        return true;
    }

    // 检查是否通过箱码间接核验
    for (const item of allCodes.value) {
        if (item.type === 'box' && item.productCodes?.includes(code)) {
            // 如果这个产品码在某个箱码中，且该箱码已被扫描，则认为已核验
            if (scannedCodes.value.has(item.code)) {
                return true;
            }
        }
    }

    return false;
}

// 删除额外码
function removeExtraCode(code: string) {
    extraCodes.value.delete(code);
    ElMessage.success(`已删除额外码 ${code}`);
}

// 获取少扫的码
function getUnderScannedCodes(): string[] {
    const underScanned: string[] = [];

    allCodes.value.forEach(item => {
        if (item.type === 'box') {
            // 检查箱码是否被扫描
            if (!scannedCodes.value.has(item.code)) {
                // 箱码未扫描，检查箱内产品码是否都被扫描
                const productCodes = item.productCodes || [];
                const unscannedProducts = productCodes.filter(code => !scannedCodes.value.has(code));
                underScanned.push(...unscannedProducts);
            }
        } else {
            // 单独产品码，检查是否被扫描
            if (!scannedCodes.value.has(item.code)) {
                underScanned.push(item.code);
            }
        }
    });

    return underScanned;
}

// 核验完毕
function completeCheck() {
    checkCompleted.value = true;
    showCheckResultDialog.value = true; // 显示核验结果弹窗
    ElMessage.success('核验完毕');
}

// 确认收货并标记异常
// 确认收货并标记异常（合并为一个接口）
async function confirmReceiptWithException() {
    try {
        const { value: description } = await ElMessageBox.prompt('请描述异常情况', '异常描述', {
            confirmButtonText: '确认收货',
            cancelButtonText: '取消',
            inputPlaceholder: '请详细描述异常情况...',
            inputValidator: (value) => {
                if (!value || value.trim() === '') {
                    return '请输入异常描述';
                }
                return true;
            }
        });

        if (description && description.trim()) {
            ElMessage.info('正在确认收货并上报异常...');

            // 收集异常数据
            const underScannedCodes = getUnderScannedCodes();
            const extraCodesArray = Array.from(extraCodes.value);

            // 使用新接口，一次性完成确认收货和异常上报
            await service.inventory.transfer.confirmInboundWithException({
                id: props.transferData?.id,
                remark: '',
                exceptionDescription: description.trim(),
                receiptMode: 'scan',
                underScannedCodes,
                extraCodes: extraCodesArray
            });

            ElMessage.success('收货确认成功，异常已上报');

            // 关闭面板并刷新列表
            visible.value = false;
            if (isCheckMode.value) {
                exitCheckMode();
            }
            emit('confirmed');
        }
    } catch (error) {
        if (error !== 'cancel') {
            console.error('确认收货并标记异常失败:', error);
            ElMessage.error('操作失败，请重试');
        }
    }
}

// 从弹窗确认收货并标记异常
async function confirmReceiptWithExceptionFromDialog() {
    showCheckResultDialog.value = false;
    await confirmReceiptWithException();
}

// 从弹窗确认收货（无异常）
async function confirmReceiptFromDialog() {
    showCheckResultDialog.value = false;
    await confirmReceipt();
}

// 获取差异样式类
function getDifferenceClass(expected: number, actual: number) {
    if (actual > expected) return 'text-warning';
    if (actual < expected) return 'text-danger';
    return 'text-success';
}

// 获取差异文本
function getDifferenceText(expected: number, actual: number) {
    const diff = actual - expected;
    if (diff > 0) return `+${diff}`;
    if (diff < 0) return `${diff}`;
    return '一致';
}

// 返回继续核验
function returnToContinueCheck() {
    showCheckResultDialog.value = false;
    // 可以选择性地重置核验状态，让用户继续核验
    // checkCompleted.value = false;
}

// 确认收货
async function confirmReceipt() {
    try {
        // 根据当前模式显示不同的确认信息
        const confirmMessage = isCheckMode.value
            ? '所有条码已核验完成，是否确认收货？'
            : '是否确认收货？（未进行核验）';

        const result = await ElMessageBox.confirm(confirmMessage, '确认收货', {
            confirmButtonText: '确认收货',
            cancelButtonText: '取消',
            type: 'success'
        });

        if (result) {
            ElMessage.info('正在确认收货...');
            // 核验模式且核验完成 → 扫码核验；否则为整单人工确认
            const isScanReceipt = isCheckMode.value && isCheckComplete.value;
            // 调用确认收货的API
            await service.inventory.transfer.confirmTransfer({
                id: props.transferData?.id,
                receiptMode: isScanReceipt ? 'scan' : 'manual-confirm',
                underScannedCodes: isScanReceipt ? [] : undefined,
                extraCodes: isScanReceipt ? [] : undefined
            });

            ElMessage.success('收货确认成功');

            // 关闭面板并刷新列表
            visible.value = false;
            if (isCheckMode.value) {
                exitCheckMode();
            }
            // 可以发出事件通知父组件刷新
            emit('confirmed');
        }
    } catch (error: any) {
        if (error !== 'cancel') {
            console.error('确认收货失败:', error);
            ElMessage.error(`确认收货失败: ${error.message || '请稍后重试'}`);
        }
    }
}

// 导出明细Excel
function exportTransferDetailExcel() {
    // 整理导出数据
    const rows: any[] = [];

    // 获取流转单基本信息
    const transferInfo = {
        流转单号: props.transferData?.transferOrderNumber || '',
        原经销商: props.transferData?.fromDealerName || '',
        目标经销商: props.transferData?.toDealerName || ''
    };

    // 导出箱码和单独的产品码
    filteredCodes.value.forEach(item => {
        if (item.type === 'box') {
            // 箱码
            let productCount = 0;
            if (item.status === 1) {
                // 整包
                // 使用箱码的原始数量
                productCount = item.productCodes?.length || 0;
            } else {
                // 拆包
                // 使用实际的产品码数量
                productCount = item.productCodes?.length || 0;
            }

            rows.push({
                ...transferInfo,
                类型: '箱码',
                码值: item.code,
                产品名称: item.productName || '未知产品',
                来源: item.source === 'miduo' ? '米多' : '系统',
                箱状态: item.status === 1 ? '整包' : '拆包',
                产品数量: productCount || '未知'
            });
        } else {
            // 单独的产品码
            rows.push({
                ...transferInfo,
                类型: '产品码',
                码值: item.code,
                产品名称: item.productName || '未知产品',
                来源: item.source === 'miduo' ? '米多' : '系统',
                箱状态: '-',
                产品数量: 1
            });
        }
    });

    if (rows.length === 0) {
        ElMessage.warning('没有可导出的扫码明细');
        return;
    }

    // 生成 worksheet
    const ws = XLSX.utils.json_to_sheet(rows);
    // 生成 workbook
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '扫码明细');

    // 文件名
    const fileName = `流转单扫码明细_${props.transferData?.transferOrderNumber || ''}_${new Date().toLocaleDateString()}.xlsx`;
    XLSX.writeFile(wb, fileName);
    ElMessage.success('扫码明细已导出');
}

// 初始化音效
onMounted(() => {
    initAudioEffects();
});
</script>

<style scoped>
/* ===== 货物明细面板样式 ===== */
.detail-drawer-content {
    padding: 20px;
    background: #f8fafc;
    min-height: 100%;
}

/* 顶部操作区域样式 */
.top-action-section {
    margin-bottom: 20px;
}

.action-buttons-container {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 16px 20px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.action-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
}

.action-title {
    font-size: 16px;
    font-weight: 600;
    color: #374151;
}

.action-buttons {
    display: flex;
    gap: 12px;
}

.action-buttons .el-button {
    flex: 1;
}

/* 核验模式面板样式 */
.check-mode-panel {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    overflow: hidden;
}

.check-mode-header {
    background: #f8fafc;
    border-bottom: 1px solid #e5e7eb;
    padding: 16px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.mode-info {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 600;
    color: #374151;
}

.mode-actions {
    display: flex;
    gap: 8px;
}

.check-mode-content {
    padding: 20px;
}

.progress-section {
    background: #f8fafc;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 16px;
}

.progress-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
    font-size: 14px;
}

.progress-stats {
    font-weight: 600;
    color: #059669;
}

.progress-details {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
}

.scan-section {
    /* 保持简洁 */
}

.scan-input-row {
    display: flex;
    gap: 12px;
    align-items: center;
    margin-bottom: 16px;
}

.scan-input {
    flex: 1;
}

.scan-input :deep(.el-input__wrapper) {
    border-radius: 8px;
    border: 2px solid #e5e7eb;
    transition: all 0.3s ease;
}

.scan-input :deep(.el-input__wrapper:hover) {
    border-color: #3b82f6;
}

.scan-input :deep(.el-input__wrapper.is-focus) {
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.scan-button {
    flex-shrink: 0;
    min-width: 120px;
    height: 48px;
    font-size: 14px;
    font-weight: 600;
    border-radius: 8px;
    background: #409eff;
    border-color: #409eff;
    color: #fff;
    transition: all 0.3s ease;
}

.scan-button:hover,
.scan-button:focus {
    background: #66b1ff;
    border-color: #66b1ff;
    color: #fff;
}

.scan-result {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 6px;
    font-size: 14px;
}

.scan-result.success {
    background: #f0f9ff;
    border: 1px solid #0ea5e9;
    color: #0c4a6e;
}

.scan-result.extra {
    background: #fef2f2;
    border: 1px solid #f87171;
    color: #991b1b;
}

.scan-result.error {
    background: #fef2f2;
    border: 1px solid #f87171;
    color: #991b1b;
}

/* 信息卡片通用样式 */
.detail-drawer-content .info-card {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    margin-bottom: 20px;
    transition: all 0.3s ease;
}

.detail-drawer-content .info-card:hover {
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

/* 卡片头部样式 */
.detail-drawer-content .card-header {
    background: #f8fafc;
    color: #1f2937;
    padding: 14px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-weight: 600;
    border-bottom: 1px solid #e5e7eb;
    border-left: 4px solid #4f46e5;
}

.detail-drawer-content .header-icon {
    margin-right: 10px;
    font-size: 18px;
    color: #4f46e5;
}

.detail-drawer-content .header-title {
    font-size: 15px;
    font-weight: 600;
    flex: 1;
}

.detail-drawer-content .count-tag {
    margin-left: 12px;
    background: #ffffff;
    border: 1px solid #e5e7eb;
    color: #6b7280;
    font-weight: 500;
}

/* ===== 物流信息模块样式 ===== */
.header-edit-btn {
    color: #4f46e5;
    padding: 0;
}

.logistics-empty {
    display: flex;
    justify-content: center;
}

.logistics-summary {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #f8fafc;
    padding: 12px 16px;
}

.logistics-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
    font-size: 14px;
}

.logistics-row + .logistics-row {
    border-top: 1px solid #eef2f7;
}

.logistics-label {
    flex-shrink: 0;
    width: 72px;
    color: #6b7280;
    font-weight: 500;
}

.logistics-number {
    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    font-size: 14px;
    font-weight: 600;
    color: #1f2937;
}

.logistics-value {
    color: #1f2937;
}

.logistics-location {
    color: #4f46e5;
    font-weight: 500;
}

.copy-btn {
    margin-left: auto;
    padding: 0;
}

.logistics-detail-toggle {
    margin-top: 12px;
    text-align: center;
}

.logistics-timeline-block {
    margin-top: 12px;
    border-top: 1px solid #eef2f7;
    padding-top: 12px;
}

.timeline-loading {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #6b7280;
    font-size: 13px;
    padding: 16px 0;
}

.logistics-timeline {
    padding-left: 4px;
    margin-top: 8px;
}

.logistics-timeline :deep(.el-timeline-item__timestamp) {
    color: #9ca3af;
    font-size: 12px;
    line-height: 1;
}

.timeline-item {
    padding-bottom: 8px;
}

.timeline-status {
    font-weight: 600;
    color: #374151;
}

.timeline-status.current {
    color: #409eff;
}

.timeline-location {
    display: flex;
    align-items: center;
    gap: 4px;
    color: #4f46e5;
    font-size: 13px;
    margin-top: 2px;
}

.timeline-desc {
    color: #6b7280;
    font-size: 13px;
    margin-top: 2px;
}

.logistics-form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 4px;
}

/* 卡片内容样式 */
.detail-drawer-content .card-content {
    padding: 20px;
}

/* 描述列表样式 */
.detail-drawer-content :deep(.el-descriptions__label) {
    font-weight: 600;
    color: #374151;
    font-size: 14px;
}

.detail-drawer-content .desc-value {
    color: #1f2937;
    font-size: 14px;
    font-weight: 500;
}

/* 表格容器样式 */
.table-container {
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #e5e7eb;
}

/* 表格内容样式 */
.detail-drawer-content .product-id {
    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    font-size: 13px;
    color: #6366f1;
    font-weight: 600;
    background: #f0f9ff;
    padding: 2px 6px;
    border-radius: 4px;
}

.detail-drawer-content .product-name {
    color: #374151;
    font-size: 14px;
    font-weight: 500;
}

.detail-drawer-content .count-tag {
    font-weight: 600;
    border: none;
    font-size: 12px;
}

/* 搜索容器样式 */
.search-container {
    margin-bottom: 16px;
}

.search-container :deep(.el-input) {
    border-radius: 8px;
}

.search-container :deep(.el-input__wrapper) {
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    border: 1px solid #e5e7eb;
    transition: all 0.2s ease;
}

.search-container :deep(.el-input__wrapper:hover) {
    border-color: #d1d5db;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

/* 码值列表容器样式 */
.code-list-container {
    height: calc(100vh - 320px);
    overflow-y: auto;
    min-height: 0;
    border-radius: 8px;
    border: 1px solid #e5e7eb;
    background: #fafbfc;
}

/* 折叠面板样式 */
.code-collapse {
    border: none;
    background: transparent;
}

.code-collapse :deep(.el-collapse-item) {
    margin: 8px;
    border-radius: 8px;
    overflow: hidden;
    background: white;
    border: 1px solid #e5e7eb;
}

.code-collapse :deep(.el-collapse-item__header) {
    background: #f8fafc;
    border: none;
    padding: 12px 16px;
    font-size: 14px;
    font-weight: 500;
    transition: all 0.2s ease;
}

.code-collapse :deep(.el-collapse-item__header:hover) {
    background: #f1f5f9;
}

.code-collapse :deep(.el-collapse-item__content) {
    padding: 16px;
    border: none;
    background: white;
}

/* 折叠标题样式 */
.collapse-title {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
}

.status-tag {
    flex-shrink: 0;
    font-weight: 600;
}

.code-text {
    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    font-size: 13px;
    color: #1f2937;
    font-weight: 600;
    background: #f0f9ff;
    padding: 2px 6px;
    border-radius: 4px;
    flex-shrink: 0;
}

.product-name-text {
    color: #6b7280;
    font-size: 13px;
    flex: 1;
    margin-left: 4px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* 折叠内容样式 */
.collapse-content {
    padding: 0;
}

.product-info {
    margin-bottom: 16px;
}

.product-codes {
    background: #f8fafc;
    padding: 12px;
    border-radius: 6px;
    border: 1px solid #e5e7eb;
}

.codes-title {
    margin: 0 0 12px 0;
    font-size: 14px;
    font-weight: 600;
    color: #374151;
}

.codes-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 8px;
}

.code-item {
    background: white;
    padding: 8px 12px;
    border-radius: 6px;
    border: 1px solid #e5e7eb;
    transition: all 0.2s ease;
}

.code-item:hover {
    border-color: #d1d5db;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.normal-code {
    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    font-size: 12px;
    color: #374151;
    font-weight: 500;
}

.highlighted-code {
    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    font-size: 12px;
    color: #dc2626;
    font-weight: 600;
    background: #fef3c7;
    padding: 2px 4px;
    border-radius: 3px;
}

/* 单独产品码样式 */
.single-codes {
    margin-top: 12px;
}

.single-code-item {
    background: white;
    margin: 8px;
    border-radius: 8px;
    border: 1px solid #e5e7eb;
    transition: all 0.2s ease;
    overflow: hidden;
}

.single-code-item:hover {
    border-color: #d1d5db;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.single-code-header {
    background: #f8fafc;
    padding: 12px 16px;
    border: none;
    font-size: 14px;
    font-weight: 500;
    transition: all 0.2s ease;
}

.single-code-header:hover {
    background: #f1f5f9;
}

/* 自定义滚动条 */
.code-list-container::-webkit-scrollbar {
    width: 6px;
}

.code-list-container::-webkit-scrollbar-track {
    background: #f1f5f9;
    border-radius: 3px;
}

.code-list-container::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 3px;
    transition: background 0.2s ease;
}

.code-list-container::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
}

/* 核验模式样式 */

.mode-info {
    display: flex;
    align-items: center;
    gap: 12px;
}

.mode-icon {
    font-size: 18px;
    opacity: 0.9;
}

.mode-title {
    font-size: 16px;
    font-weight: 600;
}

.mode-tag {
    background: rgba(255, 255, 255, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.3);
    color: white;
    font-weight: 500;
}

.mode-actions .el-button {
    /* border-color: rgba(255, 255, 255, 0.3);
    background: rgba(255, 255, 255, 0.1);
    color: white; */
}



/* 退出核验按钮特殊样式 */
.mode-actions .el-button--danger {
    background: #dc2626;
    border-color: #dc2626;
    color: white;
}

.mode-actions .el-button--danger:hover {
    background: #b91c1c;
    border-color: #b91c1c;
}

/* 核验扫码区域 */
.check-scan-container {
    background: #f8fafc;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 20px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

/* 收货操作按钮区域 */
.receipt-actions {
    display: flex;
    gap: 12px;
    margin-top: 16px;
}

/* 核验操作按钮区域 */
.check-actions {
    margin-top: 16px;
}

.check-complete-section {
    display: flex;
    justify-content: center;

}

.check-complete-btn {
    height: 48px;
    font-size: 16px;
    font-weight: 600;
    border-radius: 8px;
    background: #409eff;
    border-color: #409eff;
    color: #fff;
    transition: all 0.3s ease;
    padding: 0 32px;
}

.check-complete-btn:hover,
.check-complete-btn:focus {
    background: #66b1ff;
    border-color: #66b1ff;
    color: #fff;
}

.perfect-check-actions,
.exception-check-actions {
    display: flex;
    justify-content: center;
}

.receipt-exception-btn {
    height: 48px;
    font-size: 16px;
    font-weight: 600;
    border-radius: 8px;
    background: #f59e0b;
    border-color: #f59e0b;
    color: #fff;
    transition: all 0.3s ease;
    padding: 0 24px;
}

.receipt-exception-btn:hover,
.receipt-exception-btn:focus {
    background: #fbbf24;
    border-color: #fbbf24;
    color: #fff;
}

.receipt-confirm-btn {
    flex: 2;
    height: 48px;
    font-size: 16px;
    font-weight: 600;
    border-radius: 8px;
    background: #10b981;
    border-color: #10b981;
    color: #fff;
    transition: all 0.3s ease;
}

.receipt-confirm-btn:hover:not(:disabled),
.receipt-confirm-btn:focus:not(:disabled) {
    background: #34d399;
    border-color: #34d399;
    color: #fff;
}

.receipt-confirm-btn:disabled {
    background: #d1d5db;
    border-color: #d1d5db;
    color: #9ca3af;
    cursor: not-allowed;
}

.report-exception-btn {
    flex: 1;
    height: 48px;
    font-size: 14px;
    font-weight: 600;
    border-radius: 8px;
    background: #f59e0b;
    border-color: #f59e0b;
    color: #fff;
    transition: all 0.3s ease;
}

.report-exception-btn:hover,
.report-exception-btn:focus {
    background: #fbbf24;
    border-color: #fbbf24;
    color: #fff;
}



/* 响应式设计 */
@media (max-width: 1400px) {
    .detail-drawer-content {
        padding: 16px;
    }

    .detail-drawer-content .card-content {
        padding: 16px;
    }

    .codes-grid {
        grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    }
}
</style>

<!-- 全局样式：核验结果弹窗 -->
<style>
/* 核验结果弹窗样式 */
.check-result-dialog .el-dialog__header {
    background: #f8fafc;
    color: #1f2937;
    border-bottom: 1px solid #e5e7eb;
    border-left: 4px solid #4f46e5;
    padding: 20px 24px;
    border-radius: 8px 8px 0 0;
}

.check-result-dialog .el-dialog__title {
    font-size: 18px;
    font-weight: 600;
    color: #1f2937;
}

.check-result-dialog .el-dialog__body {
    padding: 24px;
}

.verification-summary {
    background: #f8fafc;
    border-radius: 12px;
    padding: 20px;
    margin-bottom: 20px;
    border: 1px solid #e2e8f0;
}

.summary-title {
    font-size: 16px;
    font-weight: 600;
    color: #1e293b;
    margin-bottom: 16px;
    display: flex;
    align-items: center;
    gap: 8px;
}

.summary-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
}

.summary-item {
    background: white;
    padding: 16px;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    text-align: center;
}

.summary-label {
    font-size: 12px;
    color: #64748b;
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
}

.summary-value {
    font-size: 24px;
    font-weight: 700;
    color: #1e293b;
}

.comparison-section {
    background: white;
    border-radius: 12px;
    padding: 20px;
    margin-bottom: 20px;
    border: 1px solid #e2e8f0;
}

.comparison-title {
    font-size: 16px;
    font-weight: 600;
    color: #1e293b;
    margin-bottom: 16px;
    display: flex;
    align-items: center;
    gap: 8px;
}

.comparison-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 16px;
}

.comparison-item {
    text-align: center;
    padding: 12px;
    background: #f8fafc;
    border-radius: 8px;
}

.comparison-label {
    font-size: 12px;
    color: #64748b;
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
}

.comparison-value {
    font-size: 18px;
    font-weight: 600;
}

.text-success {
    color: #059669;
}

.text-warning {
    color: #d97706;
}

.text-danger {
    color: #dc2626;
}

.extra-codes-detail {
    background: #fff7ed;
    border: 1px solid #fb923c;
    border-radius: 12px;
    padding: 20px;
    margin-bottom: 20px;
    box-shadow: 0 2px 8px rgba(251, 146, 60, 0.12);
    position: relative;
    overflow: hidden;
}

.extra-codes-detail::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
}

.extra-codes-title {
    font-size: 15px;
    font-weight: 700;
    color: #c2410c;
    margin-bottom: 16px;
    display: flex;
    align-items: center;
    gap: 10px;
    text-shadow: 0 1px 2px rgba(194, 65, 12, 0.1);
}

.extra-codes-title .el-icon {
    font-size: 18px;
    color: #ea580c;
    filter: drop-shadow(0 1px 2px rgba(234, 88, 12, 0.3));
}

.extra-codes-list {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
}

.extra-code-tag {
    /* background: linear-gradient(135deg, #f97316 0%, #ea580c 100%); */
    color: white;
    padding: 8px 14px;
    border-radius: 20px;
    font-size: 13px;
    font-family: 'SF Mono', 'Monaco', 'Inconsolata', 'Roboto Mono', monospace;
    font-weight: 600;
    box-shadow: 0 3px 8px rgba(249, 115, 22, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.2);
    position: relative;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    cursor: default;
    user-select: text;
}

.extra-code-tag::before {
    content: '';
    position: absolute;
    top: 1px;
    left: 1px;
    right: 1px;
    height: 50%;
    /* background: linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.1) 100%); */
    border-radius: 19px 19px 10px 10px;
    pointer-events: none;
}

.extra-code-tag:hover {
    transform: translateY(-2px) scale(1.02);
    background: #ea580c;
}

.extra-code-tag:active {
    transform: translateY(-1px) scale(1.01);
    box-shadow: 0 4px 12px rgba(249, 115, 22, 0.35);
}

.dialog-actions {
    display: flex;
    gap: 12px;
    justify-content: flex-end;
    margin-top: 24px;
    padding-top: 20px;
    border-top: 1px solid #e2e8f0;
}

.dialog-btn {
    min-width: 120px;
    height: 40px;
    border-radius: 8px;
    font-weight: 600;
    transition: all 0.3s ease;
}

.dialog-btn-primary {
    background: #10b981;
    border-color: #10b981;
    color: #fff;
}

.dialog-btn-primary:hover,
.dialog-btn-primary:focus {
    background: #34d399;
    border-color: #34d399;
    color: #fff;
}

.dialog-btn-warning {
    background: #f59e0b;
    border-color: #f59e0b;
    color: #fff;
}

.dialog-btn-warning:hover,
.dialog-btn-warning:focus {
    background: #fbbf24;
    border-color: #fbbf24;
    color: #fff;
}

.dialog-btn-secondary {
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    color: #475569;
}

.dialog-btn-secondary:hover {
    background: #e2e8f0;
    border-color: #94a3b8;
    transform: translateY(-1px);
}

/* 核验状态样式 */
.verified {
    position: relative;
    background: #dcfce7;
    border: 2px solid #86efac;
    border-radius: 8px;
    transition: border-color 0.3s ease;
}

.verified::before {
    display: none;
}

.verified .code-item {
    background: #f0fdf4;
    border: 1px solid #86efac;
    color: #15803d;
}

.verified .single-code-item {
    background: #f0fdf4;
    border: 1px solid #86efac;
}

.verified .collapse-title {
    color: #15803d;
    font-weight: 600;
}

.verified-icon {
    color: #22c55e;
    font-size: 16px;
    margin-left: 8px;
}

.code-item.verified {
    background: #f0fdf4;
    border: 1px solid #86efac;
    color: #15803d;
    font-weight: 600;
}

.box-collapse-item.verified :deep(.el-collapse-item__header) {
    background: #f0fdf4;
    border: 1px solid #86efac;
    color: #15803d;
    font-weight: 600;
    border-radius: 8px;
    margin-bottom: 4px;
}

.single-code-item.verified {
    background: #f0fdf4;
    border: 1px solid #86efac;
    color: #15803d;
    font-weight: 600;
}

/* 额外码显示区域样式 */
.extra-codes-section {
    border: 1px solid #fca5a5;
    border-radius: 12px;
    padding: 16px;
    margin-bottom: 16px;
    background: #fff7f7;
    position: relative;
    overflow: hidden;
}

.extra-codes-section::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: #ef4444;
}

.extra-codes-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
    font-size: 14px;
    font-weight: 600;
    color: #991b1b;
}

.extra-codes-header .el-icon {
    font-size: 16px;
    color: #dc2626;
}

.extra-codes-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}



.extra-code-item:hover {
    background: #fef2f2;
    border-color: #f87171;
}

.extra-code-item .code-text {
    font-family: 'SF Mono', 'Monaco', 'Inconsolata', 'Roboto Mono', monospace;
    font-size: 13px;
    font-weight: 600;
    color: #991b1b;
    background: rgba(239, 68, 68, 0.1);
    padding: 4px 8px;
    border-radius: 4px;
    border: 1px solid rgba(239, 68, 68, 0.2);
}

.extra-code-item .remove-btn {
    padding: 2px;
    min-height: auto;
    border-radius: 50%;
    width: 18px;
    height: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
}

.extra-code-item .remove-btn .el-icon {
    font-size: 10px;
}
</style>
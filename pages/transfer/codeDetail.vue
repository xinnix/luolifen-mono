<template>
    <view class="code-detail-page">
        <!-- 顶部导航栏 -->
        <!-- <view class="header">
            <view class="header-left" @click="goBack">
                <uni-icons type="left" size="18" color="#333"></uni-icons>
            </view>
            <view class="header-title">一物一码详情</view>
            <view class="header-right">
                <uni-icons v-if="!isCheckMode" type="search" size="18" color="#333" @click="toggleSearch"></uni-icons>
            </view>
        </view> -->

        <!-- 搜索框 -->
        <view v-if="showSearch" class="search-container">
            <view class="search-box">
                <uni-icons type="search" size="16" color="#9CA3AF"></uni-icons>
                <input v-model="searchQuery" placeholder="输入箱码或产品码搜索" class="search-input" @input="handleSearch" />
                <view v-if="searchQuery" class="clear-btn" @click="clearSearch">
                    <uni-icons type="clear" size="16" color="#9CA3AF"></uni-icons>
                </view>
            </view>
        </view>

        <!-- 核对模式：摄像头扫码区域（固定） -->
        <view v-if="isCheckMode && !isTransferCompleted" class="camera-scan-container fixed-scan-area">
            <!-- 摄像头组件 -->
            <view class="camera-wrapper">
                <camera device-position="back" mode="scanCode" flash="off" @scancode="handleCameraScan"
                    @error="handleCameraError" class="camera-view">
                    <!-- 扫描框覆盖层 -->
                    <cover-view class="scan-overlay">
                        <cover-view class="scan-frame">
                            <cover-view class="scan-corner scan-corner-tl"></cover-view>
                            <cover-view class="scan-corner scan-corner-tr"></cover-view>
                            <cover-view class="scan-corner scan-corner-bl"></cover-view>
                            <cover-view class="scan-corner scan-corner-br"></cover-view>
                        </cover-view>
                        <cover-view class="scan-tips">请将条码对准扫描框</cover-view>
                    </cover-view>
                </camera>
            </view>

            <!-- 融合的核对面板：输入框 + 统计信息 -->
            <view class="integrated-check-panel">
                <!-- 手动输入区域 -->
                <view class="input-section">
                    <view class="input-wrapper">
                        <input v-model="testCodeInput" placeholder="手动输入条码进行核对" class="manual-input"
                            @confirm="handleTestCode" confirm-type="done" />
                        <view class="input-btn" @click="handleTestCode">
                            <text>核对</text>
                        </view>
                    </view>
                </view>

                <!-- 核对进度统计 -->
                <view class="check-stats-section">
                    <view class="progress-header">
                        <view class="progress-title">
                            <uni-icons type="bars" size="16" color="#2563EB"></uni-icons>
                            <text>核对进度</text>
                        </view>
                        <view class="progress-summary">
                            {{ scannedCount }}/{{ totalCodesCount }} ({{ progressPercentage }}%)
                        </view>
                    </view>
                    <view class="stats-grid">
                        <view class="stat-item">
                            <text class="stat-label">散件数</text>
                            <text class="stat-value single-count">
                                {{ scannedSingleCount }}/{{ statistics.singleCount }}
                            </text>
                        </view>
                        <view class="stat-item">
                            <text class="stat-label">整箱数</text>
                            <text class="stat-value box-count">
                                {{ scannedBoxCount }}/{{ statistics.boxCount }}
                            </text>
                        </view>
                        <view class="stat-item">
                            <text class="stat-label">商品总数</text>
                            <text class="stat-value total-count">
                                {{ scannedCount }}/{{ totalCodesCount }}
                            </text>
                        </view>
                    </view>
                </view>

                <!-- 核对状态提示 -->
                <view v-if="lastScanResult" class="scan-result" :class="lastScanResult.type">
                    <uni-icons :type="lastScanResult.type === 'success' ? 'checkmarkempty' : 'closeempty'" size="16"
                        :color="lastScanResult.type === 'success' ? '#059669' : '#DC2626'"></uni-icons>
                    <text class="result-text">{{ lastScanResult.message }}</text>
                </view>
            </view>
        </view>

        <!-- 统计信息（非核对模式） -->
        <view v-if="!isCheckMode" class="stats-card">
            <view class="stats-header">
                <view class="stats-title">
                    <uni-icons type="bars" size="16" color="#2563EB"></uni-icons>
                    <text>码值统计</text>
                </view>
                <view v-if="searchQuery && !isCheckMode" class="search-result-text">
                    搜索结果: {{ filteredCodes.length }} 个
                </view>
            </view>
            <view class="stats-content">
                <view class="stat-item">
                    <text class="stat-label">散件数</text>
                    <text class="stat-value single-count">{{ statistics.singleCount }}</text>
                </view>
                <view class="stat-item">
                    <text class="stat-label">整箱数</text>
                    <text class="stat-value box-count">{{ statistics.boxCount }}</text>
                </view>
                <view class="stat-item">
                    <text class="stat-label">商品总数</text>
                    <text class="stat-value total-count">{{ statistics.totalCount }}</text>
                </view>
            </view>
        </view>

        <!-- 码值列表 -->
        <view class="code-list-container" :class="{ 'with-fixed-scan': isCheckMode }">
            <view v-if="filteredCodes.length > 0" class="code-list">
                <!-- 箱码折叠项 -->
                <view v-for="(item, index) in filteredCodes" :key="item.code" class="code-item"
                    :class="{ 'expanded': item.isExpanded, 'scanned-item': isCodeScanned(item.code) }">
                    <!-- 箱码头部 -->
                    <view v-if="item.type === 'box'" class="box-header" @click="toggleBoxExpansion(index)">
                        <view class="box-main-info">
                            <view class="status-tag" :class="item.status === 1 ? 'packed' : 'unpacked'">
                                {{ item.status === 1 ? '整包' : '拆包' }}
                            </view>
                            <text class="code-value"
                                :class="{ 'highlighted': isHighlighted(item.code), 'scanned': isCodeScanned(item.code) }">
                                {{ item.code }}
                            </text>
                            <text class="product-name">{{ item.productName }}</text>
                            <text class="product-count">{{ item.productCodes?.length || 0 }}件</text>
                        </view>
                        <view class="expand-icon" :class="{ 'rotated': item.isExpanded }">
                            <uni-icons type="right" size="14" color="#9CA3AF"></uni-icons>
                        </view>
                    </view>

                    <!-- 箱内产品码列表 -->
                    <view v-if="item.type === 'box' && item.isExpanded && item.productCodes?.length"
                        class="product-codes-container">
                        <view class="product-codes-header">
                            <text class="codes-title">箱内产品码列表 ({{ item.productCodes.length }}件)</text>
                        </view>
                        <view class="product-codes-grid">
                            <view v-for="(code, pIndex) in item.productCodes" :key="code" class="product-code-item"
                                :class="{ 'highlighted': isHighlighted(code), 'scanned': isCodeScanned(code) }">
                                <text class="product-code-text">{{ code }}</text>
                            </view>
                        </view>
                    </view>

                    <!-- 单独产品码 -->
                    <view v-if="item.type !== 'box'" class="single-product-header">
                        <view class="single-main-info">
                            <view class="status-tag single">散件</view>
                            <text class="code-value"
                                :class="{ 'highlighted': isHighlighted(item.code), 'scanned': isCodeScanned(item.code) }">
                                {{ item.code }}
                            </text>
                            <text class="product-name">{{ item.productName || '未知产品' }}</text>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 空状态 -->
            <view v-else class="empty-state">
                <uni-icons type="inbox" size="80" color="#D1D5DB"></uni-icons>
                <text class="empty-text">
                    {{ searchQuery ? '未找到相关码值' : '暂无码值数据' }}
                </text>
                <view v-if="searchQuery" class="empty-action">
                    <button class="btn btn-outline" @click="clearSearch">清除搜索</button>
                </view>
            </view>
        </view>

        <!-- 底部操作按钮 -->
        <view v-if="!isTransferCompleted" class="bottom-actions">
            <!-- 核对模式下的进度信息和操作按钮 -->
            <view v-if="isCheckMode" class="check-mode-actions">
                <view class="action-info">
                    <text class="progress-text">核对进度: {{ scannedCount }}/{{ totalCodesCount }}</text>
                    <view class="progress-bar">
                        <view class="progress-fill" :style="{ width: progressPercentage + '%' }"></view>
                    </view>
                </view>
                <view class="action-buttons">
                    <button v-if="!isAllScanned" class="btn btn-warning" @click="reportException">
                        <uni-icons type="info" size="16" color="#fff"></uni-icons>
                        <text>上报异常</text>
                    </button>
                    <button v-else class="btn btn-success" @click="confirmReceipt">
                        <uni-icons type="checkmarkempty" size="16" color="#fff"></uni-icons>
                        <text>确认收货</text>
                    </button>
                    <button class="btn btn-outline" @click="exitCheckMode">
                        <uni-icons type="close" size="16" color="#6B7280"></uni-icons>
                        <text>退出</text>
                    </button>
                </view>
            </view>

            <!-- 非核对模式下的核对按钮 -->
            <view v-else class="normal-mode-actions">
                <button class="btn btn-primary start-check-btn" @click="enterCheckMode">
                    <uni-icons type="scan" size="20" color="#fff"></uni-icons>
                    <text>开始核对</text>
                </button>
            </view>
        </view>

        <!-- 转运单已完成状态提示 -->
        <view v-if="isTransferCompleted" class="completed-status">
            <view class="status-info">
                <uni-icons type="checkmarkempty" size="32" color="#059669"></uni-icons>
                <text class="status-text">此转运单已完成入库</text>
            </view>
        </view>
    </view>
</template>

<script lang="ts" setup>
import { onLoad } from '@dcloudio/uni-app';
import { ref, computed } from 'vue';
import { service } from '/@/cool';

// 响应式数据
const transfer = ref<any>(null);
const allCodes = ref<any[]>([]);
const searchQuery = ref('');
const showSearch = ref(false);

// 扫码相关数据
const testCodeInput = ref('');
const scannedCodes = ref<Set<string>>(new Set());
const lastScanResult = ref<{ type: 'success' | 'error', message: string } | null>(null);
const isCheckMode = ref(false);

// 计算属性 - 过滤后的码值
const filteredCodes = computed(() => {
    if (!searchQuery.value) {
        return allCodes.value;
    }

    const query = searchQuery.value.toLowerCase();
    const matchedBoxCodes: string[] = []; // 存储需要展开的箱码

    const filtered = allCodes.value.filter(item => {
        // 检查箱码本身是否匹配
        const codeMatches = item.code.toLowerCase().includes(query);

        // 检查产品名称是否匹配
        const nameMatches = item.productName && item.productName.toLowerCase().includes(query);

        // 检查箱内产品码是否匹配
        const productCodeMatches = item.productCodes && item.productCodes.some((code: string) =>
            code.toLowerCase().includes(query)
        );

        // 如果箱内产品码匹配，记录这个箱码需要展开
        if (productCodeMatches && item.type === 'box') {
            matchedBoxCodes.push(item.code);
        }

        return codeMatches || nameMatches || productCodeMatches;
    });

    // 自动展开包含匹配产品码的箱码
    filtered.forEach(item => {
        if (item.type === 'box' && matchedBoxCodes.includes(item.code)) {
            item.isExpanded = true;
        }
    });

    return filtered;
});

// 计算属性 - 统计信息
const statistics = computed(() => {
    const codes = searchQuery.value ? filteredCodes.value : allCodes.value;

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
                if (boxItem.type === 'box' && boxItem.productCodes && boxItem.productCodes.includes(code)) {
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

// 计算已扫的散件数量（实际产品数量）
const scannedSingleCount = computed(() => {
    let count = 0;

    // 统计直接扫描的散件
    allCodes.value.forEach(item => {
        if (item.type !== 'box' && scannedCodes.value.has(item.code)) {
            count++;
        }
    });

    // 统计箱内被单独扫描的产品码
    scannedCodes.value.forEach(code => {
        // 检查是否是箱内产品码
        for (const boxItem of allCodes.value) {
            if (boxItem.type === 'box' && boxItem.productCodes && boxItem.productCodes.includes(code)) {
                // 只有当箱码本身没有被扫描时，才计算箱内单独扫描的产品码
                if (!scannedCodes.value.has(boxItem.code)) {
                    count++;
                }
                break;
            }
        }
    });

    return count;
});

// 计算已扫的整箱数量（实际产品数量）
const scannedBoxCount = computed(() => {
    let count = 0;
    allCodes.value.forEach(item => {
        if (item.type === 'box' && scannedCodes.value.has(item.code)) {
            // 如果箱码被扫描，计算箱内所有产品数量
            count += item.productCodes?.length || 0;
        }
    });
    return count;
});

// 计算是否所有码都已扫描
const isAllScanned = computed(() => {
    return scannedCount.value >= totalCodesCount.value && totalCodesCount.value > 0;
});

// 计算进度百分比
const progressPercentage = computed(() => {
    if (totalCodesCount.value === 0) return 0;
    return Math.round((scannedCount.value / totalCodesCount.value) * 100);
});

// 计算属性 - 转运单是否已完成
const isTransferCompleted = computed(() => {
    return transfer.value?.status === 1; // 1表示已确认（已完成）
});

// 方法
function goBack() {
    uni.navigateBack();
}

function toggleSearch() {
    showSearch.value = !showSearch.value;
    if (!showSearch.value) {
        clearSearch();
    }
}

function handleSearch() {
    // 搜索逻辑在 computed 中处理
}

function clearSearch() {
    searchQuery.value = '';
    showSearch.value = false;
    // 重置所有展开状态
    allCodes.value.forEach(item => {
        if (item.type === 'box') {
            item.isExpanded = false;
        }
    });
}

function toggleBoxExpansion(index: number) {
    const item = filteredCodes.value[index];
    if (item && item.type === 'box') {
        item.isExpanded = !item.isExpanded;
    }
}

function isHighlighted(code: string): boolean {
    return !!(searchQuery.value && code.toLowerCase().includes(searchQuery.value.toLowerCase()));
}

// 扫码相关方法
function startScan() {
    uni.scanCode({
        success: (res) => {
            console.log('扫码结果:', res.result);
            handleScanResult(res.result);
        },
        fail: (err) => {
            console.error('扫码失败:', err);
            uni.showToast({
                title: '扫码失败',
                icon: 'none'
            });
        }
    });
}

// 摄像头扫码处理
function handleCameraScan(e: any) {
    console.log('摄像头扫码结果:', e.detail);
    if (e.detail && e.detail.result) {
        handleScanResult(e.detail.result);
    }
}

// 摄像头错误处理
function handleCameraError(e: any) {
    console.error('摄像头错误:', e.detail);
    uni.showToast({
        title: '摄像头启动失败',
        icon: 'none'
    });
}

function handleTestCode() {
    if (!testCodeInput.value.trim()) {
        uni.showToast({
            title: '请输入条码',
            icon: 'none'
        });
        return;
    }

    handleScanResult(testCodeInput.value.trim());
    testCodeInput.value = '';
}

function handleScanResult(code: string) {
    // 检查是否已经扫过（包括间接扫描）
    if (isCodeScanned(code)) {
        lastScanResult.value = {
            type: 'error',
            message: `条码 ${code} 已经核对过了`
        };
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
            scanMessage = `箱码 ${code} 核对成功，包含 ${productCount} 个产品`;
            break;
        }
    }

    // 如果不是箱码，检查是否是产品码
    if (!found) {
        for (const item of allCodes.value) {
            // 检查独立产品码
            if (item.code === code && item.type !== 'box') {
                found = true;
                scanMessage = `产品码 ${code} 核对成功`;
                break;
            }

            // 检查箱内产品码
            if (item.type === 'box' && item.productCodes && item.productCodes.includes(code)) {
                // 检查箱码是否已被扫描
                if (scannedCodes.value.has(item.code)) {
                    lastScanResult.value = {
                        type: 'error',
                        message: `产品码 ${code} 所在箱码已核对，无需重复扫描`
                    };
                    return;
                }
                found = true;
                scanMessage = `产品码 ${code} 核对成功`;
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

        // 自动清除结果提示
        setTimeout(() => {
            lastScanResult.value = null;
        }, 3000);
    } else {
        lastScanResult.value = {
            type: 'error',
            message: `条码 ${code} 不在当前转运单中`
        };
    }
}

function isCodeScanned(code: string): boolean {
    // 只检查直接扫描，不检查箱码间接扫描
    return scannedCodes.value.has(code);
}

// 核对模式相关方法
function enterCheckMode() {
    // 如果转运单已完成，不允许进入核对模式
    if (isTransferCompleted.value) {
        uni.showToast({
            title: '转运单已完成，无法核对',
            icon: 'none'
        });
        return;
    }

    isCheckMode.value = true;
    showSearch.value = false;
}

function exitCheckMode() {
    isCheckMode.value = false;
    showSearch.value = false;
    lastScanResult.value = null;
    // 清空已扫描的记录
    scannedCodes.value.clear();
}

// 异常上报
function reportException() {
    uni.showModal({
        title: '异常上报',
        content: '是否确认上报异常？未扫描的条码将被标记为异常。',
        success: (res) => {
            if (res.confirm) {
                // 这里可以调用异常上报的API
                uni.showToast({
                    title: '异常上报成功',
                    icon: 'success'
                });

                // 可以跳转到异常上报详情页面
                // uni.navigateTo({
                //     url: '/pages/transfer/exception?id=' + transfer.value?.id
                // });
            }
        }
    });
}

// 确认收货
function confirmReceipt() {
    uni.showModal({
        title: '确认收货',
        content: '所有条码已核对完成，是否确认收货？',
        success: (res) => {
            if (res.confirm) {
                // 这里可以调用确认收货的API
                uni.showToast({
                    title: '收货确认成功',
                    icon: 'success'
                });

                // 返回上一页或跳转到其他页面
                setTimeout(() => {
                    uni.navigateBack();
                }, 1500);
            }
        }
    });
}

onLoad((options) => {
    console.log(options);
    const { id } = options || {};

    if (!id) {
        uni.showToast({
            title: '参数错误',
            icon: 'none'
        });
        return;
    }

    // 异步获取数据
    loadTransferData(id);
    uni.authorize({
        scope: 'scope.camera',
        success: () => {
            console.log('授权成功');
        },
        fail: () => {
            console.log('授权失败');
        }
    });
});

async function loadTransferData(id: string) {
    try {
        // 获取流转单详情
        transfer.value = await service.inventory.transfer.info({ id: Number(id) });
        console.log('transfer:', transfer.value);

        // 解析码值数据
        if (transfer.value?.scannedMetadata) {
            const metadata = transfer.value.scannedMetadata;
            allCodes.value = metadata.map((item: any) => ({
                code: item.code,
                type: item.type,
                productName: item.productName,
                status: item.status,
                productCodes: item.productCodes || [],
                productId: item.productId,
                isExpanded: false // 默认折叠状态
            }));
        } else {
            allCodes.value = [];
        }
    } catch (error) {
        console.error("获取码值详情失败:", error);
        uni.showToast({
            title: '获取数据失败',
            icon: 'none'
        });
        allCodes.value = [];
    }
}
</script>

<style lang="scss" scoped>
.code-detail-page {
    min-height: 100vh;
    background: #F8FAFC;
}

// 顶部导航栏
.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20rpx 32rpx;
    background: white;
    border-bottom: 1px solid #F0F0F0;

    .header-left {
        width: 48rpx;
        height: 48rpx;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
    }

    .header-title {
        font-size: 36rpx;
        font-weight: bold;
        color: #333;
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: 16rpx;




    }
}

// 搜索容器
.search-container {
    padding: 16rpx 24rpx;
    background: #FFFFFF;
    border-bottom: 1px solid #E5E7EB;

    .search-box {
        position: relative;
        display: flex;
        align-items: center;
        background: #F9FAFB;
        border-radius: 12rpx;
        padding: 0 16rpx;
        height: 64rpx;
        border: 1px solid #E5E7EB;

        .search-input {
            flex: 1;
            font-size: 26rpx;
            color: #374151;
            background: transparent;
            border: none;
            outline: none;
            margin-left: 8rpx;

            &::placeholder {
                color: #9CA3AF;
            }
        }

        .clear-btn {
            width: 32rpx;
            height: 32rpx;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-left: 8rpx;
        }
    }
}

// 核对模式：摄像头扫码区域
.camera-scan-container {
    background: #FFFFFF;

    &.fixed-scan-area {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        z-index: 1000;
        background: #FFFFFF;
        box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1);
    }

    .camera-wrapper {
        position: relative;
        width: 100%;
        height: 320rpx;
        background: #000000;

        .camera-view {
            width: 100%;
            height: 100%;
        }

        .scan-overlay {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;

            .scan-frame {
                position: relative;
                width: 320rpx;
                height: 120rpx;
                border: 2rpx solid rgba(255, 255, 255, 0.3);

                .scan-corner {
                    position: absolute;
                    width: 32rpx;
                    height: 32rpx;
                    border: 3rpx solid #2563EB;

                    &.scan-corner-tl {
                        top: -3rpx;
                        left: -3rpx;
                        border-right: none;
                        border-bottom: none;
                    }

                    &.scan-corner-tr {
                        top: -3rpx;
                        right: -3rpx;
                        border-left: none;
                        border-bottom: none;
                    }

                    &.scan-corner-bl {
                        bottom: -3rpx;
                        left: -3rpx;
                        border-right: none;
                        border-top: none;
                    }

                    &.scan-corner-br {
                        bottom: -3rpx;
                        right: -3rpx;
                        border-left: none;
                        border-top: none;
                    }
                }
            }

            .scan-tips {
                margin-top: 32rpx;
                color: #FFFFFF;
                font-size: 24rpx;
                text-align: center;
                background: rgba(0, 0, 0, 0.6);
                padding: 12rpx 24rpx;
                border-radius: 8rpx;
            }
        }
    }

    // 融合的核对面板
    .integrated-check-panel {
        background: #FFFFFF;
        width: 100vw;
        margin-left: calc(-50vw + 50%);
        padding: 0;

        .input-section {
            padding: 24rpx;
            border-bottom: 1px solid #E5E7EB;

            .input-wrapper {
                display: flex;
                align-items: center;
                background: #F9FAFB;
                border-radius: 12rpx;
                padding: 0 16rpx;
                height: 72rpx;
                border: 1px solid #E5E7EB;

                .manual-input {
                    flex: 1;
                    font-size: 26rpx;
                    color: #374151;
                    background: transparent;
                    border: none;
                    outline: none;

                    &::placeholder {
                        color: #9CA3AF;
                    }
                }

                .input-btn {
                    background: #2563EB;
                    color: #FFFFFF;
                    border: none;
                    padding: 12rpx 20rpx;
                    border-radius: 8rpx;
                    font-size: 24rpx;
                    font-weight: 500;
                    margin-left: 12rpx;
                    cursor: pointer;
                    transition: all 0.2s ease;

                    &:active {
                        background: #1D4ED8;
                        transform: scale(0.95);
                    }
                }
            }
        }

        .check-stats-section {
            padding: 24rpx;
            background: #FAFBFC;

            .progress-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 20rpx;

                .progress-title {
                    display: flex;
                    align-items: center;
                    gap: 8rpx;
                    font-size: 28rpx;
                    font-weight: 600;
                    color: #374151;
                }

                .progress-summary {
                    font-size: 22rpx;
                    color: #059669;
                    background: #D1FAE5;
                    padding: 6rpx 12rpx;
                    border-radius: 8rpx;
                    font-weight: 600;
                }
            }

            .stats-grid {
                display: flex;
                justify-content: space-around;
                gap: 16rpx;

                .stat-item {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 8rpx;
                    background: #FFFFFF;
                    padding: 16rpx 12rpx;
                    border-radius: 8rpx;
                    border: 1px solid #E5E7EB;

                    .stat-label {
                        font-size: 20rpx;
                        color: #6B7280;
                    }

                    .stat-value {
                        font-size: 24rpx;
                        font-weight: 600;

                        &.single-count {
                            color: #2563EB;
                        }

                        &.box-count {
                            color: #059669;
                        }

                        &.total-count {
                            color: #D97706;
                        }
                    }
                }
            }
        }
    }

    .scan-result {
        margin: 0 24rpx 24rpx;
        padding: 16rpx;
        background: #F9FAFB;
        border-radius: 8rpx;
        display: flex;
        align-items: center;
        gap: 12rpx;
        border: 1px solid #E5E7EB;

        .result-text {
            font-size: 24rpx;
            color: #374151;
        }

        &.success {
            background: #D1FAE5;
            border-color: #A7F3D0;
        }

        &.error {
            background: #FEE2E2;
            border-color: #FECACA;
        }
    }
}

// 统计卡片
.stats-card {
    margin: 24rpx;
    background: #FFFFFF;
    border-radius: 12rpx;
    border: 1px solid #E5E7EB;
    overflow: hidden;

    .stats-header {
        padding: 24rpx;
        border-bottom: 1px solid #F3F4F6;
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: #FAFBFC;

        .stats-title {
            display: flex;
            align-items: center;
            gap: 8rpx;
            font-size: 28rpx;
            font-weight: 600;
            color: #374151;
        }

        .search-result-text {
            font-size: 22rpx;
            color: #2563EB;
            background: #EFF6FF;
            padding: 6rpx 12rpx;
            border-radius: 8rpx;
        }
    }

    .stats-content {
        padding: 24rpx;
        display: flex;
        justify-content: space-around;

        .stat-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8rpx;

            .stat-label {
                font-size: 22rpx;
                color: #6B7280;
            }

            .stat-value {
                font-size: 28rpx;
                font-weight: 600;

                &.single-count {
                    color: #2563EB;
                }

                &.box-count {
                    color: #059669;
                }

                &.total-count {
                    color: #D97706;
                }
            }
        }
    }
}

// 码值列表容器
.code-list-container {
    flex: 1;
    padding: 0 24rpx 24rpx;

    &.with-fixed-scan {
        padding-top: 720rpx; // 为固定的摄像头和融合面板预留空间
        padding-bottom: calc(160rpx + env(safe-area-inset-bottom)); // 为底部按钮预留空间
        height: calc(100vh - 720rpx - 160rpx - env(safe-area-inset-bottom));
        overflow-y: auto;
    }

    // 转运单已完成状态下，为底部状态提示预留空间
    .detail-page:has(.completed-status) & {
        padding-bottom: calc(120rpx + env(safe-area-inset-bottom));
    }
}

.code-list {
    .code-item {
        background: #FFFFFF;
        border-radius: 12rpx;
        margin-bottom: 16rpx;
        border: 1px solid #E5E7EB;
        overflow: hidden;
        transition: all 0.2s ease;

        &.expanded {
            box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.08);
        }

        &.scanned-item {
            background: #D1FAE5;
            border-color: #A7F3D0;
            box-shadow: 0 4rpx 12rpx rgba(5, 150, 105, 0.15);
        }
    }
}

// 箱码头部
.box-header {
    padding: 16rpx 20rpx;
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #FAFBFC;
    border-bottom: 1px solid #E5E7EB;
    cursor: pointer;

    .scanned-item & {
        background: #ECFDF5;
    }

    .box-main-info {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 12rpx;

        .status-tag {
            display: inline-block;
            padding: 4rpx 8rpx;
            border-radius: 6rpx;
            font-size: 18rpx;
            font-weight: 600;
            flex-shrink: 0;

            &.packed {
                background: #D1FAE5;
                color: #059669;
            }

            &.unpacked {
                background: #FEF3C7;
                color: #D97706;
            }
        }

        .code-value {
            font-family: monospace;
            font-size: 20rpx;
            color: #374151;
            font-weight: 500;
            background: #F3F4F6;
            padding: 4rpx 6rpx;
            border-radius: 4rpx;
            flex-shrink: 0;

            &.highlighted {
                background: #FEE2E2;
                color: #DC2626;
            }

            &.scanned {
                background: #D1FAE5;
                color: #059669;
            }
        }

        .product-name {
            font-size: 22rpx;
            color: #374151;
            font-weight: 400;
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .product-count {
            font-size: 18rpx;
            color: #2563EB;
            background: #EFF6FF;
            padding: 2rpx 6rpx;
            border-radius: 4rpx;
            font-weight: 500;
            flex-shrink: 0;
        }
    }

    .expand-icon {
        width: 32rpx;
        height: 32rpx;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.2s ease;

        &.rotated {
            transform: rotate(90deg);
        }
    }
}

// 产品码容器
.product-codes-container {
    padding: 20rpx;
    background: #FAFBFC;

    .scanned-item & {
        background: #F0FDF4;
    }

    .product-codes-header {
        margin-bottom: 16rpx;
        padding-bottom: 12rpx;
        border-bottom: 1px solid #E5E7EB;

        .codes-title {
            font-size: 22rpx;
            color: #6B7280;
            font-weight: 500;
        }
    }

    .product-codes-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200rpx, 1fr));
        gap: 8rpx;

        .product-code-item {
            background: #FFFFFF;
            padding: 8rpx 12rpx;
            border-radius: 6rpx;
            border: 1px solid #E5E7EB;
            transition: all 0.2s ease;

            &.highlighted {
                background: #FEE2E2;
                border-color: #FECACA;
            }

            &.scanned {
                background: #D1FAE5;
                border-color: #A7F3D0;
            }

            .product-code-text {
                font-family: monospace;
                font-size: 18rpx;
                color: #374151;
                font-weight: 400;
            }
        }
    }
}

// 单独产品码
.single-product-header {
    padding: 16rpx 20rpx;
    background: #FAFBFC;

    .scanned-item & {
        background: #ECFDF5;
    }

    .single-main-info {
        display: flex;
        align-items: center;
        gap: 12rpx;

        .status-tag {
            display: inline-block;
            padding: 4rpx 8rpx;
            border-radius: 6rpx;
            font-size: 18rpx;
            font-weight: 600;
            flex-shrink: 0;

            &.single {
                background: #EFF6FF;
                color: #2563EB;
            }
        }

        .code-value {
            font-family: monospace;
            font-size: 20rpx;
            color: #374151;
            font-weight: 500;
            background: #F3F4F6;
            padding: 4rpx 6rpx;
            border-radius: 4rpx;
            flex-shrink: 0;

            &.highlighted {
                background: #FEE2E2;
                color: #DC2626;
            }

            &.scanned {
                background: #D1FAE5;
                color: #059669;
            }
        }

        .product-name {
            font-size: 22rpx;
            color: #374151;
            font-weight: 400;
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
    }
}

// 空状态
.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 80rpx 0;

    .empty-text {
        font-size: 26rpx;
        color: #9CA3AF;
        margin: 16rpx 0;
    }

    .empty-action {
        .btn {
            padding: 12rpx 24rpx;
            border-radius: 8rpx;
            font-size: 24rpx;
            font-weight: 500;
            border: 1px solid #D1D5DB;
            background: #FFFFFF;
            color: #6B7280;
            transition: all 0.2s ease;

            &:active {
                background: #F9FAFB;
                border-color: #9CA3AF;
            }
        }
    }
}

// 底部操作按钮
.bottom-actions {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 20rpx 24rpx calc(20rpx + env(safe-area-inset-bottom));
    background: #FFFFFF;
    border-top: 1px solid #E5E7EB;
    box-shadow: 0 -4rpx 12rpx rgba(0, 0, 0, 0.05);
    z-index: 1001;

    .check-mode-actions {
        .action-info {
            margin-bottom: 16rpx;

            .progress-text {
                font-size: 22rpx;
                color: #374151;
                text-align: center;
                margin-bottom: 12rpx;
                font-weight: 500;
            }

            .progress-bar {
                width: 100%;
                height: 8rpx;
                background: #F3F4F6;
                border-radius: 4rpx;
                overflow: hidden;

                .progress-fill {
                    height: 100%;
                    background: #2563EB;
                    border-radius: 4rpx;
                    transition: width 0.3s ease;
                }
            }
        }

        .action-buttons {
            display: flex;
            gap: 12rpx;
            justify-content: space-between;
        }
    }

    .normal-mode-actions {
        display: flex;
        justify-content: center;

        .start-check-btn {
            min-width: 280rpx;
        }
    }

    // 统一按钮样式
    .btn {
        flex: 1;
        min-width: 100rpx;
        height: 72rpx;
        border: none;
        border-radius: 8rpx;
        font-size: 24rpx;
        font-weight: 500;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6rpx;
        transition: all 0.2s ease;

        &.btn-primary {
            background: #2563EB;
            color: #FFFFFF;

            &:active {
                background: #1D4ED8;
                transform: translateY(1rpx);
            }
        }

        &.btn-success {
            background: #059669;
            color: #FFFFFF;

            &:active {
                background: #047857;
                transform: translateY(1rpx);
            }
        }

        &.btn-warning {
            background: #D97706;
            color: #FFFFFF;

            &:active {
                background: #B45309;
                transform: translateY(1rpx);
            }
        }

        &.btn-outline {
            background: #FFFFFF;
            color: #6B7280;
            border: 1px solid #D1D5DB;

            &:active {
                background: #F9FAFB;
                border-color: #9CA3AF;
            }
        }
    }
}

// 转运单已完成状态提示
.completed-status {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 20rpx 24rpx;
    background: #F0FDF4;
    border-top: 1px solid #A7F3D0;
    z-index: 1001;

    .status-info {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-direction: column;
        gap: 12rpx;
        padding: 16rpx 0;

        .status-text {
            font-size: 26rpx;
            color: #059669;
            font-weight: 500;
        }
    }
}
</style>

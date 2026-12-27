<template>
    <view class="check-container">
    	<experience-bar />
        <!-- 顶部导航栏 -->
        <view class="nav-bar">
            <view class="nav-left" @click="goBack">
                <uni-icons type="left" size="20" color="#374151"></uni-icons>
            </view>
            <view class="nav-title">扫码选货</view>
            <view class="nav-right">
                <view class="action-btn">
                    <uni-icons type="more-filled" size="18" color="#666"></uni-icons>
                </view>
                <view class="action-btn">
                    <uni-icons type="help" size="18" color="#666"></uni-icons>
                </view>
            </view>
        </view>

        <!-- 扫码区域 -->
        <view class="scan-area">
            <view class="scan-frame">
                <view class="scan-icon-container">
                    <uni-icons type="scan" size="60" color="#FFFFFF"></uni-icons>
                    <text class="scan-hint">请对准条码扫描</text>
                </view>
            </view>
        </view>

        <!-- 信息统计区域 -->
        <view class="info-section">
            <view class="info-card">
                <view class="info-row">
                    <text class="info-label">发货仓库</text>
                    <text class="info-value">即收合计</text>
                </view>
                <view class="info-row">
                    <text class="info-label">整箱件总数</text>
                    <text class="info-value total-count">{{ totalCount }}</text>
                </view>
            </view>
        </view>

        <!-- 产品列表 -->
        <view class="product-section">
            <!-- 表头 -->
            <view class="table-header">
                <text class="header-label name-col">产品名称</text>
                <text class="header-label count-col">取货件数</text>
                <text class="header-label count-col">已扫数量</text>
            </view>

            <!-- 产品列表 -->
            <scroll-view class="product-list" scroll-y>
                <view v-for="(item, index) in productList" :key="index" class="product-item"
                    :class="{ 'has-error': item.hasError }">
                    <view class="product-info">
                        <text class="product-name" :class="{ 'error-text': item.hasError }">
                            {{ item.productName }}
                        </text>
                        <view class="product-details">
                            <text class="pick-count">{{ item.pickCount }}</text>
                            <text class="scanned-count">{{ item.scannedCount }}</text>
                            <view v-if="item.hasError" class="error-icon">
                                <uni-icons type="info" size="16" color="#FFFFFF"></uni-icons>
                            </view>
                        </view>
                    </view>
                </view>
            </scroll-view>
        </view>

        <!-- 联系信息 -->
        <view class="contact-section">
            <view class="contact-card">
                <view class="contact-row">
                    <text class="contact-label">经办人员</text>
                    <text class="contact-value">{{ operatorName }}</text>
                </view>
                <view class="contact-row">
                    <text class="contact-label">联系电话</text>
                    <text class="contact-value phone">{{ contactPhone }}</text>
                </view>
            </view>
        </view>

        <!-- 异常提示 -->
        <view class="error-alert">
            <view class="error-icon-alert">
                <uni-icons type="info" size="16" color="#FFFFFF"></uni-icons>
            </view>
            <text class="error-message">列表中已经存在异常商品-请找货情对列表逐行</text>
        </view>

        <!-- 异常统计 -->
        <view class="error-summary">
            <text class="error-label">来自 异常林部部</text>
            <text class="error-count">合计: {{ errorCount }}件</text>
        </view>

        <!-- 底部操作按钮 -->
        <view class="bottom-actions">
            <button class="btn btn-outline" @click="goBack">
                返回
            </button>
            <button class="btn btn-danger" @click="reportError">
                异常上报
            </button>
        </view>
    </view>
</template>

<script setup lang="ts">
import ExperienceBar from "/@/components/experience-bar.vue";
import { ref, onMounted } from 'vue'

// 数据定义
const totalCount = ref(78)
const operatorName = ref('白小明')
const contactPhone = ref('15802966125')
const errorCount = ref(78)

// 产品列表数据
const productList = ref([
    {
        productName: '四合金珠丸',
        pickCount: 16,
        scannedCount: 24,
        hasError: true
    },
    {
        productName: '益生美胶囊',
        pickCount: 20,
        scannedCount: 24,
        hasError: true
    },
    {
        productName: '田七养生膏',
        pickCount: 16,
        scannedCount: 0,
        hasError: false
    }
])

// 页面方法
const goBack = () => {
    uni.navigateBack()
}

const reportError = () => {
    uni.showModal({
        title: '确认操作',
        content: '确定要上报异常吗？',
        success: (res) => {
            if (res.confirm) {
                // 处理异常上报逻辑
                uni.showToast({
                    title: '异常上报成功',
                    icon: 'success'
                })
                setTimeout(() => {
                    goBack()
                }, 1500)
            }
        }
    })
}

onMounted(() => {
    // 页面初始化逻辑
})
</script>

<style lang="scss" scoped>
.check-container {
    min-height: 100vh;
    background: #F8FAFC;
    display: flex;
    flex-direction: column;
}

/* 导航栏样式 */
.nav-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20rpx 24rpx;
    background: #FFFFFF;
    border-bottom: 1px solid #E5E7EB;
    position: sticky;
    top: 0;
    z-index: 100;
}

.nav-left {
    width: 40rpx;
    height: 40rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8rpx;
    background: #F9FAFB;
    transition: all 0.2s ease;

    &:active {
        background: #F3F4F6;
        transform: scale(0.95);
    }
}

.nav-title {
    font-size: 32rpx;
    font-weight: 600;
    color: #111827;
}

.nav-right {
    display: flex;
    align-items: center;
    gap: 12rpx;

    .action-btn {
        width: 40rpx;
        height: 40rpx;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8rpx;
        background: #F9FAFB;
        transition: all 0.2s ease;

        &:active {
            background: #F3F4F6;
            transform: scale(0.95);
        }
    }
}

/* 扫码区域样式 */
.scan-area {
    background: #374151;
    padding: 60rpx 0;
    display: flex;
    justify-content: center;
    align-items: center;
}

.scan-frame {
    width: 280rpx;
    height: 180rpx;
    position: relative;
}

.scan-icon-container {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 16rpx;
    border: 2rpx dashed rgba(255, 255, 255, 0.5);
    border-radius: 12rpx;

    .scan-hint {
        color: #FFFFFF;
        font-size: 22rpx;
        opacity: 0.8;
    }
}

/* 信息统计区域 */
.info-section {
    padding: 24rpx;
    background: #FFFFFF;

    .info-card {
        background: #FAFBFC;
        border-radius: 12rpx;
        padding: 20rpx;
        border: 1px solid #E5E7EB;
    }
}

.info-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12rpx;

    &:last-child {
        margin-bottom: 0;
    }
}

.info-label {
    font-size: 26rpx;
    color: #6B7280;
    font-weight: 500;
}

.info-value {
    font-size: 26rpx;
    color: #374151;
    font-weight: 500;
}

.total-count {
    font-size: 28rpx;
    font-weight: 600;
    color: #DC2626;
}

/* 产品列表区域 */
.product-section {
    flex: 1;
    background: #FFFFFF;
    display: flex;
    flex-direction: column;
    margin: 0 24rpx;
    border-radius: 12rpx;
    border: 1px solid #E5E7EB;
    overflow: hidden;
}

/* 列表头部 */
.table-header {
    background: #FAFBFC;
    padding: 20rpx 24rpx;
    border-bottom: 1px solid #E5E7EB;
    display: flex;
    align-items: center;
}

.header-label {
    font-size: 24rpx;
    color: #6B7280;
    font-weight: 600;
    text-align: center;

    &.name-col {
        flex: 2;
        text-align: left;
    }

    &.count-col {
        flex: 1;
    }
}

/* 产品列表 */
.product-list {
    flex: 1;
    max-height: 400rpx;
}

.product-item {
    padding: 20rpx 24rpx;
    border-bottom: 1px solid #F9FAFB;
    transition: background-color 0.2s ease;

    &:last-child {
        border-bottom: none;
    }

    &.has-error {
        background: #FEF2F2;
        border-left: 4rpx solid #DC2626;
    }
}

.product-info {
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.product-name {
    font-size: 26rpx;
    color: #374151;
    flex: 2;
    font-weight: 500;

    &.error-text {
        color: #DC2626;
    }
}

.product-details {
    display: flex;
    align-items: center;
    flex: 1;
    justify-content: space-between;
    position: relative;
}

.pick-count,
.scanned-count {
    font-size: 24rpx;
    color: #374151;
    text-align: center;
    flex: 1;
    font-weight: 500;
}

.error-icon {
    width: 28rpx;
    height: 28rpx;
    background: #DC2626;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-left: 12rpx;
}

/* 联系信息 */
.contact-section {
    padding: 24rpx;
    background: #FFFFFF;

    .contact-card {
        background: #FAFBFC;
        border-radius: 12rpx;
        padding: 20rpx;
        border: 1px solid #E5E7EB;
    }
}

.contact-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12rpx;

    &:last-child {
        margin-bottom: 0;
    }
}

.contact-label {
    font-size: 26rpx;
    color: #6B7280;
    font-weight: 500;
}

.contact-value {
    font-size: 26rpx;
    color: #374151;
    font-weight: 500;

    &.phone {
        color: #2563EB;
        text-decoration: underline;
    }
}

/* 异常提示 */
.error-alert {
    background: #FEF2F2;
    border: 1px solid #FECACA;
    border-radius: 8rpx;
    margin: 24rpx;
    padding: 20rpx;
    display: flex;
    align-items: center;
    gap: 12rpx;
}

.error-icon-alert {
    width: 28rpx;
    height: 28rpx;
    background: #DC2626;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}

.error-message {
    font-size: 24rpx;
    color: #DC2626;
    line-height: 1.4;
}

/* 异常统计 */
.error-summary {
    background: #FFFFFF;
    padding: 20rpx 24rpx;
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #E5E7EB;
    margin: 0 24rpx;
    border-radius: 0 0 12rpx 12rpx;
}

.error-label {
    font-size: 26rpx;
    color: #374151;
    font-weight: 500;
}

.error-count {
    font-size: 26rpx;
    color: #DC2626;
    font-weight: 600;
}

/* 底部操作按钮 */
.bottom-actions {
    display: flex;
    gap: 16rpx;
    padding: 24rpx;
    background: #FFFFFF;
    border-top: 1px solid #E5E7EB;
    margin-top: auto;
}

.btn {
    flex: 1;
    height: 72rpx;
    border-radius: 8rpx;
    font-size: 26rpx;
    font-weight: 500;
    border: none;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;

    &.btn-outline {
        background: #FFFFFF;
        color: #6B7280;
        border: 1px solid #D1D5DB;

        &:active {
            background: #F9FAFB;
            border-color: #9CA3AF;
            transform: translateY(1rpx);
        }
    }

    &.btn-danger {
        background: #DC2626;
        color: #FFFFFF;

        &:active {
            background: #B91C1C;
            transform: translateY(1rpx);
        }
    }
}
</style>

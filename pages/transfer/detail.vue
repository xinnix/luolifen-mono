<template>
    <cl-page>
        <view class="detail-page" v-if="transfer">
            <!-- 顶部导航栏 -->
            <!-- <view class="header">
                <view class="header-left" @click="goBack">
                    <uni-icons type="left" size="20" color="#374151"></uni-icons>
                </view>
                <view class="header-title">签收入库</view>
                <view class="header-right">
                    <view class="action-btn">
                        <uni-icons type="more-filled" size="18" color="#666"></uni-icons>
                    </view>
                </view>
            </view> -->

            <!-- 主要信息卡片 -->
            <view class="info-card">
                <view class="card-header">
                    <view class="card-title">
                        <uni-icons type="info" size="16" color="#2563EB"></uni-icons>
                        <text>基本信息</text>
                    </view>
                </view>
                <view class="card-content">
                    <view class="info-grid">
                        <view class="info-item">
                            <text class="info-label">流转单号</text>
                            <text class="info-value code">{{ transfer.transferOrderNumber }}</text>
                        </view>
                        <view class="info-item">
                            <text class="info-label">转运状态</text>
                            <text class="info-value status" :class="getStatusClass(transfer.status)">{{
                                getStatusText(transfer.status) }}</text>
                        </view>

                        <view class="info-item">
                            <text class="info-label">来源经销商</text>
                            <text class="info-value">{{ transfer.fromDealerName }}</text>
                        </view>
                        <view class="info-item">
                            <text class="info-label">目标经销商</text>
                            <text class="info-value">{{ transfer.toDealerName }}</text>
                        </view>
                        <view class="info-item" @click="callPhone(transfer.senderPhone)">
                            <text class="info-label">发货人</text>
                            <text class="info-value">{{ transfer.senderName }}-{{ transfer.senderPhone }}</text>
                        </view>

                        <view class="info-item">
                            <text class="info-label">发货时间</text>
                            <text class="info-value">{{ transfer.transferStartTime || '未发货' }}</text>
                        </view>
                        <view class="info-item" v-if="transfer.receiverName">
                            <text class="info-label">收货人</text>
                            <text class="info-value">{{ transfer.receiverName }}-{{ transfer.receiverPhone }}</text>
                        </view>
                        <view class="info-item" v-if="transfer.transferConfirmTime">
                            <text class="info-label">确认时间</text>
                            <text class="info-value">{{ transfer.transferConfirmTime }}</text>
                        </view>
                        <view class="info-item" v-if="transfer.logisticsNo">
                            <text class="info-label">物流单号</text>
                            <text class="info-value code">{{ transfer.logisticsNo }}</text>
                        </view>
                        <view class="info-item" v-if="transfer.logisticsCompany">
                            <text class="info-label">物流公司</text>
                            <text class="info-value">{{ transfer.logisticsCompany }}</text>
                        </view>
                        <view class="info-item" v-if="transfer.remark">
                            <text class="info-label">备注</text>
                            <text class="info-value">{{ transfer.remark }}</text>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 产品明细卡片 -->
            <view class="product-card">
                <view class="card-header">
                    <view class="card-title">
                        <uni-icons type="list" size="16" color="#2563EB"></uni-icons>
                        <text>产品明细</text>
                    </view>
                    <view class="count-badge" v-if="productDetails.length > 0">
                        {{ productDetails.length }} 种
                    </view>
                </view>
                <view class="card-content">
                    <!-- 产品明细表格 -->
                    <view class="product-table" v-if="productDetails.length > 0">
                        <!-- 表头 -->
                        <view class="table-header">
                            <text class="header-col name-col">货号</text>
                            <text class="header-col name-col">名称</text>
                            <text class="header-col count-col">整箱</text>
                            <text class="header-col count-col">散件</text>
                            <text class="header-col count-col">总计</text>
                        </view>

                        <!-- 表格内容 -->
                        <view class="table-body">
                            <view v-for="(item, index) in productDetails" :key="index" class="table-row">
                                <text class="table-cell name-col">{{ item.productNo }}</text>
                                <text class="table-cell name-col">{{ item.productName }}</text>
                                <view class="table-cell count-col">
                                    <view class="count-tag success">{{ item.packedBoxCount }}</view>
                                </view>
                                <view class="table-cell count-col">
                                    <view class="count-tag info">{{ item.unpackedProductCount }}</view>
                                </view>
                                <view class="table-cell count-col">
                                    <view class="count-tag primary">{{ item.totalProductCount }}</view>
                                </view>
                            </view>
                        </view>
                    </view>

                    <!-- 空状态 -->
                    <view v-else class="empty-state">
                        <uni-icons type="inbox" size="60" color="#D1D5DB"></uni-icons>
                        <text class="empty-text">暂无产品明细数据</text>
                    </view>

                    <!-- 合计 -->
                    <view class="total-section" v-if="productDetails.length > 0">
                        <text class="total-text">总计：<text class="total-number">{{ totalProducts }}</text> 件</text>
                    </view>

                    <!-- 操作按钮 -->
                    <view v-if="!isTransferCompleted" class="action-buttons">
                        <button class="btn btn-primary" @click="viewCodeDetail">
                            <uni-icons type="scan" size="16" color="#fff"></uni-icons>
                            <text>扫码核对</text>
                        </button>
                    </view>
                    <view v-if="isTransferCompleted" class="action-buttons">
                        <button class="btn btn-primary" @click="viewCodeDetail">
                            <uni-icons type="eye" size="16" color="#fff"></uni-icons>
                            <text>查看一物一码</text>
                        </button>
                    </view>
                </view>
            </view>

            <!-- 底部操作区域 -->
            <view v-if="!isTransferCompleted" class="bottom-actions">
                <button class="btn btn-success confirm-btn" @click="confirmInbound">确认入库</button>
            </view>

            <!-- 转运单已完成状态提示 -->
            <view v-if="isTransferCompleted" class="completed-status">
                <view class="status-info">
                    <uni-icons type="checkmarkempty" size="32" color="#059669"></uni-icons>
                    <text class="status-text">此转运单已完成入库</text>
                </view>
            </view>
        </view>
    </cl-page>
</template>

<script lang="ts" setup>
import { onLoad } from '@dcloudio/uni-app';
import { ref, computed } from 'vue';
import { service } from '/@/cool';

const transfer = ref<any>(null);
const productDetails = ref<any[]>([]);

// 计算属性 - 转运单是否已完成
const isTransferCompleted = computed(() => {
    return transfer.value?.status === 1; // 1表示已确认（已完成）
});

// 计算总产品数量
const totalProducts = computed(() => {
    return productDetails.value.reduce((sum, item) => sum + item.totalProductCount, 0);
});

// 获取状态文本
function getStatusText(status: number) {
    const statusMap: Record<number, string> = {
        0: '待处理',
        1: '已完成',
        2: '已取消',
        3: '已撤回'
    };
    return statusMap[status] || '未知状态';
}

// 获取状态样式类
function getStatusClass(status: number) {
    const statusMap: Record<number, string> = {
        0: 'pending',
        1: 'completed',
        2: 'cancelled',
        3: 'revoked'
    };
    return statusMap[status] || 'pending';
}

// 返回上一页
function goBack() {
    uni.navigateBack();
}

// 查看详情
function viewDetail() {
    uni.showToast({
        title: '查看详情',
        icon: 'none'
    });
}

// 查看一物一码详情
function viewCodeDetail() {
    uni.navigateTo({
        url: `/pages/transfer/codeDetail?id=${transfer.value?.id}`
    });
}

// 拨打电话
function callPhone(phone: string) {
    if (!phone) {
        uni.showToast({
            title: '电话号码为空',
            icon: 'none'
        });
        return;
    }

    uni.showModal({
        title: '拨打电话',
        content: `是否拨打电话 ${phone}？`,
        success: (res) => {
            if (res.confirm) {
                uni.makePhoneCall({
                    phoneNumber: phone,
                    fail: (err) => {
                        console.error('拨打电话失败:', err);
                        uni.showToast({
                            title: '拨打电话失败',
                            icon: 'none'
                        });
                    }
                });
            }
        }
    });
}

// 分享单据
function shareOrder() {
    uni.showToast({
        title: '分享单据',
        icon: 'none'
    });
}

// 确认入库
function confirmInbound() {
    uni.showModal({
        title: '确认入库',
        content: '请仔细核对品类和数量后确定收货？',
        success: async (res) => {
            if (res.confirm) {
                await service.inventory.transfer.confirmTransfer({ id: transfer.value.id });
                uni.showToast({
                    title: '入库成功',
                    icon: 'success'
                });
                setTimeout(() => {
                    uni.navigateBack();
                }, 1000);
            }
        }
    });
}

onLoad(async (options: any) => {
    console.log(options);
    const { id } = options;
    transfer.value = await service.inventory.transfer.info({ id: Number(id) });
    console.log(transfer.value);

    // 解析产品明细数据
    try {
        if (transfer.value?.productStats) {
            productDetails.value = Object.values(transfer.value.productStats || {});
        } else {
            productDetails.value = [];
        }
    } catch (error) {
        console.error("解析产品明细数据失败:", error);
        productDetails.value = [];
    }
});
</script>

<style lang="scss" scoped>
.detail-page {
    min-height: 100vh;
    background: #F8FAFC;
    padding-bottom: 120rpx;
}

// 顶部导航栏
.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20rpx 24rpx;
    background: #FFFFFF;
    border-bottom: 1px solid #E5E7EB;

    .header-left {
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

    .header-title {
        font-size: 32rpx;
        font-weight: 600;
        color: #111827;
    }

    .header-right {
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
}

// 卡片通用样式
.info-card,
.product-card {
    margin: 24rpx;
    background: #FFFFFF;
    border-radius: 12rpx;
    border: 1px solid #E5E7EB;
    overflow: hidden;

    .card-header {
        padding: 24rpx;
        border-bottom: 1px solid #F3F4F6;
        background: #FAFBFC;
        display: flex;
        align-items: center;
        justify-content: space-between;

        .card-title {
            display: flex;
            align-items: center;
            gap: 8rpx;

            text {
                font-size: 28rpx;
                font-weight: 600;
                color: #374151;
            }
        }

        .count-badge {
            background: #EFF6FF;
            color: #2563EB;
            font-size: 22rpx;
            font-weight: 600;
            padding: 6rpx 12rpx;
            border-radius: 12rpx;
        }
    }

    .card-content {
        padding: 24rpx;
    }
}

// 信息网格
.info-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20rpx 32rpx;

    @media (max-width: 600rpx) {
        grid-template-columns: 1fr;
        gap: 20rpx;
    }

    .info-item {
        display: flex;
        flex-direction: column;
        gap: 8rpx;
        padding: 16rpx 0;
        border-bottom: 1px solid #F9FAFB;

        &:nth-last-child(-n+2) {
            border-bottom: none;
        }

        @media (max-width: 600rpx) {
            &:last-child {
                border-bottom: none;
            }
        }

        .info-label {
            font-size: 22rpx;
            color: #6B7280;
            font-weight: 500;
        }

        .info-value {
            font-size: 26rpx;
            color: #374151;
            font-weight: 500;
            word-break: break-all;

            &.code {
                font-family: monospace;
                background: #F3F4F6;
                padding: 4rpx 8rpx;
                border-radius: 6rpx;
                color: #2563EB;
                word-break: break-all;
            }

            &.phone {
                color: #2563EB;
                text-decoration: underline;
                cursor: pointer;

                &:active {
                    color: #1D4ED8;
                }
            }

            &.status {
                font-weight: 600;
                padding: 4rpx 12rpx;
                border-radius: 12rpx;
                font-size: 22rpx;
                text-align: center;
                width: fit-content;

                &.pending {
                    background: #FEF3C7;
                    color: #D97706;
                }

                &.completed {
                    background: #D1FAE5;
                    color: #059669;
                }

                &.cancelled {
                    background: #FEE2E2;
                    color: #DC2626;
                }

                &.revoked {
                    background: #F3F4F6;
                    color: #6B7280;
                }
            }
        }
    }
}

// 产品表格
.product-table {
    border: 1px solid #E5E7EB;
    border-radius: 8rpx;
    overflow: hidden;
    margin-bottom: 24rpx;

    .table-header {
        background: #F9FAFB;
        display: flex;
        align-items: center;
        padding: 16rpx 0;
        border-bottom: 1px solid #E5E7EB;

        .header-col {
            font-size: 24rpx;
            color: #6B7280;
            font-weight: 600;
            text-align: center;

            &.name-col {
                flex: 2;
                text-align: left;
                padding-left: 16rpx;
            }

            &.count-col {
                flex: 1;
            }
        }
    }

    .table-body {
        .table-row {
            display: flex;
            align-items: center;
            padding: 16rpx 0;
            border-bottom: 1px solid #F9FAFB;

            &:last-child {
                border-bottom: none;
            }

            .table-cell {
                font-size: 24rpx;
                color: #374151;
                display: flex;
                align-items: center;
                justify-content: center;

                &.name-col {
                    flex: 2;
                    text-align: left;
                    padding-left: 16rpx;
                    justify-content: flex-start;
                    font-weight: 500;
                }

                &.count-col {
                    flex: 1;
                }
            }
        }
    }

    // 数量标签
    .count-tag {
        font-size: 20rpx;
        font-weight: 600;
        padding: 4rpx 8rpx;
        border-radius: 6rpx;
        min-width: 40rpx;
        text-align: center;

        &.success {
            background: #D1FAE5;
            color: #059669;
        }

        &.info {
            background: #DBEAFE;
            color: #2563EB;
        }

        &.primary {
            background: #FEF3C7;
            color: #D97706;
        }
    }
}

// 空状态
.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60rpx 0;

    .empty-text {
        font-size: 26rpx;
        color: #9CA3AF;
        margin-top: 12rpx;
    }
}

// 合计区域
.total-section {
    text-align: right;
    margin-bottom: 24rpx;
    padding: 20rpx;
    background: #F9FAFB;
    border-radius: 8rpx;

    .total-text {
        font-size: 26rpx;
        color: #6B7280;

        .total-number {
            color: #DC2626;
            font-weight: 600;
            font-size: 28rpx;
        }
    }
}

// 操作按钮
.action-buttons {
    display: flex;
    justify-content: flex-end;
    margin-top: 16rpx;

    .btn {
        display: flex;
        align-items: center;
        gap: 8rpx;
        padding: 8rpx 16rpx;
        border-radius: 8rpx;
        font-size: 24rpx;
        font-weight: 500;
        border: none;
        transition: all 0.2s ease;

        &.btn-primary {
            background: #2563EB;
            color: #FFFFFF;

            &:active {
                background: #1D4ED8;
                transform: translateY(1rpx);
            }
        }
    }
}

// 底部操作区域
.bottom-actions {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: #FFFFFF;
    padding: 20rpx 24rpx 80rpx;
    border-top: 1px solid #E5E7EB;
    display: flex;
    align-items: center;
    gap: 20rpx;
    box-shadow: 0 -4rpx 12rpx rgba(0, 0, 0, 0.05);

    .share-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6rpx;
        padding: 8rpx;

        .share-text {
            font-size: 22rpx;
            color: #6B7280;
        }
    }

    .confirm-btn {
        flex: 1;
        height: 80rpx;
        font-size: 28rpx;
        font-weight: 600;
        border-radius: 12rpx;
        border: none;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s ease;

        &.btn-success {
            background: #059669;
            color: #FFFFFF;

            &:active {
                background: #047857;
                transform: translateY(1rpx);
            }
        }
    }
}

wx-button {
    margin: 0 !important;
}

// 转运单已完成状态提示
.completed-status {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: #F0FDF4;
    padding: 20rpx 24rpx;
    border-top: 1px solid #A7F3D0;
    display: flex;
    align-items: center;
    gap: 20rpx;
    box-shadow: 0 -4rpx 12rpx rgba(0, 0, 0, 0.05);

    .status-info {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12rpx;
        padding: 16rpx 0;
        width: 100%;

        .status-text {
            font-size: 26rpx;
            color: #059669;
            font-weight: 500;
            text-align: center;
        }
    }
}
</style>

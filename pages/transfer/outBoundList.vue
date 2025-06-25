<template>
    <cl-page>
        <view class="outbound-page">
            <!-- 搜索区域 -->
            <view class="search-section">
                <view class="search-bar">
                    <view class="search-input-wrapper">
                        <uni-icons type="search" size="20" color="#9CA3AF"></uni-icons>
                        <input class="search-input" type="text" placeholder="搜索转运单号、收货方" v-model="searchKeyword"
                            @input="onSearchInput" @confirm="handleSearch" />
                        <view v-if="searchKeyword" class="clear-btn" @click="clearSearch">
                            <uni-icons type="clear" size="16" color="#9CA3AF"></uni-icons>
                        </view>
                    </view>
                    <view class="filter-btn" @click="showFilterModal">
                        <uni-icons type="settings" size="20" color="#6B7280"></uni-icons>
                        <text class="filter-text">筛选</text>
                        <view v-if="hasActiveFilter" class="filter-dot"></view>
                    </view>
                </view>
            </view>

            <!-- 扫码发货按钮 -->
            <view class="scan-deliver-section">
                <view class="scan-deliver-btn" @click="goToScanDeliver">
                    <uni-icons type="scan" size="20" color="#fff"></uni-icons>
                    <text class="scan-text">扫码发货</text>
                </view>
            </view>

            <!-- 流转单列表 -->
            <view class="transfer-list">
                <view v-for="(item, index) in list" :key="index" class="transfer-card"
                    :class="{ 'completed': item.status === 'completed' }">
                    <view class="card-header">
                        <view class="status-badge" :class="getStatusClass(item.status)">
                            {{ getStatusText(item.status) }}
                        </view>
                        <text class="order-number">{{ item.transferOrderNumber }}</text>
                    </view>
                    <view class="card-content">
                        <view class="info-grid">
                            <view class="info-item">
                                <text class="info-label">转运单号</text>
                                <text class="info-value code" @click="copyOrderNumber(item.transferOrderNumber)">{{
                                    item.transferOrderNumber }}</text>
                            </view>
                            <view class="info-item">
                                <text class="info-label">创建时间</text>
                                <text class="info-value">{{ item.createTime }}</text>
                            </view>
                            <view class="info-item">
                                <text class="info-label">收货方</text>
                                <text class="info-value">{{ item.toDealerName }}</text>
                            </view>
                            <view class="info-item">
                                <text class="info-label">联系电话</text>
                                <text class="info-value phone">{{ item.senderPhone }}</text>
                            </view>
                        </view>
                    </view>
                    <view class="card-footer">
                        <!-- 根据状态显示不同的按钮 -->
                        <button class="btn btn-outline" @click="goToDeliverDetail(item)">
                            <uni-icons type="eye" size="16" color="#6B7280"></uni-icons>
                            <text>查看详情</text>
                        </button>
                        <button v-if="item.status === 0" class="btn btn-danger" @click="revertTransfer(item)">
                            <uni-icons type="undo" size="16" color="#fff"></uni-icons>
                            <text>撤回</text>
                        </button>
                    </view>
                </view>

                <!-- 空状态 -->
                <view v-if="list.length === 0" class="empty-state">
                    <uni-icons type="inbox" size="80" color="#D1D5DB"></uni-icons>
                    <text class="empty-text">{{ searchKeyword || hasActiveFilter ? '没有找到匹配的流转单' : '暂无发货流转单' }}</text>
                </view>
            </view>

            <!-- 筛选弹窗 -->
            <view v-if="showFilter" class="filter-modal" @click="hideFilterModal">
                <view class="filter-content" @click.stop>
                    <view class="filter-header">
                        <text class="filter-title">筛选条件</text>
                        <view class="close-btn" @click="hideFilterModal">
                            <uni-icons type="clear" size="20" color="#6B7280"></uni-icons>
                        </view>
                    </view>

                    <view class="filter-body">
                        <!-- 时间筛选 -->
                        <view class="filter-group">
                            <text class="filter-label">创建时间</text>
                            <view class="date-range">
                                <view class="date-item">
                                    <text class="date-label">开始日期</text>
                                    <picker mode="date" :value="startDate" @change="onStartDateChange">
                                        <view class="date-picker">
                                            <text class="date-text">{{ startDate || '请选择' }}</text>
                                            <uni-icons type="calendar" size="16" color="#9CA3AF"></uni-icons>
                                        </view>
                                    </picker>
                                </view>
                                <view class="date-item">
                                    <text class="date-label">结束日期</text>
                                    <picker mode="date" :value="endDate" @change="onEndDateChange">
                                        <view class="date-picker">
                                            <text class="date-text">{{ endDate || '请选择' }}</text>
                                            <uni-icons type="calendar" size="16" color="#9CA3AF"></uni-icons>
                                        </view>
                                    </picker>
                                </view>
                            </view>
                        </view>

                        <!-- 状态筛选 -->
                        <view class="filter-group">
                            <text class="filter-label">流转状态</text>
                            <view class="status-options">
                                <view v-for="status in statusOptions" :key="status.value" class="status-option"
                                    :class="{ active: selectedStatus === status.value }"
                                    @click="selectStatus(status.value)">
                                    <text class="status-text">{{ status.label }}</text>
                                </view>
                            </view>
                        </view>
                    </view>

                    <view class="filter-footer">
                        <button class="btn btn-outline" @click="resetFilter">重置</button>
                        <button class="btn btn-primary" @click="applyFilter">确定</button>
                    </view>
                </view>
            </view>
        </view>
    </cl-page>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue';
import { usePager, service } from "/@/cool";
import { useUserStore } from '/@/cool/store/user';
import { onShow } from '@dcloudio/uni-app';

const { onRefresh, list } = usePager();
const user = useUserStore();

// 搜索相关状态
const searchKeyword = ref('');
const showFilter = ref(false);
const startDate = ref('');
const endDate = ref('');
const selectedStatus = ref('');

// 搜索防抖定时器
let searchTimer: any = null;

// 状态选项
const statusOptions = [
    { label: '全部', value: '' },
    { label: '流转中', value: '0' },
    { label: '已确认', value: '1' },
    { label: '已取消', value: '2' },
    { label: '已撤回', value: '3' }
];

// 是否有激活的筛选条件
const hasActiveFilter = computed(() => {
    return startDate.value || endDate.value || selectedStatus.value;
});

function refresh(params?: any) {
    const { data, next } = onRefresh(params);

    // 构建查询参数
    const queryParams: any = {
        ...data,
        fromDealerId: user.info?.dealerId,
        toDealerId: null,
    };

    // 添加搜索关键字
    if (searchKeyword.value.trim()) {
        queryParams.keyWord = searchKeyword.value.trim();
    }

    // 添加时间筛选
    if (startDate.value) {
        queryParams.startTime = startDate.value + ' 00:00:00';
    }
    if (endDate.value) {
        queryParams.endTime = endDate.value + ' 23:59:59';
    }

    // 添加状态筛选
    if (selectedStatus.value) {
        queryParams.status = selectedStatus.value;
    }

    next(service.inventory.transfer.page(queryParams));
}

// 搜索输入处理
const onSearchInput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        handleSearch();
    }, 500); // 500ms防抖
};

// 执行搜索
const handleSearch = () => {
    refresh();
};

// 清空搜索
const clearSearch = () => {
    searchKeyword.value = '';
    handleSearch();
};

// 显示筛选弹窗
const showFilterModal = () => {
    showFilter.value = true;
};

// 隐藏筛选弹窗
const hideFilterModal = () => {
    showFilter.value = false;
};

// 开始日期变更
const onStartDateChange = (e: any) => {
    startDate.value = e.detail.value;
};

// 结束日期变更
const onEndDateChange = (e: any) => {
    endDate.value = e.detail.value;
};

// 选择状态
const selectStatus = (status: string) => {
    selectedStatus.value = status;
};

// 重置筛选
const resetFilter = () => {
    startDate.value = '';
    endDate.value = '';
    selectedStatus.value = '';
    applyFilter();
};

// 应用筛选
const applyFilter = () => {
    hideFilterModal();
    refresh();
};

// 获取状态文本
const getStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
        0: '流转中',
        1: '已确认',
        2: '已取消',
        3: '已撤回'
    };
    return statusMap[status] || '未知状态';
};

// 获取状态类
const getStatusClass = (status: string) => {
    const statusMap: Record<string, string> = {
        0: 'pending',
        1: 'completed',
        2: 'cancelled',
        3: 'in_transit'
    };
    return statusMap[status] || 'pending';
};

// 扫码发货
const goToScanDeliver = () => {
    uni.navigateTo({
        url: '/pages/transfer/outBound'
    });
};

// 查看发货详情
const goToDeliverDetail = (item: any) => {
    uni.navigateTo({
        url: `/pages/transfer/outBound?id=${item.id}&orderNumber=${item.orderNumber}`
    });
};

// 撤回流转单
const revertTransfer = (item: any) => {
    uni.showModal({
        title: '撤回流转单',
        content: `确定要撤回流转单 ${item.transferOrderNumber} 吗？撤回后将无法恢复。`,
        confirmColor: '#ff4757',
        success: async (res) => {
            if (res.confirm) {
                try {
                    await service.inventory.transfer.revokeOutBound({
                        transferId: item.id,
                    });

                    uni.showToast({
                        title: '撤回成功',
                        icon: 'success'
                    });
                    refresh();
                } catch (error) {
                    uni.showToast({
                        title: '撤回失败',
                        icon: 'none'
                    });
                }
            }
        }
    });
};

// 复制转运单号
const copyOrderNumber = (orderNumber: string) => {
    if (!orderNumber) {
        uni.showToast({
            title: '转运单号为空',
            icon: 'none'
        });
        return;
    }

    uni.setClipboardData({
        data: orderNumber,
        success: () => {
            uni.showToast({
                title: '复制成功',
                icon: 'success'
            });
        },
        fail: () => {
            uni.showToast({
                title: '复制失败',
                icon: 'none'
            });
        }
    });
};

// 返回上一页
const goBack = () => {
    uni.navigateBack();
};

onShow(() => {
    refresh();
});
</script>

<style lang="scss" scoped>
.outbound-page {
    min-height: 100vh;
    background: #F8FAFC;
}

// 顶部导航栏
.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20rpx 24rpx;
    background: #FFFFFF;
    border-bottom: 1px solid #E5E7EB;

    .header-left,
    .header-right {
        width: 60rpx;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .header-title {
        font-size: 32rpx;
        font-weight: 600;
        color: #111827;
        text-align: center;
        flex: 1;
    }
}

// 搜索区域
.search-section {
    padding: 24rpx;
    background: #FFFFFF;
    border-bottom: 1px solid #E5E7EB;

    .search-bar {
        display: flex;
        align-items: center;
        gap: 16rpx;

        .search-input-wrapper {
            flex: 1;
            display: flex;
            align-items: center;
            gap: 12rpx;
            padding: 16rpx 20rpx;
            border: 1px solid #E5E7EB;
            border-radius: 12rpx;
            background: #F9FAFB;

            .search-input {
                flex: 1;
                font-size: 28rpx;
                color: #374151;
                background: transparent;
                border: none;
                outline: none;

                &::placeholder {
                    color: #9CA3AF;
                }
            }

            .clear-btn {
                width: 32rpx;
                height: 32rpx;
                border-radius: 50%;
                background: #E5E7EB;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
                flex-shrink: 0;

                &:active {
                    background: #D1D5DB;
                }
            }
        }

        .filter-btn {
            display: flex;
            align-items: center;
            gap: 8rpx;
            padding: 16rpx 20rpx;
            border: 1px solid #E5E7EB;
            border-radius: 12rpx;
            background: #F9FAFB;
            position: relative;
            transition: all 0.2s ease;

            &:active {
                background: #F3F4F6;
                border-color: #D1D5DB;
            }

            .filter-text {
                font-size: 26rpx;
                color: #6B7280;
                font-weight: 500;
            }

            .filter-dot {
                position: absolute;
                top: 8rpx;
                right: 8rpx;
                width: 12rpx;
                height: 12rpx;
                border-radius: 50%;
                background: #EF4444;
            }
        }
    }
}

// 扫码发货按钮
.scan-deliver-section {
    padding: 24rpx;
    background: #FFFFFF;

    .scan-deliver-btn {
        background: #2563EB;
        border-radius: 12rpx;
        padding: 20rpx;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12rpx;
        box-shadow: 0 4rpx 12rpx rgba(37, 99, 235, 0.2);
        transition: all 0.2s ease;

        &:active {
            transform: translateY(1rpx);
            box-shadow: 0 2rpx 8rpx rgba(37, 99, 235, 0.3);
        }

        .scan-text {
            color: #FFFFFF;
            font-size: 28rpx;
            font-weight: 600;
        }
    }
}

// 流转单列表
.transfer-list {
    padding: 24rpx;
}

// 流转单卡片
.transfer-card {
    background: #FFFFFF;
    border-radius: 12rpx;
    margin-bottom: 16rpx;
    border: 1px solid #E5E7EB;
    overflow: hidden;
    transition: all 0.2s ease;

    &:active {
        transform: translateY(1rpx);
        box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1);
    }

    &.completed {
        opacity: 0.7;
        background: #F9FAFB;
    }

    .card-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 20rpx 24rpx;
        border-bottom: 1px solid #F3F4F6;
        background: #FAFBFC;

        .status-badge {
            font-size: 22rpx;
            font-weight: 600;
            padding: 6rpx 12rpx;
            border-radius: 12rpx;

            &.pending {
                background: #FEF3C7;
                color: #D97706;
            }

            &.in_transit {
                background: #DBEAFE;
                color: #2563EB;
            }

            &.completed {
                background: #D1FAE5;
                color: #059669;
            }

            &.cancelled {
                background: #FEE2E2;
                color: #DC2626;
            }
        }

        .order-number {
            font-size: 24rpx;
            color: #6B7280;
            font-family: monospace;
        }
    }

    .card-content {
        padding: 24rpx;

        .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16rpx;

            .info-item {
                display: flex;
                flex-direction: column;
                gap: 4rpx;

                .info-label {
                    font-size: 22rpx;
                    color: #9CA3AF;
                    font-weight: 500;
                }

                .info-value {
                    font-size: 26rpx;
                    color: #374151;
                    font-weight: 500;

                    &.phone {
                        color: #2563EB;
                        text-decoration: underline;
                    }
                }
            }
        }
    }

    .card-footer {
        padding: 20rpx 24rpx;
        border-top: 1px solid #F3F4F6;
        display: flex;
        justify-content: flex-end;
        gap: 12rpx;
        background: #FAFBFC;
        align-items: center;
    }
}

.code {
    font-family: monospace;
    background: #F3F4F6;
    padding: 4rpx 8rpx;
    border-radius: 6rpx;
    color: #2563EB;
    word-break: break-all;
    cursor: pointer;

    &:active {
        background: #EFF6FF;
        color: #1D4ED8;
    }
}

// 统一按钮样式
.btn {
    border-radius: 8rpx;
    font-size: 24rpx;
    font-weight: 500;
    border: none;
    transition: all 0.2s ease;
    min-width: 120rpx;
    text-align: center;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6rpx;

    &.btn-outline {
        background: #FFFFFF;
        color: #6B7280;
        border: 1px solid #D1D5DB;

        &:active {
            background: #F9FAFB;
            border-color: #9CA3AF;
        }
    }

    &.btn-danger {
        background: #DC2626;
        color: #FFFFFF;

        &:active {
            background: #B91C1C;
        }
    }
}

// 空状态
.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 80rpx 0;

    .empty-text {
        font-size: 28rpx;
        color: #9CA3AF;
        margin-top: 16rpx;
    }
}

wx-button {
    margin: 0 !important;
}

// 筛选弹窗
.filter-modal {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;

    .filter-content {
        background: #FFFFFF;
        border-radius: 16rpx;
        padding: 32rpx;
        width: 90%;
        max-width: 640rpx;
        max-height: 80vh;
        overflow-y: auto;

        .filter-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 32rpx;

            .filter-title {
                font-size: 32rpx;
                font-weight: 600;
                color: #111827;
            }

            .close-btn {
                width: 40rpx;
                height: 40rpx;
                border-radius: 50%;
                background: #F3F4F6;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
                flex-shrink: 0;

                &:active {
                    background: #E5E7EB;
                }
            }
        }

        .filter-body {
            margin-bottom: 32rpx;

            .filter-group {
                margin-bottom: 32rpx;

                .filter-label {
                    font-size: 28rpx;
                    color: #374151;
                    font-weight: 600;
                    margin-bottom: 16rpx;
                    display: block;
                }

                .date-range {
                    display: flex;
                    flex-direction: column;
                    gap: 20rpx;

                    .date-item {
                        flex: 1;

                        .date-label {
                            font-size: 24rpx;
                            color: #6B7280;
                            font-weight: 500;
                            margin-bottom: 8rpx;
                            display: block;
                        }

                        .date-picker {
                            display: flex;
                            align-items: center;
                            justify-content: space-between;
                            padding: 16rpx 20rpx;
                            border: 1px solid #E5E7EB;
                            border-radius: 12rpx;
                            background: #F9FAFB;
                            transition: all 0.2s ease;

                            &:active {
                                border-color: #2563EB;
                                background: #EFF6FF;
                            }

                            .date-text {
                                font-size: 28rpx;
                                color: #374151;
                                font-weight: 500;
                            }
                        }
                    }
                }

                .status-options {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 12rpx;

                    .status-option {
                        padding: 16rpx 24rpx;
                        border-radius: 12rpx;
                        background: #F3F4F6;
                        border: 1px solid #E5E7EB;
                        transition: all 0.2s ease;

                        &:active {
                            transform: scale(0.95);
                        }

                        &.active {
                            background: #2563EB;
                            border-color: #2563EB;

                            .status-text {
                                color: #FFFFFF;
                            }
                        }

                        .status-text {
                            font-size: 26rpx;
                            font-weight: 500;
                            color: #374151;
                        }
                    }
                }
            }
        }

        .filter-footer {
            display: flex;
            justify-content: flex-end;
            gap: 16rpx;

            .btn {
                min-width: 140rpx;
                padding: 16rpx 24rpx;
            }
        }
    }
}
</style>

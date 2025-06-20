<template>
    <cl-page>
        <view class="work-page">
            <!-- 顶部导航栏 -->
            <view class="header">
                <view class="header-title">工作台</view>
            </view>

            <!-- 用户身份信息卡片 -->
            <view class="user-info-card">
                <view class="user-avatar">
                    <image v-if="user.info?.headImg || user.info?.admin?.headImg"
                        :src="user.info?.admin?.headImg || user.info?.headImg" class="avatar-img"></image>
                    <uni-icons v-else type="person-filled" size="24" color="#2563EB"></uni-icons>
                </view>
                <view class="user-info">
                    <view class="user-name">{{ user.info?.admin?.name || user.info?.name || user.info?.nickName ||
                        '未知用户' }}</view>
                    <view class="user-meta">
                        <text class="role-text">{{ user.info?.admin?.roleName || user.info?.roleName || '未知角色' }}</text>
                        <text class="separator">·</text>
                        <text class="dealer-text">{{ user.info?.admin?.dealerName || user.info?.dealerName || '未知经销商'
                        }}</text> <text class="separator">·</text><text class="dealer-text">邀请码：{{
                                user.info?.admin?.dealer?.registerCode || user.info?.dealerCode || '未知注册码'
                            }}</text>
                    </view>
                </view>
                <view class="status-indicator">
                    <view class="status-dot"></view>
                </view>
            </view>

            <!-- 功能标签切换 -->
            <view class="function-tabs">
                <view class="tab-item" :class="{ active: activeTab === 'receive' }" @click="switchTab('receive')">
                    <view class="tab-content">
                        <uni-icons type="download" size="24"
                            :color="activeTab === 'receive' ? '#2563EB' : '#9CA3AF'"></uni-icons>
                        <text class="tab-text">收货</text>
                        <view class="tab-badge" v-if="receiveCount > 0">{{ receiveCount }}</view>
                    </view>
                </view>
                <view class="tab-item" :class="{ active: activeTab === 'deliver' }" @click="switchTab('deliver')">
                    <view class="tab-content">
                        <uni-icons type="upload" size="24"
                            :color="activeTab === 'deliver' ? '#2563EB' : '#9CA3AF'"></uni-icons>
                        <text class="tab-text">发货</text>
                        <view class="tab-badge" v-if="deliverCount > 0">{{ deliverCount }}</view>
                    </view>
                </view>
            </view>

            <!-- 发货模式下的扫码发货按钮 -->
            <view v-if="activeTab === 'deliver'" class="scan-deliver-section">
                <view class="scan-deliver-btn" @click="goToScanDeliver">
                    <uni-icons type="scan" size="20" color="#fff"></uni-icons>
                    <text class="scan-text">扫码发货</text>
                </view>
            </view>

            <!-- 流转单列表 -->
            <view class="transfer-list">
                <!-- 收货模式 -->
                <template v-if="activeTab === 'receive'">
                    <view v-for="(item, index) in list" :key="index" class="transfer-card"
                        :class="{ 'completed': item.status === 'completed' }">
                        <view class="card-header">
                            <view class="status-badge" :class="getStatusClass(item.status)">
                                {{ getStatusText(item.status) }}
                            </view>
                            <text class="order-number code" @click="copyOrderNumber(item.transferOrderNumber)">{{
                                item.transferOrderNumber }}</text>
                        </view>
                        <view class="card-content">
                            <view class="info-grid">
                                <view class="info-item">
                                    <text class="info-label">创建时间</text>
                                    <text class="info-value">{{ item.createTime }}</text>
                                </view>
                                <view class="info-item">
                                    <text class="info-label">来源</text>
                                    <text class="info-value">{{ item.fromDealerName }}</text>
                                </view>
                                <view class="info-item">
                                    <text class="info-label">经办人</text>
                                    <text class="info-value">{{ item.senderName }}</text>
                                </view>
                                <view class="info-item">
                                    <text class="info-label">联系电话</text>
                                    <text class="info-value phone">{{ item.senderPhone }}</text>
                                </view>
                            </view>
                        </view>
                        <view class="card-footer">
                            <!-- 根据状态显示不同的按钮 -->
                            <button v-if="item.status === 0" class="btn btn-primary" @click="goToDetail(item)">
                                <uni-icons type="right" size="16" color="#fff"></uni-icons>
                                <text>去处理</text>
                            </button>
                            <button v-else class="btn btn-outline" @click="goToDetail(item)">
                                <uni-icons type="eye" size="16" color="#6B7280"></uni-icons>
                                <text>查看详情</text>
                            </button>
                        </view>
                    </view>
                </template>

                <!-- 发货模式 -->
                <template v-if="activeTab === 'deliver'">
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
                </template>

                <!-- 空状态 -->
                <view v-if="list.length === 0" class="empty-state">
                    <uni-icons type="inbox" size="80" color="#D1D5DB"></uni-icons>
                    <text class="empty-text">
                        {{ activeTab === 'receive' ? '暂无收货流转单' : '暂无发货流转单' }}
                    </text>
                </view>
            </view>

        </view>
        <tabbar />
    </cl-page>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted } from 'vue';
import { usePager, service } from "/@/cool";
import { useUserStore } from '/@/cool/store/user';
import Tabbar from "./components/tabbar.vue";
import { clamp } from 'lodash-es';
import { onLoad, onShow } from '@dcloudio/uni-app';
const { onRefresh, list } = usePager();
const user = useUserStore();

// 当前激活的标签
const activeTab = ref('receive');

// 数据统计
const receiveCount = ref(0);
const deliverCount = ref(0);

function refresh(params?: any) {
    const { data, next } = onRefresh(params);
    next(service.inventory.transfer.page({
        ...data,
        toDealerId: activeTab.value === 'receive' ? user.info?.dealerId : null,
        fromDealerId: activeTab.value === 'deliver' ? user.info?.dealerId : null,
    }));
}
// 收货流转单列表


// 切换标签
const switchTab = (tab: string) => {
    activeTab.value = tab;
    if (tab === 'receive') {
        refresh({
            toDealerId: user.info?.dealerId,
            fromDealerId: null,
        });
    } else {
        refresh({
            fromDealerId: user.info?.dealerId,
            toDealerId: null,
        });
    }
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

// 扫码功能
const scanCode = () => {
    uni.scanCode({
        success: (res) => {
            console.log('扫码结果:', res.result);
            // 处理扫码结果
        }
    });
};

// 扫码发货
const goToScanDeliver = () => {
    uni.navigateTo({
        url: '/pages/transfer/outBound'
    });
};

// 查看收货详情
const goToDetail = (item: any) => {
    uni.navigateTo({
        url: `/pages/transfer/detail?id=${item.id}`
    });
};

// 查看发货详情
const goToDeliverDetail = (item: any) => {
    uni.navigateTo({
        url: `/pages/transfer/outBound?id=${item.id}&orderNumber=${item.orderNumber}`
    });
};

// 确认收货
const confirmReceive = (item: any) => {
    uni.showModal({
        title: '确认收货',
        content: `确定要确认收货流转单 ${item.transferOrderNumber} 吗？`,
        success: (res) => {
            if (res.confirm) {
                // 更新状态
                item.status = 'completed';
                receiveCount.value--;
                uni.showToast({
                    title: '收货成功',
                    icon: 'success'
                });
            }
        }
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
                // 更新状态
                await service.inventory.transfer.revokeOutBound({
                    transferId: item.id,
                });

                uni.showToast({
                    title: '撤回成功',
                    icon: 'success'
                });
                refresh();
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

// 显示用户详细信息
const showUserInfo = () => {
    const userInfo = user.info;
    const admin = userInfo?.admin;
    const content = [
        `姓名：${admin?.name || userInfo?.name || userInfo?.nickName || '未知'}`,
        `手机：${admin?.phone || userInfo?.phone || '未绑定'}`,
        `角色：${admin?.roleName || userInfo?.roleName || '未知'}`,
        `经销商：${admin?.dealerName || userInfo?.dealerName || '未知'}`,
        `注册码：${admin?.dealer?.registerCode || userInfo?.dealerCode || '未知'}`,
        `账号：${admin?.username || userInfo?.username || '未知'}`,
        `状态：在线`
    ].join('\n');

    uni.showModal({
        title: '用户身份信息',
        content: content,
        showCancel: false,
        confirmText: '确定'
    });
};

onShow(() => {
    // 页面初始化
    console.log('工作台页面加载');
    refresh();
});

onLoad(() => {
    //若用户没有绑定管理员账号，则跳转到登录页面
    if (!user.info?.adminId) {
        uni.navigateTo({
            url: '/pages/user/noPerm'
        });
    }
});
</script>

<style lang="scss" scoped>
.work-page {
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

    .header-title {
        font-size: 32rpx;
        font-weight: 600;
        color: #111827;
    }
}

// 用户信息卡片
.user-info-card {
    background: #FFFFFF;
    margin: 24rpx;
    padding: 16rpx 20rpx;
    border-radius: 12rpx;
    border: 1px solid #E5E7EB;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.05);
    display: flex;
    align-items: center;
    gap: 16rpx;

    .user-avatar {
        width: 60rpx;
        height: 60rpx;
        border-radius: 50%;
        background: #EFF6FF;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        overflow: hidden;

        .avatar-img {
            width: 100%;
            height: 100%;
            border-radius: 50%;
            object-fit: cover;
        }
    }

    .user-info {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 4rpx;
        padding: 10rpx;

        .user-name {
            font-size: 26rpx;
            font-weight: 600;
            color: #1F2937;
            line-height: 1.2;
        }

        .user-meta {
            display: flex;
            align-items: center;
            gap: 8rpx;
            font-size: 20rpx;
            color: #6B7280;

            .role-text {
                background: #F3F4F6;
                color: #6B7280;
                padding: 2rpx 8rpx;
                border-radius: 6rpx;
                font-size: 18rpx;
            }

            .separator {
                color: #D1D5DB;
                font-weight: bold;
            }

            .dealer-text {
                color: #9CA3AF;
                font-size: 18rpx;
            }
        }
    }

    .status-indicator {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        .status-dot {
            width: 10rpx;
            height: 10rpx;
            border-radius: 50%;
            background: #059669;
            animation: pulse 2s infinite;
        }
    }

    @keyframes pulse {

        0%,
        100% {
            opacity: 1;
        }

        50% {
            opacity: 0.5;
        }
    }
}

// 功能标签
.function-tabs {
    display: flex;
    padding: 24rpx;
    gap: 16rpx;
    background: #FFFFFF;
    border-bottom: 1px solid #E5E7EB;

    .tab-item {
        flex: 1;
        transition: all 0.3s ease;

        .tab-content {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8rpx;
            padding: 20rpx 16rpx;
            border-radius: 12rpx;
            background: #F9FAFB;
            border: 2px solid transparent;
            position: relative;
        }

        &.active .tab-content {
            background: #EFF6FF;
            border-color: #DBEAFE;
        }

        .tab-text {
            font-size: 24rpx;
            color: #6B7280;
            font-weight: 500;
        }

        &.active .tab-text {
            color: #2563EB;
            font-weight: 600;
        }

        .tab-badge {
            position: absolute;
            top: 8rpx;
            right: 8rpx;
            background: #EF4444;
            color: #FFFFFF;
            font-size: 18rpx;
            font-weight: 600;
            width: 28rpx;
            height: 28rpx;
            border-radius: 14rpx;
            display: flex;
            align-items: center;
            justify-content: center;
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
        justify-content: flex-end !important;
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
    position: relative;

    &:active {
        background: #EFF6FF;
        color: #1D4ED8;
    }

}

// 统一按钮样式
.btn {
    // padding: 12rpx 20rpx;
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

    &.btn-primary {
        background: #2563EB;
        color: #FFFFFF;
        box-shadow: 0 2rpx 8rpx rgba(37, 99, 235, 0.3);
        font-weight: 600;

        &:active {
            background: #1D4ED8;
            transform: translateY(1rpx);
            box-shadow: 0 1rpx 4rpx rgba(37, 99, 235, 0.4);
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
</style>

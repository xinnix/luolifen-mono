<template>
    <cl-page>
        <view class="datapanel-page">
            <!-- 顶部导航栏 -->
            <view class="header">
                <view class="header-title">数据面板</view>
                <view class="header-actions">
                    <view class="date-selector" @click="showDatePicker">
                        <image src="/static/icons/calendar.png" class="icon" />
                        <text class="date-text">{{ currentDateText }}</text>
                    </view>
                    <view class="refresh-btn" @click="refreshData">
                        <image src="/static/icons/refresh.png" class="icon" />
                    </view>
                </view>
            </view>

            <!-- 核心指标卡片 -->
            <view class="metrics-section">
                <view class="section-title">
                    <image src="/static/icons/chart.png" class="title-icon" />
                    <text>核心指标</text>
                </view>
                <view class="metrics-grid">
                    <view class="metric-card inbound">
                        <view class="metric-header">
                            <image src="/static/icons/arrow-down.png" class="metric-icon" />
                            <text class="metric-title">今日进货</text>
                        </view>
                        <view class="metric-value">{{ metrics.todayInbound }}</view>
                        <view class="metric-unit">件</view>
                        <view class="metric-trend positive">
                            <image src="/static/icons/trend-up.png" class="trend-icon" />
                            <text>+12.5%</text>
                        </view>
                    </view>

                    <view class="metric-card outbound">
                        <view class="metric-header">
                            <image src="/static/icons/arrow-up.png" class="metric-icon" />
                            <text class="metric-title">今日出货</text>
                        </view>
                        <view class="metric-value">{{ metrics.todayOutbound }}</view>
                        <view class="metric-unit">件</view>
                        <view class="metric-trend negative">
                            <image src="/static/icons/trend-down.png" class="trend-icon" />
                            <text>-3.2%</text>
                        </view>
                    </view>

                    <view class="metric-card inventory">
                        <view class="metric-header">
                            <image src="/static/icons/warehouse.png" class="metric-icon" />
                            <text class="metric-title">当前库存</text>
                        </view>
                        <view class="metric-value">{{ metrics.currentStock }}</view>
                        <view class="metric-unit">件</view>
                        <view class="metric-trend stable">
                            <image src="/static/icons/trend-stable.png" class="trend-icon" />
                            <text>持平</text>
                        </view>
                    </view>

                    <view class="metric-card turnover">
                        <view class="metric-header">
                            <image src="/static/icons/cycle.png" class="metric-icon" />
                            <text class="metric-title">动销率</text>
                        </view>
                        <view class="metric-value">{{ metrics.turnoverRate }}%</view>
                        <view class="metric-unit">本月</view>
                        <view class="metric-trend positive">
                            <image src="/static/icons/trend-up.png" class="trend-icon" />
                            <text>+5.8%</text>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 趋势图表 -->
            <view class="chart-section">
                <view class="section-title">
                    <image src="/static/icons/line-chart.png" class="title-icon" />
                    <text>进出货趋势</text>
                </view>
                <view class="chart-container">
                    <view class="chart-header">
                        <view class="chart-tabs">
                            <view class="tab-item" :class="{ active: chartPeriod === '7d' }"
                                @click="switchChartPeriod('7d')">
                                7天
                            </view>
                            <view class="tab-item" :class="{ active: chartPeriod === '30d' }"
                                @click="switchChartPeriod('30d')">
                                30天
                            </view>
                            <view class="tab-item" :class="{ active: chartPeriod === '90d' }"
                                @click="switchChartPeriod('90d')">
                                90天
                            </view>
                        </view>
                    </view>
                    <view class="chart-content">
                        <!-- 这里可以集成图表组件，暂时用简单的条形图表示 -->
                        <view class="simple-chart">
                            <view v-for="(item, index) in chartData" :key="index" class="chart-bar">
                                <view class="bar-group">
                                    <view class="bar inbound-bar" :style="{ height: item.inbound + '%' }"></view>
                                    <view class="bar outbound-bar" :style="{ height: item.outbound + '%' }"></view>
                                </view>
                                <text class="bar-label">{{ item.date }}</text>
                            </view>
                        </view>
                        <view class="chart-legend">
                            <view class="legend-item">
                                <view class="legend-color inbound"></view>
                                <text>进货</text>
                            </view>
                            <view class="legend-item">
                                <view class="legend-color outbound"></view>
                                <text>出货</text>
                            </view>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 库存分析 -->
            <view class="inventory-section">
                <view class="section-title">
                    <image src="/static/icons/box.png" class="title-icon" />
                    <text>库存分析</text>
                </view>
                <view class="inventory-cards">
                    <view class="inventory-card">
                        <view class="card-header">
                            <text class="card-title">库存预警</text>
                            <view class="warning-badge">{{ inventoryWarning.count }}</view>
                        </view>
                        <view class="warning-list">
                            <view v-for="item in inventoryWarning.items" :key="item.id" class="warning-item">
                                <view class="warning-level" :class="item.level"></view>
                                <text class="product-name">{{ item.productName }}</text>
                                <text class="stock-count">剩余{{ item.stock }}件</text>
                            </view>
                        </view>
                    </view>

                    <view class="inventory-card">
                        <view class="card-header">
                            <text class="card-title">热销商品</text>
                            <view class="hot-badge">TOP 5</view>
                        </view>
                        <view class="hot-products-list">
                            <view v-for="(item, index) in hotProducts" :key="item.id" class="hot-product-item">
                                <view class="rank-number">{{ index + 1 }}</view>
                                <text class="product-name">{{ item.productName }}</text>
                                <text class="sales-count">{{ item.salesCount }}件</text>
                            </view>
                        </view>
                    </view>
                </view>
            </view>

            <!-- 业务统计 -->
            <view class="business-section">
                <view class="section-title">
                    <image src="/static/icons/statistics.png" class="title-icon" />
                    <text>业务统计</text>
                </view>
                <view class="business-grid">
                    <view class="business-card">
                        <view class="business-header">
                            <image src="/static/icons/truck.png" class="business-icon" />
                            <text class="business-title">流转单</text>
                        </view>
                        <view class="business-stats">
                            <view class="stat-item">
                                <text class="stat-label">待处理</text>
                                <text class="stat-value pending">{{ businessStats.transfers.pending }}</text>
                            </view>
                            <view class="stat-item">
                                <text class="stat-label">已完成</text>
                                <text class="stat-value completed">{{ businessStats.transfers.completed }}</text>
                            </view>
                        </view>
                    </view>

                    <view class="business-card">
                        <view class="business-header">
                            <image src="/static/icons/qr-scan.png" class="business-icon" />
                            <text class="business-title">扫码记录</text>
                        </view>
                        <view class="business-stats">
                            <view class="stat-item">
                                <text class="stat-label">今日扫码</text>
                                <text class="stat-value">{{ businessStats.scans.today }}</text>
                            </view>
                            <view class="stat-item">
                                <text class="stat-label">本月扫码</text>
                                <text class="stat-value">{{ businessStats.scans.month }}</text>
                            </view>
                        </view>
                    </view>

                    <view class="business-card">
                        <view class="business-header">
                            <image src="/static/icons/alert.png" class="business-icon" />
                            <text class="business-title">异常处理</text>
                        </view>
                        <view class="business-stats">
                            <view class="stat-item">
                                <text class="stat-label">待处理</text>
                                <text class="stat-value warning">{{ businessStats.exceptions.pending }}</text>
                            </view>
                            <view class="stat-item">
                                <text class="stat-label">已解决</text>
                                <text class="stat-value success">{{ businessStats.exceptions.resolved }}</text>
                            </view>
                        </view>
                    </view>
                </view>
            </view>
        </view>
        <tabbar />
    </cl-page>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted } from 'vue';
import Tabbar from "../index/components/tabbar.vue";
// 当前日期选择
const currentDate = ref(new Date());
const chartPeriod = ref('7d');

// 核心指标数据
const metrics = ref({
    todayInbound: 1248,      // 今日进货
    todayOutbound: 956,      // 今日出货
    currentStock: 15680,     // 当前库存
    turnoverRate: 78.5       // 动销率
});

// 图表数据
const chartData = ref([
    { date: '10-01', inbound: 85, outbound: 72 },
    { date: '10-02', inbound: 92, outbound: 68 },
    { date: '10-03', inbound: 78, outbound: 85 },
    { date: '10-04', inbound: 95, outbound: 90 },
    { date: '10-05', inbound: 88, outbound: 76 },
    { date: '10-06', inbound: 82, outbound: 88 },
    { date: '10-07', inbound: 90, outbound: 82 }
]);

// 库存预警数据
const inventoryWarning = ref({
    count: 3,
    items: [
        { id: 1, productName: '嘉若林精装礼盒', stock: 12, level: 'critical' },
        { id: 2, productName: '经典装茶叶', stock: 25, level: 'warning' },
        { id: 3, productName: '特级龙井', stock: 8, level: 'critical' }
    ]
});

// 热销商品数据
const hotProducts = ref([
    { id: 1, productName: '嘉若林经典装', salesCount: 256 },
    { id: 2, productName: '精装礼盒套装', salesCount: 198 },
    { id: 3, productName: '特级龙井茶叶', salesCount: 165 },
    { id: 4, productName: '普洱茶饼', salesCount: 142 },
    { id: 5, productName: '铁观音礼盒', salesCount: 128 }
]);

// 业务统计数据
const businessStats = ref({
    transfers: {
        pending: 5,
        completed: 28
    },
    scans: {
        today: 342,
        month: 8756
    },
    exceptions: {
        pending: 2,
        resolved: 15
    }
});

// 当前日期文本
const currentDateText = computed(() => {
    const date = currentDate.value;
    return `${date.getMonth() + 1}月${date.getDate()}日`;
});

// 切换图表周期
const switchChartPeriod = (period: string) => {
    chartPeriod.value = period;
    // 这里可以重新加载对应周期的数据
    loadChartData(period);
};

// 加载图表数据
const loadChartData = (period: string) => {
    // 根据周期加载不同的数据
    console.log('加载图表数据:', period);
};

// 显示日期选择器
const showDatePicker = () => {
    uni.showActionSheet({
        itemList: ['今天', '昨天', '本周', '本月'],
        success: (res) => {
            console.log('选择日期:', res.tapIndex);
        }
    });
};

// 刷新数据
const refreshData = () => {
    uni.showLoading({
        title: '刷新中...'
    });

    setTimeout(() => {
        uni.hideLoading();
        uni.showToast({
            title: '刷新成功',
            icon: 'success'
        });
    }, 1000);
};

onMounted(() => {
    console.log('数据面板页面加载');
});
</script>

<style lang="scss" scoped>
.datapanel-page {
    padding-top: 100rpx;
    min-height: 100vh;
    background: linear-gradient(180deg, #F8FAFE 0%, #F0F4F8 50%, #E8F0FE 100%);
    padding-bottom: 120rpx;
}

// 顶部导航栏
.header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20rpx 32rpx;
    background: transparent;

    .header-title {
        font-size: 36rpx;
        font-weight: bold;
        color: #1A202C;
    }

    .header-actions {
        display: flex;
        align-items: center;
        gap: 16rpx;

        .date-selector {
            display: flex;
            align-items: center;
            gap: 8rpx;
            background: white;
            padding: 12rpx 16rpx;
            border-radius: 20rpx;
            box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.1);

            .icon {
                width: 24rpx;
                height: 24rpx;
            }

            .date-text {
                font-size: 24rpx;
                color: #4A5568;
            }
        }

        .refresh-btn {
            width: 48rpx;
            height: 48rpx;
            background: white;
            border-radius: 24rpx;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.1);

            .icon {
                width: 24rpx;
                height: 24rpx;
            }
        }
    }
}

// 通用区域标题
.section-title {
    display: flex;
    align-items: center;
    gap: 12rpx;
    margin-bottom: 24rpx;
    padding: 0 32rpx;

    .title-icon {
        width: 32rpx;
        height: 32rpx;
    }

    text {
        font-size: 32rpx;
        font-weight: bold;
        color: #2D3748;
    }
}

// 核心指标区域
.metrics-section {
    margin-bottom: 40rpx;

    .metrics-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 24rpx;
        padding: 0 32rpx;

        .metric-card {
            background: white;
            border-radius: 20rpx;
            padding: 32rpx;
            box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.08);
            position: relative;
            overflow: hidden;

            &::before {
                content: '';
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                height: 6rpx;
            }

            &.inbound::before {
                background: linear-gradient(90deg, #4299E1, #63B3ED);
            }

            &.outbound::before {
                background: linear-gradient(90deg, #F56565, #FC8181);
            }

            &.inventory::before {
                background: linear-gradient(90deg, #48BB78, #68D391);
            }

            &.turnover::before {
                background: linear-gradient(90deg, #ED8936, #F6AD55);
            }

            .metric-header {
                display: flex;
                align-items: center;
                gap: 12rpx;
                margin-bottom: 16rpx;

                .metric-icon {
                    width: 32rpx;
                    height: 32rpx;
                }

                .metric-title {
                    font-size: 26rpx;
                    color: #718096;
                }
            }

            .metric-value {
                font-size: 48rpx;
                font-weight: bold;
                color: #1A202C;
                line-height: 1;
            }

            .metric-unit {
                font-size: 20rpx;
                color: #A0AEC0;
                margin-bottom: 12rpx;
            }

            .metric-trend {
                display: flex;
                align-items: center;
                gap: 6rpx;

                .trend-icon {
                    width: 20rpx;
                    height: 20rpx;
                }

                text {
                    font-size: 22rpx;
                    font-weight: 600;
                }

                &.positive text {
                    color: #38A169;
                }

                &.negative text {
                    color: #E53E3E;
                }

                &.stable text {
                    color: #718096;
                }
            }
        }
    }
}

// 图表区域
.chart-section {
    margin-bottom: 40rpx;

    .chart-container {
        background: white;
        margin: 0 32rpx;
        border-radius: 20rpx;
        padding: 32rpx;
        box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.08);

        .chart-header {
            margin-bottom: 32rpx;

            .chart-tabs {
                display: flex;
                background: #F7FAFC;
                border-radius: 12rpx;
                padding: 6rpx;

                .tab-item {
                    flex: 1;
                    text-align: center;
                    padding: 12rpx;
                    font-size: 26rpx;
                    color: #718096;
                    border-radius: 8rpx;
                    transition: all 0.3s ease;

                    &.active {
                        background: white;
                        color: #4299E1;
                        font-weight: 600;
                        box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.1);
                    }
                }
            }
        }

        .chart-content {
            .simple-chart {
                display: flex;
                align-items: end;
                justify-content: space-between;
                height: 200rpx;
                margin-bottom: 24rpx;
                padding: 0 16rpx;

                .chart-bar {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 12rpx;

                    .bar-group {
                        display: flex;
                        align-items: end;
                        gap: 4rpx;
                        height: 160rpx;

                        .bar {
                            width: 16rpx;
                            border-radius: 8rpx 8rpx 0 0;
                            transition: all 0.3s ease;

                            &.inbound-bar {
                                background: linear-gradient(180deg, #4299E1, #63B3ED);
                            }

                            &.outbound-bar {
                                background: linear-gradient(180deg, #F56565, #FC8181);
                            }
                        }
                    }

                    .bar-label {
                        font-size: 20rpx;
                        color: #A0AEC0;
                    }
                }
            }

            .chart-legend {
                display: flex;
                justify-content: center;
                gap: 40rpx;

                .legend-item {
                    display: flex;
                    align-items: center;
                    gap: 8rpx;

                    .legend-color {
                        width: 16rpx;
                        height: 16rpx;
                        border-radius: 8rpx;

                        &.inbound {
                            background: #4299E1;
                        }

                        &.outbound {
                            background: #F56565;
                        }
                    }

                    text {
                        font-size: 24rpx;
                        color: #718096;
                    }
                }
            }
        }
    }
}

// 库存分析区域
.inventory-section {
    margin-bottom: 40rpx;

    .inventory-cards {
        display: flex;
        flex-direction: column;
        gap: 24rpx;
        padding: 0 32rpx;

        .inventory-card {
            background: white;
            border-radius: 20rpx;
            padding: 32rpx;
            box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.08);

            .card-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 24rpx;

                .card-title {
                    font-size: 28rpx;
                    font-weight: 600;
                    color: #2D3748;
                }

                .warning-badge {
                    background: #FED7D7;
                    color: #C53030;
                    font-size: 20rpx;
                    font-weight: 600;
                    padding: 6rpx 12rpx;
                    border-radius: 12rpx;
                }

                .hot-badge {
                    background: #FBD38D;
                    color: #C05621;
                    font-size: 20rpx;
                    font-weight: 600;
                    padding: 6rpx 12rpx;
                    border-radius: 12rpx;
                }
            }

            .warning-list {
                .warning-item {
                    display: flex;
                    align-items: center;
                    gap: 16rpx;
                    padding: 16rpx 0;
                    border-bottom: 1px solid #F7FAFC;

                    &:last-child {
                        border-bottom: none;
                    }

                    .warning-level {
                        width: 12rpx;
                        height: 12rpx;
                        border-radius: 50%;

                        &.critical {
                            background: #E53E3E;
                        }

                        &.warning {
                            background: #D69E2E;
                        }
                    }

                    .product-name {
                        flex: 1;
                        font-size: 26rpx;
                        color: #2D3748;
                    }

                    .stock-count {
                        font-size: 24rpx;
                        color: #718096;
                    }
                }
            }

            .hot-products-list {
                .hot-product-item {
                    display: flex;
                    align-items: center;
                    gap: 16rpx;
                    padding: 16rpx 0;
                    border-bottom: 1px solid #F7FAFC;

                    &:last-child {
                        border-bottom: none;
                    }

                    .rank-number {
                        width: 40rpx;
                        height: 40rpx;
                        background: #4299E1;
                        color: white;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 20rpx;
                        font-weight: 600;
                    }

                    .product-name {
                        flex: 1;
                        font-size: 26rpx;
                        color: #2D3748;
                    }

                    .sales-count {
                        font-size: 24rpx;
                        color: #718096;
                    }
                }
            }
        }
    }
}

// 业务统计区域
.business-section {
    .business-grid {
        display: flex;
        flex-direction: column;
        gap: 24rpx;
        padding: 0 32rpx;

        .business-card {
            background: white;
            border-radius: 20rpx;
            padding: 32rpx;
            box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.08);

            .business-header {
                display: flex;
                align-items: center;
                gap: 16rpx;
                margin-bottom: 24rpx;

                .business-icon {
                    width: 40rpx;
                    height: 40rpx;
                }

                .business-title {
                    font-size: 28rpx;
                    font-weight: 600;
                    color: #2D3748;
                }
            }

            .business-stats {
                display: flex;
                justify-content: space-around;

                .stat-item {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 8rpx;

                    .stat-label {
                        font-size: 24rpx;
                        color: #718096;
                    }

                    .stat-value {
                        font-size: 36rpx;
                        font-weight: bold;

                        &.pending {
                            color: #D69E2E;
                        }

                        &.completed {
                            color: #38A169;
                        }

                        &.warning {
                            color: #E53E3E;
                        }

                        &.success {
                            color: #38A169;
                        }
                    }
                }
            }
        }
    }
}
</style>

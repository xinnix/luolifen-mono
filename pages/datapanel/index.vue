<template>
	<cl-page>
		<view class="inventory-page">
			<!-- 顶部导航栏 -->
			<view class="header">
				<view class="header-title">商品库存</view>
			</view>

			<!-- 搜索框 -->
			<view class="search-container">
				<view class="search-box">
					<uni-icons type="search" size="16" color="#9CA3AF"></uni-icons>
					<input
						v-model="searchQuery"
						placeholder="搜索商品名称或货号"
						class="search-input"
						@input="handleSearch"
					/>
					<view v-if="searchQuery" class="clear-btn" @click="clearSearch">
						<uni-icons type="clear" size="16" color="#9CA3AF"></uni-icons>
					</view>
				</view>
			</view>

			<!-- 库存统计概览 -->
			<view class="stock-summary">
				<view class="summary-card">
					<view class="summary-item">
						<text class="summary-label">商品种类</text>
						<text class="summary-value">{{ stockSummary.productCount }}</text>
					</view>
					<view class="summary-item">
						<text class="summary-label">总库存</text>
						<text class="summary-value">{{ stockSummary.totalStock }}</text>
					</view>
					<view class="summary-item">
						<text class="summary-label">库存价值</text>
						<text class="summary-value value"
							>￥{{ formatPrice(stockSummary.totalValue) }}</text
						>
					</view>
				</view>
			</view>

			<!-- 库存商品列表 -->
			<view class="stock-list-section">
				<view class="section-title">
					<uni-icons type="list" size="16" color="#2563EB"></uni-icons>
					<text>库存明细</text>
				</view>

				<view class="stock-list">
					<view v-if="loading" class="loading-state">
						<uni-icons type="spinner-cycle" size="40" color="#9CA3AF"></uni-icons>
						<text>加载中...</text>
					</view>

					<view v-else-if="filteredStockList.length === 0" class="empty-state">
						<uni-icons type="inbox" size="60" color="#D1D5DB"></uni-icons>
						<text class="empty-text">{{
							searchQuery ? "未找到相关商品" : "暂无库存数据"
						}}</text>
					</view>

					<view v-else class="stock-items">
						<view v-for="item in filteredStockList" :key="item.id" class="stock-item">
							<view class="stock-info">
								<view class="product-header">
									<text class="product-name">{{ item.productName }}</text>
								</view>
								<view class="product-details">
									<text class="product-number"
										>货号: {{ item.catNumber || item.productNo || "-" }}</text
									>
									<text class="brand-name"
										>品牌: {{ item.brandName || "-" }}</text
									>
									<text class="product-value"
										>库存价值: ￥{{
											formatPrice(calculateItemValue(item))
										}}</text
									>
								</view>
							</view>
							<view class="stock-quantity">
								<text class="current-stock">{{ item.currentStockQuantity }}</text>
								<text class="stock-unit">件</text>
							</view>
						</view>

						<!-- 加载更多状态 -->
						<view v-if="hasMore" class="load-more" @click="loadMoreData">
							<view v-if="loadingMore" class="loading-more">
								<uni-icons
									type="spinner-cycle"
									size="20"
									color="#9CA3AF"
								></uni-icons>
								<text>加载中...</text>
							</view>
							<view v-else class="load-more-btn">
								<text>点击加载更多</text>
							</view>
						</view>

						<!-- 没有更多数据的提示 -->
						<view v-else-if="filteredStockList.length > 0" class="no-more-data">
							<text>已加载全部数据（共{{ totalCount }}条）</text>
						</view>
					</view>
				</view>
			</view>
		</view>
		<tabbar />
	</cl-page>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted } from "vue";
import { onPullDownRefresh } from "@dcloudio/uni-app";
import { service } from "/@/cool";
import Tabbar from "../index/components/tabbar.vue";
import { useUserStore } from "/@/cool/store/user";
const user = useUserStore();
// 库存项目类型定义
interface StockItem {
    id?: number;
    productId?: number;
    dealerId: number;
    totalProductionQuantity: number;
    currentStockQuantity: number;
    minimumStockWarningValue: number;
    productName: string;
	productNo?: string;
	catNumber?: string;
	dealerName: string;
	brandName?: string;
	price?: number; // 产品单价（分）
	createTime?: string;
	updateTime?: string;
}

// 响应式数据
const loading = ref(false);
const loadingMore = ref(false); // 加载更多状态
const hasMore = ref(true); // 是否还有更多数据
const searchQuery = ref("");
const stockList = ref<StockItem[]>([]);
const currentPage = ref(1);
const pageSize = ref(20);
const totalCount = ref(0);

// 库存汇总数据
const stockSummary = ref({
	productCount: 0,
	totalStock: 0,
	totalValue: 0, // 总库存价值（元）
});

// 过滤后的库存列表（现在直接使用stockList，因为搜索在后端处理）
const filteredStockList = computed(() => {
	return stockList.value;
});

// 计算单个商品库存价值
const calculateItemValue = (item: StockItem): number => {
	if (!item.price || !item.currentStockQuantity) {
		return 0;
	}
	// 价格从分转换为元
	return (item.currentStockQuantity * item.price) / 100;
};

// 格式化价格显示
const formatPrice = (price: number): string => {
    if (price === 0) {
        return "0.00";
    }
    return price.toFixed(2);
};

// 将接口返回的数据转换为本地 StockItem 结构，避免可选字段导致类型不兼容
const toStockItem = (e: any): StockItem => {
    const priceValue = typeof e?.price === "number" ? e.price : Number(e?.price);
    return {
        id: typeof e?.id === "number" ? e.id : undefined,
        productId: typeof e?.productId === "number" ? e.productId : undefined,
        dealerId: Number(e?.dealerId) || 0,
        totalProductionQuantity: Number(e?.totalProductionQuantity) || 0,
        currentStockQuantity: Number(e?.currentStockQuantity) || 0,
        minimumStockWarningValue: Number(e?.minimumStockWarningValue) || 0,
        productName: String(e?.productName ?? "-"),
        productNo: e?.productNo,
        catNumber: e?.catNumber,
        dealerName: String(e?.dealerName ?? ""),
        brandName: e?.brandName,
        price: Number.isFinite(priceValue) ? priceValue : undefined,
        createTime: e?.createTime,
        updateTime: e?.updateTime,
    };
};

// 清除搜索
const clearSearch = () => {
	searchQuery.value = "";
	loadStockData(true); // 重新加载数据
};

// 搜索防抖定时器
let searchTimeout: any = null;

// 处理搜索输入
const handleSearch = () => {
	// 清除之前的定时器
	if (searchTimeout) {
		clearTimeout(searchTimeout);
	}

	// 设置500ms防抖
	searchTimeout = setTimeout(() => {
		loadStockData(true); // 重新加载数据
	}, 500);
};

// 刷新数据
const refreshData = async () => {
	uni.showLoading({
		title: "刷新中...",
	});

	try {
		await loadStockData(true);
		uni.showToast({
			title: "刷新成功",
			icon: "success",
		});
	} catch (error) {
		console.error("刷新失败:", error);
		uni.showToast({
			title: "刷新失败",
			icon: "none",
		});
	} finally {
		uni.hideLoading();
	}
};

// 加载库存数据
const loadStockData = async (isRefresh = true) => {
	// 如果是刷新，显示主加载状态；否则显示加载更多状态
	if (isRefresh) {
		loading.value = true;
		currentPage.value = 1;
		stockList.value = [];
	} else {
		loadingMore.value = true;
	}

    try {
        // 直接调用库存API
        const response = await service.inventory.stock.page({
            page: currentPage.value,
            size: pageSize.value,
            dealerId: user.info?.dealerId,
            keyWord: searchQuery.value || undefined, // 搜索参数
        });

        const apiList = (response.list || []) as any[];
        const newData: StockItem[] = apiList.map(toStockItem);
        totalCount.value = response.pagination?.total || 0;

        if (isRefresh) {
            stockList.value = newData;
        } else {
            stockList.value = [...stockList.value, ...newData];
        }

		// 判断是否还有更多数据
		hasMore.value = stockList.value.length < totalCount.value;

		// 计算汇总数据
		if (isRefresh) {
			calculateSummary();
		}
	} catch (error) {
		console.error("加载库存数据失败:", error);
		uni.showToast({
			title: "加载数据失败",
			icon: "none",
		});

		if (isRefresh) {
			stockList.value = [];
			totalCount.value = 0;
		}
	} finally {
		loading.value = false;
		loadingMore.value = false;
	}
};

// 加载更多数据
const loadMoreData = async () => {
	if (loadingMore.value || !hasMore.value) {
		return;
	}

	currentPage.value += 1;
	await loadStockData(false);
};

// 计算汇总数据
const calculateSummary = () => {
	const totalStock = stockList.value.reduce(
		(sum, item) => sum + (item.currentStockQuantity || 0),
		0
	);

	// 计算总库存价值
	const totalValue = stockList.value.reduce((sum, item) => {
		return sum + calculateItemValue(item);
	}, 0);

	stockSummary.value = {
		productCount: stockList.value.length,
		totalStock,
		totalValue,
	};
};

onMounted(() => {
    console.log("库存页面加载");
    loadStockData(true);
});

// 页面下拉刷新钩子
onPullDownRefresh(async () => {
    await refreshData();
    uni.stopPullDownRefresh();
});
</script>

<style lang="scss" scoped>
.inventory-page {
	min-height: 100vh;
	background: #f8fafc;
	padding-bottom: 120rpx;
}

// 顶部导航栏
.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20rpx 32rpx;

	background: #ffffff;
	border-bottom: 1px solid #e5e7eb;

	.header-title {
		font-size: 36rpx;
		font-weight: bold;
		color: #1a202c;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 16rpx;

		.search-btn,
		.refresh-btn {
			width: 48rpx;
			height: 48rpx;
			background: #f7fafc;
			border-radius: 24rpx;
			display: flex;
			align-items: center;
			justify-content: center;
			transition: all 0.2s ease;

			&:active {
				background: #edf2f7;
				transform: scale(0.95);
			}
		}
	}
}

// 搜索容器
.search-container {
	padding: 16rpx 32rpx;
	background: #ffffff;
	border-bottom: 1px solid #e5e7eb;

	.search-box {
		display: flex;
		align-items: center;
		background: #f9fafb;
		border-radius: 12rpx;
		padding: 0 16rpx;
		height: 64rpx;
		border: 1px solid #e5e7eb;

		.search-input {
			flex: 1;
			font-size: 26rpx;
			color: #374151;
			background: transparent;
			border: none;
			outline: none;
			margin-left: 8rpx;

			&::placeholder {
				color: #9ca3af;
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

// 库存汇总
.stock-summary {
	margin: 24rpx 32rpx;

	.summary-card {
		background: #ffffff;
		border-radius: 16rpx;
		padding: 32rpx;
		box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
		display: grid;
		grid-template-columns: 1fr 1fr 1fr;
		gap: 24rpx;

		.summary-item {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 8rpx;

			.summary-label {
				font-size: 24rpx;
				color: #6b7280;
			}

			.summary-value {
				font-size: 36rpx;
				font-weight: bold;
				color: #1f2937;

				&.warning {
					color: #ef4444;
				}

				&.value {
					color: #059669;
					font-size: 32rpx;
				}
			}
		}
	}
}

// 库存列表区域
.stock-list-section {
	margin: 0 32rpx;

	.section-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 24rpx;
		padding: 0 8rpx;

		view:first-child {
			display: flex;
			align-items: center;
			gap: 12rpx;

			text {
				font-size: 28rpx;
				font-weight: 600;
				color: #374151;
			}
		}

		.filter-btn {
			display: flex;
			align-items: center;
			gap: 8rpx;
			padding: 12rpx 16rpx;
			background: #f9fafb;
			border-radius: 20rpx;
			border: 1px solid #e5e7eb;

			text {
				font-size: 24rpx;
				color: #6b7280;
			}
		}
	}

	.stock-list {
		.loading-state {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			padding: 80rpx 0;
			gap: 16rpx;

			text {
				font-size: 26rpx;
				color: #9ca3af;
			}
		}

		.empty-state {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			padding: 80rpx 0;
			gap: 16rpx;

			.empty-text {
				font-size: 26rpx;
				color: #9ca3af;
			}
		}

		.stock-items {
			.stock-item {
				background: #ffffff;
				border-radius: 16rpx;
				padding: 24rpx;
				margin-bottom: 16rpx;
				box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
				display: flex;
				align-items: center;
				justify-content: space-between;
				transition: all 0.2s ease;

				.stock-info {
					flex: 1;

					.product-header {
						margin-bottom: 12rpx;

						.product-name {
							font-size: 28rpx;
							font-weight: 600;
							color: #1f2937;
							line-height: 1.4;
						}
					}

					.product-details {
						display: flex;
						flex-direction: column;
						gap: 6rpx;

						.product-number,
						.brand-name,
						.product-value {
							font-size: 22rpx;
							color: #6b7280;
						}

						.product-number {
							font-family: monospace;
						}

						.product-value {
							color: #059669;
							font-weight: 600;
						}
					}
				}

				.stock-quantity {
					display: flex;
					flex-direction: column;
					align-items: center;
					justify-content: center;
					min-width: 100rpx;
					gap: 4rpx;

					.current-stock {
						font-size: 36rpx;
						font-weight: bold;
						color: #1f2937;
						text-align: center;
					}

					.stock-unit {
						font-size: 20rpx;
						color: #9ca3af;
						text-align: center;
					}
				}
			}
		}

		// 加载更多状态
		.load-more {
			display: flex;
			justify-content: center;
			padding: 32rpx 0;
			margin-top: 16rpx;

			.loading-more {
				display: flex;
				align-items: center;
				gap: 12rpx;
				color: #9ca3af;
				font-size: 24rpx;
			}

			.load-more-btn {
				background: #f9fafb;
				border: 1px solid #e5e7eb;
				border-radius: 20rpx;
				padding: 16rpx 32rpx;
				color: #6b7280;
				font-size: 24rpx;
				transition: all 0.2s ease;

				&:active {
					background: #f3f4f6;
					transform: scale(0.98);
				}
			}
		}

		// 没有更多数据
		.no-more-data {
			display: flex;
			justify-content: center;
			padding: 32rpx 0;
			color: #9ca3af;
			font-size: 22rpx;
		}
	}
}
</style>

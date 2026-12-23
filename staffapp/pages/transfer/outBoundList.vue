<template>
	<cl-page>
		<experience-bar />
		<view class="outbound-page">
			<!-- 顶部固定区域（吸顶） -->
			<view class="page-sticky-header">
				<!-- 搜索区域 -->
				<view class="search-section">
					<view class="search-bar">
						<view class="search-input-wrapper">
							<uni-icons type="search" size="20" color="#9CA3AF"></uni-icons>
							<input
								class="search-input"
								type="text"
								placeholder="搜索转运单号、收货方"
								v-model="searchKeyword"
								@input="onSearchInput"
								@confirm="handleSearch"
							/>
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

					<!-- 状态筛选 -->
					<view class="status-filter-section">
						<view class="status-filter-tabs">
							<view
								v-for="status in statusOptions"
								:key="status.value"
								class="status-tab"
								:class="{ active: selectedStatus === status.value }"
								@click="selectStatus(status.value)"
							>
								<text class="status-tab-text">{{ status.label }}</text>
							</view>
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
			</view>

			<!-- 流转单列表 -->
			<view class="transfer-list">
				<view
					v-for="item in list"
					:key="item.id"
					class="transfer-card"
					:class="{ completed: item.status === 'completed' }"
				>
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
								<text
									class="info-value code"
									@click="copyOrderNumber(item.transferOrderNumber)"
									>{{ item.transferOrderNumber }}</text
								>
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
						<button
							v-if="item.status === 0"
							class="btn btn-danger"
							@click="revertTransfer(item)"
						>
							<uni-icons type="undo" size="16" color="#fff"></uni-icons>
							<text>撤回</text>
						</button>
					</view>
				</view>

				<!-- 空状态 -->
				<view v-if="list.length === 0" class="empty-state">
					<uni-icons type="inbox" size="80" color="#D1D5DB"></uni-icons>
					<text class="empty-text">{{
						searchKeyword || hasActiveFilter ? "没有找到匹配的流转单" : "暂无发货流转单"
					}}</text>
				</view>

				<!-- 底部加载状态 -->
				<view v-if="list.length > 0" class="load-more">
					<text v-if="pager.loading" class="load-more-text">加载中...</text>
					<text v-else-if="pager.finished" class="load-more-text">没有更多了</text>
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
									<picker
										mode="date"
										:value="startDate"
										@change="onStartDateChange"
									>
										<view class="date-picker">
											<text class="date-text">{{
												startDate || "请选择"
											}}</text>
											<uni-icons
												type="calendar"
												size="16"
												color="#9CA3AF"
											></uni-icons>
										</view>
									</picker>
								</view>
								<view class="date-item">
									<text class="date-label">结束日期</text>
									<picker mode="date" :value="endDate" @change="onEndDateChange">
										<view class="date-picker">
											<text class="date-text">{{ endDate || "请选择" }}</text>
											<uni-icons
												type="calendar"
												size="16"
												color="#9CA3AF"
											></uni-icons>
										</view>
									</picker>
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
import ExperienceBar from "/@/components/experience-bar.vue";
import { ref, computed } from "vue";
import { usePager, service } from "/@/cool";
import { useUserStore } from "/@/cool/store/user";
import { onShow } from "@dcloudio/uni-app";

const { pager, onRefresh, list } = usePager();
const user = useUserStore();

// 搜索相关状态
const searchKeyword = ref("");
const showFilter = ref(false);
const startDate = ref("");
const endDate = ref("");
// 默认选择"流转中"状态
const selectedStatus = ref("0");

// 搜索防抖定时器
let searchTimer: any = null;

// 状态选项 - 流转中/已完成/已撤销
const statusOptions = [
	{ label: "全部", value: "" },
	{ label: "流转中", value: "0" },
	{ label: "已完成", value: "1" },
	{ label: "已撤销", value: "3" },
];

// 是否有激活的筛选条件 - 仅检查时间筛选
const hasActiveFilter = computed(() => {
	return startDate.value || endDate.value;
});

function refresh(params?: any) {
	// 上拉翻页（page>1）走追加；其余调用（onShow/搜索/筛选）一律重置回第 1 页并清空列表，
	// 防止翻页后 pager.params 残留的旧页码导致重复追加
	const isLoadMore = Number(params?.page) > 1;
	const { data, next } = onRefresh(
		isLoadMore ? params : { ...params, page: 1 },
		{ clear: !isLoadMore }
	);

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
		queryParams.startTime = startDate.value + " 00:00:00";
	}
	if (endDate.value) {
		queryParams.endTime = endDate.value + " 23:59:59";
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
	searchKeyword.value = "";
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
	refresh(); // 立即刷新数据
};

// 重置筛选 - 仅重置时间筛选，不影响状态筛选
const resetFilter = () => {
	startDate.value = "";
	endDate.value = "";
	// 不重置 selectedStatus，保持用户当前选择的状态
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
		0: "流转中",
		1: "已确认",
		2: "已取消",
		3: "已撤回",
	};
	return statusMap[status] || "未知状态";
};

// 获取状态类
const getStatusClass = (status: string) => {
	const statusMap: Record<string, string> = {
		0: "pending",
		1: "completed",
		2: "cancelled",
		3: "in_transit",
	};
	return statusMap[status] || "pending";
};

// 扫码发货
const goToScanDeliver = () => {
	uni.navigateTo({
		url: "/pages/transfer/outBound",
	});
};

// 查看发货详情
const goToDeliverDetail = (item: any) => {
	uni.navigateTo({
		url: `/pages/transfer/detail?id=${item.id}&source=outbound`,
	});
};

// 撤回流转单
const revertTransfer = (item: any) => {
	uni.showModal({
		title: "撤回流转单",
		content: `确定要撤回流转单 ${item.transferOrderNumber} 吗？撤回后将无法恢复。`,
		confirmColor: "#ff4757",
		success: async (res) => {
			if (res.confirm) {
				try {
					await service.inventory.transfer.revokeOutBound({
						transferId: item.id,
					});

					uni.showToast({
						title: "撤回成功",
						icon: "success",
					});
					refresh();
				} catch (error) {
					uni.showToast({
						title: "撤回失败",
						icon: "none",
					});
				}
			}
		},
	});
};

// 复制转运单号
const copyOrderNumber = (orderNumber: string) => {
	if (!orderNumber) {
		uni.showToast({
			title: "转运单号为空",
			icon: "none",
		});
		return;
	}

	uni.setClipboardData({
		data: orderNumber,
		success: () => {
			uni.showToast({
				title: "复制成功",
				icon: "success",
			});
		},
		fail: () => {
			uni.showToast({
				title: "复制失败",
				icon: "none",
			});
		},
	});
};

// 返回上一页
const goBack = () => {
	uni.navigateBack();
};

onShow(() => {
	// 确保默认状态为流转中
	if (!selectedStatus.value) {
		selectedStatus.value = "0";
	}
	refresh();
});

// 暴露 refresh 给 usePager：onReachBottom 触发的上拉翻页经由组件代理调用页面 refresh
defineExpose({ refresh });
</script>

<style lang="scss" scoped>
.outbound-page {
	min-height: 100vh;
	background: #f8fafc;
}

// 顶部固定区域（吸顶）：搜索 + 状态筛选 + 扫码发货按钮，
// 页面原生滚动时固定在顶部，触底翻页/下拉刷新机制不受影响
.page-sticky-header {
	position: sticky;
	top: 0;
	z-index: 100;
	background: #ffffff;
}

// 顶部导航栏
.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20rpx 24rpx;
	background: #ffffff;
	border-bottom: 1px solid #e5e7eb;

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
	background: #ffffff;
	border-bottom: 1px solid #e5e7eb;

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
			border: 1px solid #e5e7eb;
			border-radius: 12rpx;
			background: #f9fafb;

			.search-input {
				flex: 1;
				font-size: 28rpx;
				color: #374151;
				background: transparent;
				border: none;
				outline: none;

				&::placeholder {
					color: #9ca3af;
				}
			}

			.clear-btn {
				width: 32rpx;
				height: 32rpx;
				border-radius: 50%;
				background: #e5e7eb;
				display: flex;
				align-items: center;
				justify-content: center;
				transition: all 0.2s ease;
				flex-shrink: 0;

				&:active {
					background: #d1d5db;
				}
			}
		}

		.filter-btn {
			display: flex;
			align-items: center;
			gap: 8rpx;
			padding: 16rpx 20rpx;
			border: 1px solid #e5e7eb;
			border-radius: 12rpx;
			background: #f9fafb;
			position: relative;
			transition: all 0.2s ease;

			&:active {
				background: #f3f4f6;
				border-color: #d1d5db;
			}

			.filter-text {
				font-size: 26rpx;
				color: #6b7280;
				font-weight: 500;
			}

			.filter-dot {
				position: absolute;
				top: 8rpx;
				right: 8rpx;
				width: 12rpx;
				height: 12rpx;
				border-radius: 50%;
				background: #ef4444;
			}
		}
	}

	// 状态筛选区域
	.status-filter-section {
		margin-top: 20rpx;

		.status-filter-tabs {
			display: flex;
			gap: 12rpx;
			flex-wrap: wrap;

			.status-tab {
				padding: 12rpx 20rpx;
				border-radius: 20rpx;
				background: #f3f4f6;
				border: 1px solid #e5e7eb;
				transition: all 0.2s ease;
				flex-shrink: 0;

				&:active {
					transform: scale(0.95);
				}

				&.active {
					background: #2563eb;
					border-color: #2563eb;

					.status-tab-text {
						color: #ffffff;
					}
				}

				.status-tab-text {
					font-size: 26rpx;
					font-weight: 500;
					color: #374151;
				}
			}
		}
	}
}

// 扫码发货按钮
.scan-deliver-section {
	padding: 24rpx;
	background: #ffffff;

	.scan-deliver-btn {
		background: #2563eb;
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
			color: #ffffff;
			font-size: 28rpx;
			font-weight: 600;
		}
	}
}

// 流转单列表
.transfer-list {
	padding: 24rpx;
}

// 底部加载状态
.load-more {
	display: flex;
	justify-content: center;
	padding: 24rpx 0;

	.load-more-text {
		font-size: 24rpx;
		color: #9ca3af;
	}
}

// 流转单卡片
.transfer-card {
	background: #ffffff;
	border-radius: 12rpx;
	margin-bottom: 16rpx;
	border: 1px solid #e5e7eb;
	overflow: hidden;
	transition: all 0.2s ease;

	&:active {
		transform: translateY(1rpx);
		box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1);
	}

	&.completed {
		opacity: 0.7;
		background: #f9fafb;
	}

	.card-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 20rpx 24rpx;
		border-bottom: 1px solid #f3f4f6;
		background: #fafbfc;

		.status-badge {
			font-size: 22rpx;
			font-weight: 600;
			padding: 6rpx 12rpx;
			border-radius: 12rpx;

			&.pending {
				background: #fef3c7;
				color: #d97706;
			}

			&.in_transit {
				background: #dbeafe;
				color: #2563eb;
			}

			&.completed {
				background: #d1fae5;
				color: #059669;
			}

			&.cancelled {
				background: #fee2e2;
				color: #dc2626;
			}
		}

		.order-number {
			font-size: 24rpx;
			color: #6b7280;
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
					color: #9ca3af;
					font-weight: 500;
				}

				.info-value {
					font-size: 26rpx;
					color: #374151;
					font-weight: 500;

					&.phone {
						color: #2563eb;
						text-decoration: underline;
					}
				}
			}
		}
	}

	.card-footer {
		padding: 20rpx 24rpx;
		border-top: 1px solid #f3f4f6;
		display: flex;
		justify-content: flex-end;
		gap: 12rpx;
		background: #fafbfc;
		align-items: center;
	}
}

.code {
	font-family: monospace;
	background: #f3f4f6;
	padding: 4rpx 8rpx;
	border-radius: 6rpx;
	color: #2563eb;
	word-break: break-all;
	cursor: pointer;

	&:active {
		background: #eff6ff;
		color: #1d4ed8;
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
		background: #ffffff;
		color: #6b7280;
		border: 1px solid #d1d5db;

		&:active {
			background: #f9fafb;
			border-color: #9ca3af;
		}
	}

	&.btn-danger {
		background: #dc2626;
		color: #ffffff;

		&:active {
			background: #b91c1c;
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
		color: #9ca3af;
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
		background: #ffffff;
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
				background: #f3f4f6;
				display: flex;
				align-items: center;
				justify-content: center;
				transition: all 0.2s ease;
				flex-shrink: 0;

				&:active {
					background: #e5e7eb;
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
							color: #6b7280;
							font-weight: 500;
							margin-bottom: 8rpx;
							display: block;
						}

						.date-picker {
							display: flex;
							align-items: center;
							justify-content: space-between;
							padding: 16rpx 20rpx;
							border: 1px solid #e5e7eb;
							border-radius: 12rpx;
							background: #f9fafb;
							transition: all 0.2s ease;

							&:active {
								border-color: #2563eb;
								background: #eff6ff;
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
						background: #f3f4f6;
						border: 1px solid #e5e7eb;
						transition: all 0.2s ease;

						&:active {
							transform: scale(0.95);
						}

						&.active {
							background: #2563eb;
							border-color: #2563eb;

							.status-text {
								color: #ffffff;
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

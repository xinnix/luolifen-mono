<template>
	<cl-page>
		<experience-bar />
		<view class="return-list-page">
			<!-- 搜索区域 -->
			<view class="search-section">
				<view class="search-bar">
					<view class="search-input-wrapper">
						<uni-icons type="search" size="20" color="#9CA3AF" />
						<input
							class="search-input"
							type="text"
							placeholder="搜索产品码、产品名称"
							v-model="searchKeyword"
							@input="onSearchInput"
							@confirm="handleSearch"
						/>
						<view v-if="searchKeyword" class="clear-btn" @click="clearSearch">
							<uni-icons type="clear" size="16" color="#9CA3AF" />
						</view>
					</view>
				</view>

				<!-- 质量问题筛选 -->
				<view class="status-filter-section">
					<view class="status-filter-tabs">
						<view
							v-for="opt in qualityOptions"
							:key="opt.value"
							class="status-tab"
							:class="{ active: selectedQuality === opt.value }"
							@click="selectQuality(opt.value)"
						>
							<text class="status-tab-text">{{ opt.label }}</text>
						</view>
					</view>
				</view>
			</view>

			<!-- 退货记录列表 -->
			<view class="record-list">
				<view v-for="item in list" :key="item.id" class="record-card">
					<view class="card-header">
						<view
							class="quality-badge"
							:class="item.isQualityIssue === 1 ? 'quality' : 'normal'"
						>
							{{ item.isQualityIssue === 1 ? "质量问题" : "正常退货" }}
						</view>
						<text class="order-number code" @click="copyOrderNumber(item.returnOrderNumber)">
							{{ item.returnOrderNumber }}
						</text>
					</view>
					<view class="card-content">
						<view class="info-grid">
							<view class="info-item">
								<text class="info-label">产品码</text>
								<text class="info-value mono">{{ item.codeValue }}</text>
							</view>
							<view class="info-item">
								<text class="info-label">产品名称</text>
								<text class="info-value">{{ item.productName || "-" }}</text>
							</view>
							<view class="info-item">
								<text class="info-label">退货人</text>
								<text class="info-value">{{ item.buyerName || "-" }}</text>
							</view>
							<view class="info-item">
								<text class="info-label">退货门店</text>
								<text class="info-value">{{ item.dealerName || "-" }}</text>
							</view>
							<view class="info-item">
								<text class="info-label">回收积分</text>
								<text class="info-value points">{{ item.reclaimedPointsTotal || 0 }}</text>
							</view>
							<view class="info-item">
								<text class="info-label">操作人</text>
								<text class="info-value">{{ item.operatorName || "-" }}</text>
							</view>
						</view>
						<view class="info-row-bottom">
							<text class="info-label">退货时间</text>
							<text class="info-value">{{ item.createTime }}</text>
						</view>
					</view>
				</view>

				<!-- 空状态 -->
				<view v-if="list.length === 0" class="empty-state">
					<uni-icons type="undo" size="80" color="#D1D5DB" />
					<text class="empty-text">{{
						searchKeyword ? "没有找到匹配的退货记录" : "暂无退货记录"
					}}</text>
				</view>

				<!-- 底部加载状态 -->
				<view v-if="list.length > 0" class="load-more">
					<text v-if="pager.loading" class="load-more-text">加载中...</text>
					<text v-else-if="pager.finished" class="load-more-text">没有更多了</text>
				</view>
			</view>

			<!-- 扫码退货悬浮按钮 -->
			<view class="scan-fab" @click="goToReturnHandle">
				<uni-icons type="scan" size="22" color="#ffffff" />
				<text class="scan-fab-text">扫码退货</text>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { ref } from "vue";
import { usePager, service } from "/@/cool";
import { onShow } from "@dcloudio/uni-app";

const { pager, onRefresh, list } = usePager();

// 搜索相关状态
const searchKeyword = ref("");
const selectedQuality = ref(""); // '' 全部, '1' 质量问题, '0' 正常

// 搜索防抖定时器
let searchTimer: any = null;

const qualityOptions = [
	{ label: "全部", value: "" },
	{ label: "质量问题", value: "1" },
	{ label: "正常退货", value: "0" },
];

function refresh(params?: any) {
	// 上拉翻页（page>1）走追加；其余调用（onShow/搜索/筛选）一律重置回第 1 页并清空列表，
	// 防止翻页后 pager.params 残留的旧页码导致重复追加
	const isLoadMore = Number(params?.page) > 1;
	const { data, next } = onRefresh(
		isLoadMore ? params : { ...params, page: 1 },
		{ clear: !isLoadMore }
	);

	const queryParams: any = {
		...data,
	};

	if (searchKeyword.value.trim()) {
		queryParams.keyWord = searchKeyword.value.trim();
	}
	if (selectedQuality.value !== "") {
		queryParams.isQualityIssue = selectedQuality.value;
	}

	next(service.inventory.return.page(queryParams));
}

// 搜索输入处理（防抖）
const onSearchInput = () => {
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		handleSearch();
	}, 500);
};

const handleSearch = () => {
	refresh();
};

const clearSearch = () => {
	searchKeyword.value = "";
	handleSearch();
};

// 选择质量问题筛选
const selectQuality = (value: string) => {
	selectedQuality.value = value;
	refresh();
};

// 复制退货单号
const copyOrderNumber = (orderNumber: string) => {
	if (!orderNumber) {
		uni.showToast({ title: "退货单号为空", icon: "none" });
		return;
	}
	uni.setClipboardData({
		data: orderNumber,
		success: () => {
			uni.showToast({ title: "复制成功", icon: "success" });
		},
	});
};

// 扫码退货 → 退货处理页
const goToReturnHandle = () => {
	uni.navigateTo({
		url: "/pages/transfer/returnHandle",
	});
};

onShow(() => {
	refresh();
});

// 暴露 refresh 给 usePager：onReachBottom 触发的上拉翻页经由组件代理调用页面 refresh
defineExpose({ refresh });
</script>

<style lang="scss" scoped>
.return-list-page {
	min-height: 100vh;
	background: #f8fafc;
}

// 搜索区域
.search-section {
	padding: 24rpx 24rpx 8rpx;
	background: #ffffff;
	border-bottom: 1px solid #e5e7eb;

	.search-bar {
		display: flex;
		align-items: center;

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
				flex-shrink: 0;

				&:active {
					background: #d1d5db;
				}
			}
		}
	}

	.status-filter-section {
		margin-top: 20rpx;

		.status-filter-tabs {
			display: flex;
			gap: 12rpx;

			.status-tab {
				padding: 12rpx 28rpx;
				border-radius: 20rpx;
				background: #f3f4f6;
				border: 1px solid #e5e7eb;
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

// 退货记录列表
.record-list {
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

.record-card {
	background: #ffffff;
	border-radius: 12rpx;
	margin-bottom: 16rpx;
	border: 1px solid #e5e7eb;
	overflow: hidden;

	.card-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 20rpx 24rpx;
		border-bottom: 1px solid #f3f4f6;
		background: #fafbfc;

		.quality-badge {
			font-size: 22rpx;
			font-weight: 600;
			padding: 6rpx 12rpx;
			border-radius: 12rpx;

			&.quality {
				background: #fee2e2;
				color: #dc2626;
			}

			&.normal {
				background: #d1fae5;
				color: #059669;
			}
		}

		.order-number {
			font-size: 24rpx;
			color: #6b7280;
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
					word-break: break-all;

					&.mono {
						font-family: monospace;
						color: #2563eb;
					}

					&.points {
						color: #dc2626;
						font-weight: 700;
					}
				}
			}
		}

		.info-row-bottom {
			display: flex;
			justify-content: space-between;
			align-items: center;
			margin-top: 20rpx;
			padding-top: 16rpx;
			border-top: 1px solid #f9fafb;

			.info-label {
				font-size: 22rpx;
				color: #9ca3af;
			}

			.info-value {
				font-size: 24rpx;
				color: #6b7280;
			}
		}
	}
}

.code {
	font-family: monospace;
	background: #f3f4f6;
	padding: 4rpx 8rpx;
	border-radius: 6rpx;
	color: #2563eb;
	word-break: break-all;

	&:active {
		background: #eff6ff;
		color: #1d4ed8;
	}
}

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

// 扫码退货悬浮按钮
.scan-fab {
	position: fixed;
	right: 32rpx;
	bottom: calc(120rpx + env(safe-area-inset-bottom));
	display: flex;
	align-items: center;
	gap: 8rpx;
	padding: 20rpx 32rpx;
	border-radius: 48rpx;
	background: #dc2626;
	box-shadow: 0 8rpx 24rpx rgba(220, 38, 38, 0.35);
	z-index: 100;

	&:active {
		transform: scale(0.96);
		opacity: 0.9;
	}

	.scan-fab-text {
		font-size: 28rpx;
		font-weight: 600;
		color: #ffffff;
	}
}
</style>

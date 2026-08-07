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
					<image
						v-if="user.info?.headImg || user.info?.admin?.headImg"
						:src="user.info?.admin?.headImg || user.info?.headImg"
						class="avatar-img"
					></image>
					<uni-icons v-else type="person-filled" size="24" color="#2563EB"></uni-icons>
				</view>
				<view class="user-info">
					<view class="user-name">{{
						user.info?.admin?.name ||
						user.info?.name ||
						user.info?.nickName ||
						"未知用户"
					}}</view>
					<view class="user-meta">
						<text class="role-text">{{
							user.info?.admin?.roleName || user.info?.roleName || "未知角色"
						}}</text>
						<text class="separator">·</text>
						<text class="dealer-text">{{
							user.info?.admin?.dealerName || user.info?.dealerName || "未知经销商"
						}}</text>
						<!-- <text class="separator">·</text>
						<text class="dealer-text"
							>邀请码：{{
								user.info?.admin?.dealer?.registerCode ||
								user.info?.dealerCode ||
								"未知注册码"
							}}</text
						> -->
					</view>
				</view>
				<view class="status-indicator">
					<view class="status-dot"></view>
				</view>
				<view class="logout-action" @click="user.logout()">
					<text class="logout-text">退出登录</text>
				</view>
			</view>

			<!-- 功能按钮区域 -->
			<view class="function-section">
				<view class="function-grid">
					<view class="function-item" @click="goToReceiveList">
						<view class="function-icon">
							<uni-icons type="compose" size="32" color="#2563EB"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">收货管理</text>
							<text class="function-desc">查看和处理收货流转单</text>
						</view>
						<view class="function-arrow">
							<uni-icons type="right" size="20" color="#9CA3AF"></uni-icons>
						</view>
					</view>

					<view class="function-item" @click="goToDeliverList">
						<view class="function-icon">
							<uni-icons type="paperplane" size="32" color="#2563EB"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">发货管理</text>
							<text class="function-desc">扫码发货和查看发货记录</text>
						</view>
						<view class="function-arrow">
							<uni-icons type="right" size="20" color="#9CA3AF"></uni-icons>
						</view>
					</view>

					<view
						class="function-item"
						@click="goToProductExpert"
						v-if="user.info?.admin?.roleName.includes('店长')"
					>
						<view class="function-icon">
							<uni-icons type="auth" size="32" color="#2563EB"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">产品专家管理</text>
							<text class="function-desc">新增、删除经销商下属产品专家</text>
						</view>
						<view class="function-arrow">
							<uni-icons type="right" size="20" color="#9CA3AF"></uni-icons>
						</view>
					</view>
				</view>
			</view>
		</view>
		<tabbar />
	</cl-page>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { useUserStore } from "/@/cool/store/user";
import Tabbar from "./components/tabbar.vue";
import { onLoad, onShow } from "@dcloudio/uni-app";

const user = useUserStore();

// 跳转到收货列表
const goToReceiveList = () => {
	uni.navigateTo({
		url: "/pages/transfer/inBoundList",
	});
};

// 跳转到产品专家管理
const goToProductExpert = () => {
	uni.navigateTo({
		url: "/pages/user/expert",
	});
};

// 跳转到发货列表
const goToDeliverList = () => {
	uni.navigateTo({
		url: "/pages/transfer/outBoundList",
	});
};

// 扫码发货
const goToScanDeliver = () => {
	uni.navigateTo({
		url: "/pages/transfer/outBound",
	});
};
onShow(() => {
	// get 失败时内部已 logout 并跳转登录页，这里吞掉避免未处理异常
	user.get().catch(() => {});
	if (!user.info?.admin) {
		uni.navigateTo({
			url: "/pages/user/noPerm",
		});
	}
});

onLoad(() => {});
</script>

<style lang="scss" scoped>
.work-page {
	min-height: 100vh;
	background: #f8fafc;
	padding-bottom: 80rpx;
}

// 顶部导航栏
.header {
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20rpx 24rpx;
	background: #ffffff;
	border-bottom: 1px solid #e5e7eb;

	.header-title {
		font-size: 32rpx;
		font-weight: 600;
		color: #111827;
	}
}

// 用户信息卡片
.user-info-card {
	background: #ffffff;
	margin: 24rpx;
	padding: 16rpx 20rpx;
	border-radius: 12rpx;
	border: 1px solid #e5e7eb;
	box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.05);
	display: flex;
	align-items: center;
	gap: 16rpx;

	.user-avatar {
		width: 60rpx;
		height: 60rpx;
		border-radius: 50%;
		background: #eff6ff;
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
			color: #1f2937;
			line-height: 1.2;
		}

		.user-meta {
			display: flex;
			align-items: center;
			gap: 8rpx;
			font-size: 20rpx;
			color: #6b7280;

			.role-text {
				background: #f3f4f6;
				color: #6b7280;
				padding: 2rpx 8rpx;
				border-radius: 6rpx;
				font-size: 18rpx;
			}

			.separator {
				color: #d1d5db;
				font-weight: bold;
			}

			.dealer-text {
				color: #9ca3af;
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

	.logout-action {
		padding: 8rpx 12rpx;
		border-radius: 8rpx;
		border: 1px solid #ef4444;
		color: #ef4444;
		font-size: 20rpx;
		flex-shrink: 0;
	}

	.logout-action:active {
		opacity: 0.8;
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

// 功能区域
.function-section {
	margin: 24rpx;

	.function-grid {
		display: flex;
		flex-direction: column;
		gap: 16rpx;
	}

	.function-item {
		background: #ffffff;
		border-radius: 12rpx;
		padding: 24rpx;
		border: 1px solid #e5e7eb;
		display: flex;
		align-items: center;
		gap: 16rpx;
		transition: all 0.2s ease;

		&:active {
			transform: translateY(1rpx);
			box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1);
		}

		.function-icon {
			width: 60rpx;
			height: 60rpx;
			border-radius: 12rpx;
			background: #f3f4f6;
			display: flex;
			align-items: center;
			justify-content: center;
			flex-shrink: 0;
		}

		.function-content {
			flex: 1;
			display: flex;
			flex-direction: column;
			gap: 4rpx;

			.function-title {
				font-size: 28rpx;
				font-weight: 600;
				color: #1f2937;
			}

			.function-desc {
				font-size: 22rpx;
				color: #6b7280;
			}
		}

		.function-arrow {
			flex-shrink: 0;
		}
	}
}

// 快捷操作区域
.quick-actions {
	margin: 24rpx;

	.section-title {
		font-size: 28rpx;
		font-weight: 600;
		color: #1f2937;
		margin-bottom: 16rpx;
		padding-left: 4rpx;
	}

	.action-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 16rpx;
	}

	.action-item {
		background: #ffffff;
		border-radius: 12rpx;
		padding: 24rpx 16rpx;
		border: 1px solid #e5e7eb;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12rpx;
		transition: all 0.2s ease;

		&:active {
			transform: translateY(1rpx);
			box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1);
		}

		.action-icon {
			width: 48rpx;
			height: 48rpx;
			border-radius: 12rpx;
			display: flex;
			align-items: center;
			justify-content: center;

			&.scan {
				background: #2563eb;
			}

			&.receive {
				background: #059669;
			}

			&.deliver {
				background: #dc2626;
			}
		}

		.action-text {
			font-size: 22rpx;
			color: #374151;
			font-weight: 500;
			text-align: center;
		}
	}
}
</style>

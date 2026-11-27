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
					<uni-icons v-else type="person-filled" size="40" color="#2563EB"></uni-icons>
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
						<text class="dealer-text">{{
							user.info?.admin?.dealerName || user.info?.dealerName || "未知经销商"
						}}</text>
					</view>
				</view>
				<!-- 更多操作：切换账号 / 退出登录 -->
				<view class="more-action" @click="onMoreAction">
					<uni-icons type="more-filled" size="22" color="#64748b"></uni-icons>
				</view>
			</view>

			<!-- 功能按钮区域 -->
			<view class="function-section">
				<view class="function-grid">
					<view class="function-item receive" @click="goToReceiveList">
						<view class="function-icon">
							<uni-icons
								type="download"
								size="40"
								color="#2563EB"
							></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">收货管理</text>
							<text class="function-desc">查看和处理收货流转单</text>
						</view>
					</view>

					<view class="function-item deliver" @click="goToDeliverList">
						<view class="function-icon">
							<uni-icons
								type="paperplane"
								size="40"
								color="#059669"
							></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">{{ deliverTitle }}</text>
							<text class="function-desc">扫码发货和查看发货记录</text>
						</view>
					</view>

					<view
						class="function-item return"
						@click="goToReturnList"
						v-if="user.info?.admin?.dealer?.isStore === 1"
					>
						<view class="function-icon">
							<uni-icons type="undo" size="40" color="#DC2626"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">用户退货</text>
							<text class="function-desc">处理消费者退货、回收积分</text>
						</view>
					</view>

					<view
						class="function-item expert"
						@click="goToProductExpert"
						v-if="user.info?.admin?.roleName.includes('店长')"
					>
						<view class="function-icon">
							<uni-icons
								type="staff"
								size="40"
								color="#7C3AED"
							></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">美容师管理</text>
							<text class="function-desc">新增、删除美容师</text>
						</view>
					</view>
				</view>
			</view>
		</view>
		<!-- 账号切换弹层 -->
		<account-switch v-model="switcherVisible" />

		<tabbar />
	</cl-page>
</template>

<script lang="ts" setup>
import { ref, computed } from "vue";
import { useUserStore } from "/@/cool/store/user";
import Tabbar from "./components/tabbar.vue";
import AccountSwitch from "/@/components/account-switch.vue";
import { onLoad, onShow } from "@dcloudio/uni-app";

const user = useUserStore();

// 账号切换弹层
const switcherVisible = ref(false);

// 发货按钮标题:门店显示退货管理,经销商显示发货/退货管理(口径与用户退货按钮一致)
const deliverTitle = computed(() =>
	user.info?.admin?.dealer?.isStore === 1 ? "退货管理" : "发货/退货管理",
);

// 卡片更多操作：切换账号 / 退出登录
const onMoreAction = () => {
	uni.showActionSheet({
		itemList: ["切换账号", "退出登录"],
		success: (res) => {
			if (res.tapIndex === 0) {
				switcherVisible.value = true;
			} else if (res.tapIndex === 1) {
				user.logout();
			}
		},
	});
};

// 跳转到收货列表
const goToReceiveList = () => {
	uni.navigateTo({
		url: "/pages/transfer/inBoundList",
	});
};

// 跳转到美容师管理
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

// 跳转到用户退货（退货记录列表，列表内可扫码退货）
const goToReturnList = () => {
	uni.navigateTo({
		url: "/pages/transfer/returnList",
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

// 用户信息卡片（与下方方形按钮同规格：16rpx 圆角、96rpx 头像、胶囊标签）
.user-info-card {
	background: #ffffff;
	margin: 24rpx;
	padding: 28rpx 24rpx;
	border-radius: 16rpx;
	border: 1px solid #e5e7eb;
	box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.05);
	display: flex;
	align-items: center;
	gap: 20rpx;

	.user-avatar {
		width: 96rpx;
		height: 96rpx;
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
		gap: 12rpx;
		min-width: 0;

		.user-name {
			font-size: 32rpx;
			font-weight: 600;
			color: #1f2937;
			line-height: 1.2;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.user-meta {
			display: flex;
			align-items: center;
			gap: 12rpx;
			flex-wrap: wrap;

			.role-text {
				background: #eff6ff;
				color: #2563eb;
				padding: 6rpx 16rpx;
				border-radius: 999rpx;
				font-size: 22rpx;
				font-weight: 500;
			}

			.dealer-text {
				background: #f3f4f6;
				color: #6b7280;
				padding: 6rpx 16rpx;
				border-radius: 999rpx;
				font-size: 22rpx;
			}
		}
	}

	.more-action {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 64rpx;
		height: 64rpx;
		border-radius: 50%;
		background-color: #f1f5f9;
		flex-shrink: 0;
	}

	.more-action:active {
		opacity: 0.8;
	}
}

// 功能区域（方形大按钮，一行两个）
.function-section {
	margin: 24rpx;

	.function-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 20rpx;
	}

	.function-item {
		background: #ffffff;
		border-radius: 16rpx;
		border: 1px solid #e5e7eb;
		height: 340rpx;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 16rpx;
		padding: 24rpx 20rpx;
		text-align: center;
		box-sizing: border-box;
		transition: all 0.2s ease;

		&:active {
			transform: scale(0.97);
			box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.08);
		}

		.function-icon {
			width: 96rpx;
			height: 96rpx;
			border-radius: 28rpx;
			display: flex;
			align-items: center;
			justify-content: center;
			flex-shrink: 0;
		}

		.function-content {
			display: flex;
			flex-direction: column;
			gap: 8rpx;
		}

		.function-title {
			font-size: 30rpx;
			font-weight: 600;
			color: #1f2937;
		}

		.function-desc {
			font-size: 22rpx;
			color: #6b7280;
		}

		// 各功能配色（图标底色）
		&.receive .function-icon {
			background: #eff6ff;
		}

		&.deliver .function-icon {
			background: #ecfdf5;
		}

		&.return .function-icon {
			background: #fef2f2;
		}

		&.expert .function-icon {
			background: #f5f3ff;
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

<template>
	<cl-page>
		<experience-bar />
		<view class="work-page">
			<!-- #ifdef MP -->
			<cl-sticky>
				<cl-topbar :show-back="false" :border="false" background-color="transparent" />
			</cl-sticky>
			<!-- #endif -->

			<!-- 问候头部 -->
			<view class="greeting">
				<view class="greeting-title">{{ greeting }}，{{ userName }}</view>
				<view class="greeting-date">{{ dateText }}</view>
			</view>

			<!-- 用户身份信息卡片 -->
			<view class="user-info-card">
				<view class="user-avatar">
					<image
						v-if="user.info?.admin?.headImg || user.info?.avatar"
						:src="user.info?.admin?.headImg || user.info?.avatar"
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
							mapRoleLabel(user.info?.admin?.roleName || user.info?.roleName) ||
							"未知角色"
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

			<!-- 公告栏(mock,后端公告接口就绪后替换数据源) -->
			<view class="notice-bar">
				<cl-noticebar
					:text="noticeTexts"
					direction="vertical"
					color="#8a6100"
					background-color="#fffbeb"
					icon="cl-icon-notification"
					:height="36"
					:duration="4"
				/>
			</view>

			<!-- 数据速览(mock 兜底,流转单计数走真实接口) -->
			<view class="stats-card">
				<view class="stats-grid">
					<view
						class="stats-item"
						v-for="item in statsItems"
						:key="item.label"
						:class="{ clickable: !!item.path }"
						@click="item.path && goPage(item.path)"
					>
						<view class="stats-value" :style="{ color: item.color }">
							{{ item.value }}
						</view>
						<view class="stats-label">{{ item.label }}</view>
					</view>
				</view>
			</view>

			<!-- 今日待办(mock,任务系统上线后替换数据源) -->
			<view class="todo-section">
				<view class="section-header">
					<text class="section-title">今日待办</text>
					<text class="section-sub">按建议时间处理</text>
				</view>

				<view class="todo-list">
					<view
						v-for="todo in todos"
						:key="todo.id"
						class="todo-item"
						@click="goPage(todo.path)"
					>
						<view class="todo-body">
							<view class="todo-title-row">
								<cl-tag :type="todo.typeColor" size="small" round>
									{{ todo.type }}
								</cl-tag>
								<text class="todo-title">{{ todo.title }}</text>
							</view>
							<text class="todo-desc">{{ todo.desc }}</text>
						</view>
						<view class="todo-right">
							<text class="todo-time">{{ todo.time }}</text>
							<uni-icons type="right" size="14" color="#c0c8d2"></uni-icons>
						</view>
					</view>

					<view v-if="todos.length === 0" class="todo-empty">
						<uni-icons type="checkmarkempty" size="28" color="#10b981"></uni-icons>
						<text class="todo-empty-text">今天没有待办，休息一下</text>
					</view>
				</view>
			</view>

			<!-- 功能按钮区域 -->
			<view class="function-section">
				<view class="section-header">
					<text class="section-title">常用功能</text>
				</view>

				<view class="function-grid">
					<view class="function-item" @click="sheetVisible = true">
						<view class="function-icon ai">
							<uni-icons type="chatbubble-filled" size="24" color="#2563EB"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">问小芬</text>
							<text class="function-desc">AI 帮你查库存收发货</text>
						</view>
					</view>

					<view class="function-item" @click="goToReceiveList">
						<view class="function-icon receive">
							<uni-icons type="download" size="24" color="#2563EB"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">收货管理</text>
							<text class="function-desc">处理收货流转单</text>
						</view>
					</view>

					<view class="function-item" @click="goToDeliverList">
						<view class="function-icon deliver">
							<uni-icons type="paperplane" size="24" color="#059669"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">{{ deliverTitle }}</text>
							<text class="function-desc">扫码发货与记录</text>
						</view>
					</view>

					<view
						class="function-item"
						@click="goToReturnList"
						v-if="user.info?.admin?.dealer?.isStore === 1"
					>
						<view class="function-icon return">
							<uni-icons type="undo" size="24" color="#DC2626"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">用户退货</text>
							<text class="function-desc">退货处理、回收积分</text>
						</view>
					</view>

					<view
						class="function-item"
						@click="goToProductExpert"
						v-if="mapRoleLabel(user.info?.admin?.roleName).includes('店长')"
					>
						<view class="function-icon expert">
							<uni-icons type="staff" size="24" color="#7C3AED"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">美容师管理</text>
							<text class="function-desc">新增、删除美容师</text>
						</view>
					</view>

					<!-- 商户进件（微信支付特约商户；门店/经销商管理员可见，页面内做资格兜底） -->
					<view class="function-item" @click="goToMerchant" v-if="merchantEntryVisible">
						<view class="function-icon merchant">
							<uni-icons type="auth-filled" size="24" color="#D97706"></uni-icons>
						</view>
						<view class="function-content">
							<text class="function-title">商户进件</text>
							<text class="function-desc">营业执照开通微信收款</text>
						</view>
					</view>
				</view>
			</view>
		</view>
		<!-- 账号切换弹层 -->
		<account-switch v-model="switcherVisible" />

		<!-- 问小芬半屏弹层(与各页 ai-dock 同一入口) -->
		<ai-sheet v-model="sheetVisible" />

		<tabbar />
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { ref, computed } from "vue";
import { useUserStore } from "/@/cool/store/user";
import { mapRoleLabel } from "/@/utils/staff-roles";
import Tabbar from "./components/tabbar.vue";
import AccountSwitch from "/@/components/account-switch.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import { onLoad, onShow } from "@dcloudio/uni-app";
import { mockNotices, mockTodos, loadWorkStats, fallbackWorkStats, type WorkStats } from "./mock";

const user = useUserStore();

// 账号切换弹层
const switcherVisible = ref(false);

// 问小芬弹层(会话建立由弹层内部 useAiChat 兜底)
const sheetVisible = ref(false);

// 发货按钮标题:门店显示退货管理,经销商显示发货/退货管理(口径与用户退货按钮一致)
const deliverTitle = computed(() =>
	user.info?.admin?.dealer?.isStore === 1 ? "退货管理" : "发货/退货管理",
);

// 问候语(按当前时间)
const greeting = computed(() => {
	const h = new Date().getHours();
	if (h < 6) return "夜深了";
	if (h < 12) return "早上好";
	if (h < 18) return "下午好";
	return "晚上好";
});

// 当前日期文案
const dateText = computed(() => {
	const d = new Date();
	const week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
	return `${d.getMonth() + 1}月${d.getDate()}日 星期${week}`;
});

// 用户昵称
const userName = computed(
	() =>
		user.info?.admin?.name || user.info?.name || user.info?.nickName || "伙伴",
);

// 公告(mock)
const noticeTexts = mockNotices.map((e) => e.text);

// 今日待办(mock)
const todos = ref(mockTodos);

// 数据速览(初值用兜底数据,避免加载时数字闪变)
const stats = ref<WorkStats>({ ...fallbackWorkStats });

// 速览格子:有 path 的点击跳转
const statsItems = computed(() => [
	{
		label: "待收货",
		value: stats.value.pendingInbound,
		color: "#2563EB",
		path: "/pages/transfer/inBoundList",
	},
	{
		label: "在途发货",
		value: stats.value.pendingOutbound,
		color: "#059669",
		path: "/pages/transfer/outBoundList",
	},
	{
		label: "库存预警",
		value: stats.value.stockWarning,
		color: "#DC2626",
		path: "/pages/datapanel/index",
	},
	{
		label: "今日待办",
		value: stats.value.todayTodos,
		color: "#D97706",
		path: "",
	},
]);

// 尝试拉取真实统计,失败时保留 mock 兜底
async function refreshStats() {
	try {
		stats.value = await loadWorkStats(user.info?.dealerId);
	} catch (err) {
		console.log("刷新工作台统计失败:", err);
	}
}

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

// 统一页面跳转
const goPage = (path: string) => {
	uni.navigateTo({ url: path });
};

// 跳转到收货列表
const goToReceiveList = () => {
	goPage("/pages/transfer/inBoundList");
};

// 跳转到美容师管理
const goToProductExpert = () => {
	goPage("/pages/user/expert");
};

// 跳转到发货列表
const goToDeliverList = () => {
	goPage("/pages/transfer/outBoundList");
};

// 跳转到用户退货（退货记录列表，列表内可扫码退货）
const goToReturnList = () => {
	goPage("/pages/transfer/returnList");
};

// 商户进件入口：按商城会话 scope 过滤（HQ/SELF 不可进件；无会话时也显示，页面内兜底提示）
const merchantEntryVisible = computed(() => {
	try {
		const s = uni.getStorageSync("mall_session");
		const scope = s?.staff?.scope;
		return scope !== "HQ" && scope !== "SELF";
	} catch (e) {
		return true;
	}
});

// 跳转到商户进件进度页（无申请单时页内引导发起）
const goToMerchant = () => {
	goPage("/pages/merchant/progress");
};

onShow(() => {
	// get 失败时内部已 logout 并跳转登录页，这里吞掉避免未处理异常
	user.get().catch(() => {});
	if (!user.info?.admin) {
		uni.navigateTo({
			url: "/pages/user/noPerm",
		});
		return;
	}
	refreshStats();
});

onLoad(() => {});
</script>

<style lang="scss" scoped>
.work-page {
	min-height: 100vh;
	background: #f8fafc;
	padding-bottom: 160rpx;
}

// 问候头部
.greeting {
	padding: 24rpx 28rpx 8rpx;

	.greeting-title {
		font-size: 40rpx;
		font-weight: 700;
		color: #111827;
		line-height: 1.3;
	}

	.greeting-date {
		margin-top: 8rpx;
		font-size: 24rpx;
		color: #6b7280;
	}
}

// 用户信息卡片
.user-info-card {
	background: #ffffff;
	margin: 20rpx 24rpx;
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

// 公告栏
.notice-bar {
	margin: 0 24rpx 20rpx;
	border-radius: 12rpx;
	overflow: hidden;
	border: 1px solid #fde68a;
}

// 数据速览
.stats-card {
	margin: 0 24rpx 20rpx;
	background: #ffffff;
	border-radius: 16rpx;
	border: 1px solid #e5e7eb;
	box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.05);
	overflow: hidden;

	.stats-grid {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
	}

	.stats-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8rpx;
		padding: 28rpx 0;
		position: relative;

		// 分隔线
		&:not(:last-child)::after {
			content: "";
			position: absolute;
			right: 0;
			top: 50%;
			transform: translateY(-50%);
			width: 1px;
			height: 56%;
			background: #eef2f7;
		}

		&.clickable:active {
			background: #f8fafc;
		}

		.stats-value {
			font-size: 40rpx;
			font-weight: 700;
			line-height: 1;
		}

		.stats-label {
			font-size: 22rpx;
			color: #6b7280;
		}
	}
}

// 分区标题
.section-header {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	margin-bottom: 16rpx;
	padding: 0 4rpx;

	.section-title {
		font-size: 30rpx;
		font-weight: 600;
		color: #1f2937;
	}

	.section-sub {
		font-size: 22rpx;
		color: #9ca3af;
	}
}

// 今日待办
.todo-section {
	margin: 0 24rpx 24rpx;

	.todo-list {
		background: #ffffff;
		border-radius: 16rpx;
		border: 1px solid #e5e7eb;
		box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.05);
		overflow: hidden;
	}

	.todo-item {
		display: flex;
		align-items: center;
		gap: 16rpx;
		padding: 24rpx;

		&:not(:last-child) {
			border-bottom: 1px solid #f1f5f9;
		}

		&:active {
			background: #f8fafc;
		}

		.todo-body {
			flex: 1;
			min-width: 0;
			display: flex;
			flex-direction: column;
			gap: 8rpx;

			.todo-title-row {
				display: flex;
				align-items: center;
				gap: 12rpx;
				min-width: 0;
			}

			.todo-title {
				flex: 1;
				min-width: 0;
				font-size: 27rpx;
				font-weight: 500;
				color: #1f2937;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}

			.todo-desc {
				font-size: 22rpx;
				color: #9ca3af;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}
		}

		.todo-right {
			display: flex;
			align-items: center;
			gap: 8rpx;
			flex-shrink: 0;

			.todo-time {
				font-size: 22rpx;
				color: #9ca3af;
			}
		}
	}

	.todo-empty {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12rpx;
		padding: 40rpx 0;

		.todo-empty-text {
			font-size: 24rpx;
			color: #6b7280;
		}
	}
}

// 功能区域（行式入口，一行两个）
.function-section {
	margin: 0 24rpx;

	.function-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 20rpx;
	}

	.function-item {
		background: #ffffff;
		border-radius: 16rpx;
		border: 1px solid #e5e7eb;
		padding: 28rpx 24rpx;
		display: flex;
		align-items: center;
		gap: 20rpx;
		box-sizing: border-box;
		min-width: 0;
		transition: all 0.2s ease;

		&:active {
			transform: scale(0.97);
			box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.08);
		}

		.function-icon {
			width: 80rpx;
			height: 80rpx;
			border-radius: 24rpx;
			display: flex;
			align-items: center;
			justify-content: center;
			flex-shrink: 0;
		}

		.function-content {
			display: flex;
			flex-direction: column;
			gap: 6rpx;
			min-width: 0;
		}

		.function-title {
			font-size: 28rpx;
			font-weight: 600;
			color: #1f2937;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.function-desc {
			font-size: 22rpx;
			color: #6b7280;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		// 各功能配色（图标底色）
		.function-icon {
			&.ai {
				background: #dbeafe;
			}

			&.receive {
				background: #eff6ff;
			}

			&.deliver {
				background: #ecfdf5;
			}

			&.return {
				background: #fef2f2;
			}

			&.expert {
				background: #f5f3ff;
			}

			&.merchant {
				background: #fffbeb;
			}
		}
	}
}
</style>

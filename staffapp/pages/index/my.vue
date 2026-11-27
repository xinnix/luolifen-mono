<template>
	<cl-page status-bar-background="transparent">
		<!-- #ifdef MP -->
		<cl-sticky>
			<cl-topbar :show-back="false" :border="false" background-color="transparent" />
		</cl-sticky>
		<!-- #endif -->

		<view class="page-my">
			<!-- <view class="header">
				<view class="icon" @tap="toEdit">
					<text class="cl-icon-edit"></text>
				</view>

				<view class="icon" @tap="toSet">
					<text class="cl-icon-set"></text>
				</view>

				<view class="icon" @tap="toMsg">
					<text class="cl-icon-msg"></text>
				</view>
			</view> -->

			<!-- 工作台头部信息 -->
			<view class="workspace-header">
				<!-- 点击卡片弹出账号切换 -->
				<view class="user-section" @tap="switcherVisible = true">
					<cl-avatar :src="user.info?.avatarUrl" :size="100" />

					<view class="user-info">
						<view class="user-name">
							<cl-text :size="32" bold color="#1F2937">{{
								user.info?.admin?.name || t("未登录")
							}}</cl-text>
						</view>

						<view class="user-details">
							<view class="detail-item">
								<cl-icon name="phone" :size="20" color="#6B7280" />
								<cl-text :size="24" color="#6B7280" :margin="[8, 0, 0, 0]">
									{{ user.info?.phone || "未绑定手机" }}
								</cl-text>
							</view>

							<view class="detail-item" v-if="user.info?.dealerName">
								<cl-icon name="shop" :size="20" color="#6B7280" />
								<cl-text :size="24" color="#6B7280" :margin="[8, 0, 0, 0]">
									{{ user.info?.dealerName }}
								</cl-text>
							</view>

							<view class="detail-item" v-if="user.info?.adminId">
								<cl-icon name="user" :size="20" color="#10B981" />
								<cl-text :size="24" color="#10B981" :margin="[8, 0, 0, 0]">
									已关联管理员账号
								</cl-text>
							</view>
							<view class="detail-item" v-else>
								<cl-icon name="warning" :size="20" color="#F59E0B" />
								<cl-text :size="24" color="#F59E0B" :margin="[8, 0, 0, 0]">
									未关联管理员账号
								</cl-text>
							</view>
						</view>
					</view>

					<!-- 编辑入口（阻止冒泡，不触发账号切换） -->
					<view class="edit-icon" @tap.stop="toEdit">
						<cl-icon name="edit" :size="24" color="#9CA3AF" />
					</view>
				</view>

				<!-- 工作统计卡片 -->
				<!-- <view class="stats-section">
					<view class="stats-card">
						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#3B82F6">{{ workStats.todayTasks }}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">今日任务</cl-text>
							</view>
						</view>

						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#10B981">{{ workStats.completedTasks }}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">已完成</cl-text>
							</view>
						</view>

						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#F59E0B">{{ workStats.pendingTasks }}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">待处理</cl-text>
							</view>
						</view>

						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#8B5CF6">{{ workStats.monthlyTasks }}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">本月累计</cl-text>
							</view>
						</view>
					</view>
				</view> -->
			</view>

			<!-- <view class="count">
				<view class="item">
					<text>171</text>
					<text>{{ t("总点击") }}</text>
				</view>

				<view class="item">
					<text>24</text>
					<text>{{ t("赞") }}</text>
				</view>

				<view class="item">
					<text>89</text>
					<text>{{ t("关注") }}</text>
				</view>

				<view class="item">
					<text>653</text>
					<text>{{ t("粉丝") }}</text>
				</view>
			</view> -->

			<!-- <view class="switch">
				<view class="item">
					<cl-text :size="28" bold block :margin="[0, 0, 10, 0]">{{
						t("接单模式")
					}}</cl-text>
					<cl-text :size="24" color="info">{{ t("已关闭") }}</cl-text>

					<view class="inner">
						<cl-switch />
					</view>
				</view>

				<view class="item">
					<cl-text :size="28" bold block :margin="[0, 0, 10, 0]">{{
						t("消息通知")
					}}</cl-text>
					<cl-text :size="24" color="info">{{ t("已开启") }}</cl-text>

					<view class="inner">
						<cl-switch />
					</view>
				</view>
			</view> -->

			<!-- <view class="status">
				<cl-text block :size="30" bold>{{ t("我的订单") }}</cl-text>

				<view class="list">
					<view class="item" v-for="(item, index) in order.list" :key="index" @tap="order.toLink(item.value)">
						<cl-icon :name="item.icon" :size="50" />
						<cl-text :margin="[18, 0, 0, 0]" :size="24" color="info">
							{{ t(item.label) }}
						</cl-text>
					</view>
				</view>
			</view> -->

			<view class="menu">
				<cl-list :radius="24" :border="false">
					<!-- <cl-list-item :label="t('门店管理')" @tap="toBill">
						<template #icon>
							<cl-icon name="bill" :size="40" />
						</template>
					</cl-list-item> -->

					<cl-list-item :label="t('切换账号')" @tap="switcherVisible = true">
						<template #icon>
							<cl-icon name="user" :size="40" />
						</template>
					</cl-list-item>

					<cl-list-item :label="t('美容师')" @tap="toExpert">
						<template #icon>
							<cl-icon name="time" :size="40" />
						</template>
					</cl-list-item>

					<!-- <cl-list-item :label="t('数据看板')">
						<template #icon>
							<cl-icon name="chart-bar" :size="40" />
						</template>
					</cl-list-item> -->

					<!-- <cl-list-item :label="t('邀请好友')">
						<template #icon>
							<cl-icon name="share" :size="40" />
						</template>
					</cl-list-item> -->
				</cl-list>

				<!-- <cl-list :radius="24" :border="false">
					<cl-list-item :label="t('设置')" @tap="toSet">
						<template #icon>
							<cl-icon name="set" :size="40" />
						</template>
					</cl-list-item>
				</cl-list> -->
			</view>
		</view>

		<!-- 账号切换弹层 -->
		<account-switch v-model="switcherVisible" />

		<tabbar />
	</cl-page>
</template>

<script lang="ts" setup>
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import { useCool, useStore, module } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import Tabbar from "./components/tabbar.vue";
import AccountSwitch from "/@/components/account-switch.vue";

const { router } = useCool();
const { user } = useStore();
const ui = useUi();
const { t } = useI18n();

// 账号切换弹层
const switcherVisible = ref(false);

// 工作统计数据
const workStats = reactive({
	todayTasks: 12,
	completedTasks: 8,
	pendingTasks: 4,
	monthlyTasks: 156,
});

async function refresh() {
	if (user.token) {
		// get 失败时内部已 logout 并跳转登录页，这里吞掉避免未处理异常
		await user.get().catch(() => {});
		// 这里可以调用API获取实际的工作统计数据
		// await loadWorkStats();
	} else {
		user.logout();
	}
}

// 加载工作统计数据（示例函数）
async function loadWorkStats() {
	try {
		// const stats = await service.staff.stats.getWorkStats();
		// workStats.todayTasks = stats.todayTasks;
		// workStats.completedTasks = stats.completedTasks;
		// workStats.pendingTasks = stats.pendingTasks;
		// workStats.monthlyTasks = stats.monthlyTasks;
	} catch (error) {
		console.error("加载工作统计失败:", error);
	}
}

const order = reactive({
	list: [
		{
			icon: "order-paid",
			label: t("待支付"),
			value: 1,
		},
		{
			icon: "order-not-shipped",
			label: t("未发货"),
			value: 2,
		},
		{
			icon: "order-received",
			label: t("已发货"),
			value: 3,
		},
		{
			icon: "order-refund",
			label: t("售后 / 退款"),
			value: 4,
		},
	],

	toLink(value: number) {
		ui.showToast(t("订单模块不存在，请在插件市场中下载"));
	},
});

function toBill() {
	ui.showToast(t("敬请期待"));
}

function toExpert() {
	router.push("/pages/user/expert");
}

function toEdit() {
	router.push("/pages/user/edit");
}

function toMsg() {
	if (module.get("cool-msg")) {
		router.push("/uni_modules/cool-msg/pages/list");
	} else {
		ui.showToast(t("消息模块不存在，请在插件市场中下载"));
	}
}

onPullDownRefresh(async () => {
	await refresh();
	uni.stopPullDownRefresh();
});

onShow(() => {
	refresh();
});
</script>

<style lang="scss" scoped>
$gap: 24rpx;

.page-my {
	padding: $gap;

	.header {
		display: flex;

		.icon {
			display: flex;
			justify-content: center;
			align-items: center;
			height: 60rpx;
			width: 60rpx;
			background-color: rgba(150, 150, 150, 0.1);
			border-radius: 16rpx;
			font-size: 32rpx;
			margin-right: $gap;

			&:last-child {
				margin-left: auto;
				margin-right: 0;
			}
		}
	}

	// 工作台头部样式
	.workspace-header {
		background: #ffffff;
		border-radius: 24rpx;
		padding: 32rpx;
		margin-bottom: 32rpx;
		box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.08);

		.user-section {
			display: flex;
			align-items: flex-start;
			position: relative;
			margin-bottom: 32rpx;

			.user-info {
				flex: 1;
				margin-left: 24rpx;

				.user-name {
					display: flex;
					align-items: center;
					margin-bottom: 16rpx;

					.status-badge {
						margin-left: 16rpx;
						padding: 4rpx 12rpx;
						border-radius: 12rpx;
						background: #10b981;

						&.online {
							background: #10b981;
						}

						.status-text {
							font-size: 20rpx;
							color: #ffffff;
							font-weight: 500;
						}
					}
				}

				.user-details {
					.detail-item {
						display: flex;
						align-items: center;
						margin-bottom: 12rpx;

						&:last-child {
							margin-bottom: 0;
						}
					}
				}
			}

			.edit-icon {
				position: absolute;
				top: 0;
				right: 0;
				padding: 8rpx;
			}
		}

		.stats-section {
			.stats-card {
				display: flex;
				background: #f8fafc;
				border-radius: 20rpx;
				padding: 24rpx 16rpx;
				border: 1px solid #e5e7eb;

				.stat-item {
					flex: 1;
					text-align: center;
					position: relative;

					&:not(:last-child)::after {
						content: "";
						position: absolute;
						right: 0;
						top: 50%;
						transform: translateY(-50%);
						width: 1px;
						height: 60%;
						background: #e5e7eb;
					}

					.stat-value {
						margin-bottom: 8rpx;
					}

					.stat-label {
						opacity: 0.8;
					}
				}
			}
		}
	}

	.user {
		display: flex;
		align-items: center;
		padding: 48rpx 12rpx;

		.det {
			flex: 1;
			margin-left: 32rpx;
		}
	}

	.count {
		display: flex;
		margin-bottom: 32rpx;

		.item {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			flex: 1;

			text {
				&:nth-child(1) {
					font-size: 40rpx;
					margin-bottom: 4rpx;
					font-weight: bold;
				}

				&:nth-child(2) {
					font-size: 24rpx;
					color: $cl-color-info;
				}
			}
		}
	}

	.switch {
		display: flex;
		margin-bottom: 24rpx;

		.item {
			flex: 1;
			border-radius: 24rpx;
			padding: 32rpx;
			background-color: #fff;
			position: relative;

			.inner {
				position: absolute;
				right: 24rpx;
				top: calc(50% - 30rpx);
				transform: scale(0.8);
			}

			&:nth-child(1) {
				margin-right: 12rpx;
			}

			&:nth-child(2) {
				margin-left: 12rpx;
			}
		}
	}

	.status {
		background-color: #fff;
		border-radius: 24rpx;
		padding: 32rpx;
		margin-bottom: 24rpx;

		.list {
			display: flex;

			.item {
				display: flex;
				flex-direction: column;
				align-items: center;
				justify-content: center;
				flex: 1;
				padding: 48rpx 0 24rpx 0;
			}
		}
	}

	.menu {
		:deep(.cl-list-item) {
			padding: 4rpx 6rpx 4rpx 12rpx;
		}
	}
}
</style>

<template>
	<cl-page status-bar-background="transparent">
		<!-- #ifdef MP -->
		<cl-sticky>
			<cl-topbar :show-back="false" :border="false" background-color="transparent" />
		</cl-sticky>
		<!-- #endif -->

		<view class="page-my">
			<!-- 工作台头部信息 -->
			<view class="workspace-header">
				<!-- 点击卡片弹出账号切换 -->
				<view class="user-section" @tap="switcherVisible = true">
					<!-- 头像优先管理员头像，回退微信头像（avatarUrl 字段后端不存在） -->
					<cl-avatar :src="user.info?.admin?.headImg || user.info?.avatar" :size="100" />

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

				<!-- 工作统计卡片（mock,任务系统上线后替换为真实接口） -->
				<view class="stats-section">
					<view class="stats-card">
						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#3B82F6">{{
									workStats.todayTasks
								}}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">今日任务</cl-text>
							</view>
						</view>

						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#10B981">{{
									workStats.completedTasks
								}}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">已完成</cl-text>
							</view>
						</view>

						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#F59E0B">{{
									workStats.pendingTasks
								}}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">待处理</cl-text>
							</view>
						</view>

						<view class="stat-item">
							<view class="stat-value">
								<cl-text :size="36" bold color="#8B5CF6">{{
									workStats.monthlyTasks
								}}</cl-text>
							</view>
							<view class="stat-label">
								<cl-text :size="22" color="#6B7280">本月累计</cl-text>
							</view>
						</view>
					</view>
				</view>
			</view>

			<view class="menu">
				<cl-list :radius="24" :border="false">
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
				</cl-list>
			</view>
		</view>

		<!-- 账号切换弹层 -->
		<account-switch v-model="switcherVisible" />

		<tabbar />
	</cl-page>
</template>

<script lang="ts" setup>
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import { useCool, useStore } from "/@/cool";
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import Tabbar from "./components/tabbar.vue";
import AccountSwitch from "/@/components/account-switch.vue";
import { fallbackMyStats } from "./mock";

const { router } = useCool();
const { user } = useStore();
const { t } = useI18n();

// 账号切换弹层
const switcherVisible = ref(false);

// 工作统计数据（mock 兜底,任务系统上线后替换为真实接口）
const workStats = reactive({ ...fallbackMyStats });

async function refresh() {
	if (user.token) {
		// get 失败时内部已 logout 并跳转登录页，这里吞掉避免未处理异常
		await user.get().catch(() => {});
	} else {
		user.logout();
	}
}

function toExpert() {
	router.push("/pages/user/expert");
}

function toEdit() {
	router.push("/pages/user/edit");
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

	.menu {
		:deep(.cl-list-item) {
			padding: 4rpx 6rpx 4rpx 12rpx;
		}
	}
}
</style>

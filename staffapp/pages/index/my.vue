<template>
	<cl-page status-bar-background="transparent">
		<experience-bar />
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
					<!-- 体验模式：使用本地角色头像；真实登录沿用管理员/微信头像 -->
					<view
						v-if="expPersona"
						class="exp-ava"
						:style="{ background: expPersona.bg, color: expPersona.fg }"
					>
						{{ expPersona.avatarText }}
					</view>
					<!-- 头像优先管理员头像，回退微信头像（avatarUrl 字段后端不存在） -->
					<cl-avatar v-else :src="user.info?.admin?.headImg || user.info?.avatar" :size="100" />

					<view class="user-info">
						<view class="user-name">
							<cl-text :size="32" bold color="#1F2937">{{
								expPersona ? expPersona.name : user.info?.admin?.name || t("未登录")
							}}</cl-text>
						</view>

						<view class="user-details">
							<view class="detail-item" v-if="expPersona">
								<cl-icon name="user" :size="20" color="#6E47B0" />
								<cl-text :size="24" color="#6E47B0" :margin="[8, 0, 0, 0]">
									{{ expPersona.roleLabel }} · 体验模式
								</cl-text>
							</view>

							<view class="detail-item">
								<cl-icon name="phone" :size="20" color="#6B7280" />
								<cl-text :size="24" color="#6B7280" :margin="[8, 0, 0, 0]">
									{{ expPersona ? expPersona.phone : user.info?.phone || "未绑定手机" }}
								</cl-text>
							</view>

							<view class="detail-item" v-if="expPersona || user.info?.dealerName">
								<cl-icon name="shop" :size="20" color="#6B7280" />
								<cl-text :size="24" color="#6B7280" :margin="[8, 0, 0, 0]">
									{{ expPersona ? expPersona.store : user.info?.dealerName }}
								</cl-text>
							</view>

							<view class="detail-item" v-if="!expPersona && user.info?.adminId">
								<cl-icon name="user" :size="20" color="#10B981" />
								<cl-text :size="24" color="#10B981" :margin="[8, 0, 0, 0]">
									已关联管理员账号
								</cl-text>
							</view>
							<view class="detail-item" v-else-if="!expPersona">
								<cl-icon name="warning" :size="20" color="#F59E0B" />
								<cl-text :size="24" color="#F59E0B" :margin="[8, 0, 0, 0]">
									未关联管理员账号
								</cl-text>
							</view>
						</view>
					</view>

					<!-- 编辑入口（阻止冒泡，不触发账号切换）；体验模式隐藏 -->
					<view class="edit-icon" v-if="!expPersona" @tap.stop="toEdit">
						<cl-icon name="edit" :size="24" color="#9CA3AF" />
					</view>
				</view>

				<!-- 企微未绑定轻提醒：本次启动内可关闭，绑定成功后自动隐藏；体验模式不显示 -->
				<qywx-bind-hint
					:visible="qywxBindVisible"
					:loading="qywxBindLoading"
					@bind="onQywxBind"
					@dismiss="dismissQywxBind"
				/>

				<!-- 工作统计卡片（GET /api/staff/stats monthly；接口失败保留 fallbackMyStats） -->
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
					<cl-list-item
						:label="expPersona ? '切换角色' : t('切换账号')"
						@tap="onSwitchTap"
					>
						<template #icon>
							<cl-icon name="user" :size="40" />
						</template>
					</cl-list-item>

					<cl-list-item v-if="expPersona" label="退出体验" @tap="onExitExperience">
						<template #icon>
							<cl-icon name="close" :size="40" />
						</template>
					</cl-list-item>

					<cl-list-item :label="t('美容师')" @tap="toExpert">
						<template #icon>
							<cl-icon name="time" :size="40" />
						</template>
					</cl-list-item>

					<cl-list-item :label="t('我的积分')" @tap="toPoints">
						<template #icon>
							<cl-icon name="favor-fill" :size="40" />
						</template>
					</cl-list-item>

					<!-- 分账结算：员工(美容师/美导)/店长/经销商可见，总部可选只读；非目标角色不显示 -->
					<cl-list-item v-if="settlementVisible" label="分账结算" @tap="toSettlement">
						<template #icon>
							<cl-icon name="wallet-fill" :size="40" />
						</template>
						<text v-if="settlementSummary" class="my-settle-amount">{{
							settlementUnsettledText
						}}</text>
					</cl-list-item>

					<!-- 退出登录：仅真实登录态显示；体验模式走上方「退出体验」，不暴露真实登出 -->
					<cl-list-item v-if="!expPersona" :label="t('退出登录')" @tap="onLogout">
						<template #icon>
							<cl-icon name="exit" :size="40" />
						</template>
					</cl-list-item>
				</cl-list>
			</view>

			<!-- 构建版本号：真实登录态与体验模式都显示，点击查看完整详情 -->
			<view class="version-line" @tap="onShowVersion">
				<text class="version-text">{{ versionLine }}</text>
			</view>
		</view>

		<!-- 账号切换弹层 -->
		<account-switch v-model="switcherVisible" />

		<tabbar />
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import { useCool, useStore } from "/@/cool";
import { computed, reactive, ref } from "vue";
import {
	EXPERIENCE_ROLES_URL,
	exitExperience,
	experience,
	getExperiencePersona,
} from "/@/mock/experience/state";
import { useI18n } from "vue-i18n";
import Tabbar from "./components/tabbar.vue";
import AccountSwitch from "/@/components/account-switch.vue";
import QywxBindHint from "/@/components/qywx-bind-hint.vue";
import { fallbackMyStats } from "./mock";
import {
	getMallStaff,
	mallStaffIdentity,
	mallStaffStats,
	type MallStaffStatsMonthly,
} from "/@/cool/service/mall";
import { MOCK } from "/@/config/mock";
import {
	formatFenGrouped,
	resolveSettlementRole,
	resolveSettlementRoleFromUserInfo,
	sumUnsettledFen,
	type SettlementBatchSummary,
	type SettlementRoleKind,
} from "/@/utils/settlement";
import { loadSettlementSummary } from "/@/utils/settlement-summary";
import { confirmLogout } from "/@/utils/logout";
import {
	APP_VERSION,
	formatVersionDetail,
	formatVersionLine,
} from "/@/utils/app-version";
import { useQywxBindHint } from "/@/hooks/use-qywx-bind";

const { router } = useCool();
const { user } = useStore();
const { t } = useI18n();

// 账号切换弹层
const switcherVisible = ref(false);

// 构建期版本信息（v1.0.<N> · 构建时间 · 短 commit；dirty 显示 -dev）
const versionLine = formatVersionLine(APP_VERSION);

function onShowVersion() {
	uni.showModal({
		title: "版本信息",
		content: formatVersionDetail(APP_VERSION),
		showCancel: false,
		confirmText: "知道了",
	});
}

// 企微未绑定提示条：判定 / 去绑定（企微内直连登录绑定、普通微信内纯引导弹窗）
const {
	visible: qywxBindVisible,
	binding: qywxBindLoading,
	dismiss: dismissQywxBind,
	onBind: onQywxBind,
	onPageShow: onQywxBindPageShow,
} = useQywxBindHint();

// 体验模式：展示本地角色人设，不读写真实登录态
const expPersona = computed(() =>
	experience.active ? getExperiencePersona(experience.role) : null
);

// 工作统计：GET /api/staff/stats 的 monthly 四格；接口失败保留 fallbackMyStats 兜底
const workStats = reactive({ ...fallbackMyStats });

/** 把 monthly 字段填进四格；接口成功但字段缺失按 0 展示（真数据优先于兜底假数）。 */
function applyMonthly(m: MallStaffStatsMonthly | undefined) {
	if (!m) return;
	const num = (v: unknown) => {
		const n = Number(v);
		return Number.isFinite(n) ? n : 0;
	};
	workStats.todayTasks = num(m.todayTasks);
	workStats.completedTasks = num(m.completedTasks);
	workStats.pendingTasks = num(m.pendingTasks);
	workStats.monthlyTasks = num(m.monthlyTasks);
}

async function loadMyStats() {
	if (!user.token && !experience.active) return;
	try {
		const stats = await mallStaffStats();
		applyMonthly(stats?.monthly);
	} catch (err) {
		// 商城会话/接口未就绪：静默保留兜底数据，不打扰工作台
		console.log("工作统计接口不可用,使用兜底数据:", err);
	}
}

// 分账结算入口角色：经销商/店长/美容师(美导)/总部可见
const settlementRole = ref<SettlementRoleKind>(null);
const settlementVisible = computed(() => settlementRole.value !== null);
// 分账入口右侧未结金额（会话级缓存；失败为 null 不展示，不造 0）
const settlementSummary = ref<SettlementBatchSummary | null>(null);
const settlementUnsettledText = computed(() =>
	settlementSummary.value
		? `未结 ${formatFenGrouped(sumUnsettledFen(settlementSummary.value))}`
		: ""
);
async function refreshSettlementSummary() {
	if (!settlementVisible.value) return;
	const roleKey = MOCK ? "guide" : undefined;
	settlementSummary.value = await loadSettlementSummary({ roleKey });
}

async function loadSettlementRole() {
	if (MOCK) {
		settlementRole.value = "employee";
		return;
	}
	if (expPersona.value) {
		settlementRole.value = resolveSettlementRole({
			scope: expPersona.value.scope,
			identities: expPersona.value.identities,
		});
		return;
	}
	try {
		const staff = await mallStaffIdentity();
		const resolved = resolveSettlementRole(staff) || resolveSettlementRole(getMallStaff());
		if (resolved) {
			settlementRole.value = resolved;
			return;
		}
	} catch (e) {
		// 会话未建立：回退用户信息推导
	}
	settlementRole.value = resolveSettlementRoleFromUserInfo(user.info);
}

async function refresh() {
	// 体验模式：不拉真实用户信息、绝不走 logout（会清掉真实登录态）
	if (experience.active) return;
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

// 我的积分（D5-B）：销售积分余额/明细 +「去兑换」跳美丽俱乐部（分包页）
function toPoints() {
	router.push("/pages/points/index");
}

function toSettlement() {
	router.push("/pages/settlement/ledgers");
}

function toEdit() {
	router.push("/pages/user/edit");
}

function onSwitchTap() {
	// 体验模式：打开角色切换弹层（account-switch 内体验态面板）
	switcherVisible.value = true;
}

function onExitExperience() {
	exitExperience();
	uni.reLaunch({ url: EXPERIENCE_ROLES_URL });
}

// 退出登录：二次确认后调用 store logout（清会话并 reLaunch 登录页）
async function onLogout() {
	if (await confirmLogout()) {
		user.logout();
	}
}

onPullDownRefresh(async () => {
	await Promise.all([refresh(), loadMyStats(), loadSettlementRole()]);
	await refreshSettlementSummary();
	uni.stopPullDownRefresh();
});

onShow(async () => {
	await onQywxBindPageShow();
	refresh();
	loadMyStats();
	void loadSettlementRole().then(refreshSettlementSummary);
});
</script>

<style lang="scss" scoped>
$gap: 24rpx;

.exp-ava {
	flex: none;
	width: 100rpx;
	height: 100rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	font-family: $lf-serif;
	font-size: 38rpx;
	font-weight: 600;
}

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

		.my-settle-amount {
			font-size: 26rpx;
			font-weight: 600;
			color: #d97706;
		}
	}

	.version-line {
		margin-top: 32rpx;
		text-align: center;

		.version-text {
			font-size: 22rpx;
			color: $lf-mute;
		}
	}
}
</style>

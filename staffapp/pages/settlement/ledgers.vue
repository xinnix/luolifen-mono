<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">分账明细</text>
					<text class="lf-nav__sub">{{ navSub }}</text>
				</view>
				<view class="lf-nav__right" @tap="toBatches">
					<text class="lf-nav__right-text">结算批次</text>
				</view>
			</view>

			<!-- 汇总卡：待结 / 在批 / 已结金额（与批次列表同风格） -->
			<view class="lf-card summary-card">
				<view class="summary-item">
					<text class="summary-item__label">待结金额</text>
					<text class="summary-item__value is-pending">{{
						formatFen(summary.pendingAmountFen)
					}}</text>
					<text class="summary-item__sub">待结 {{ summary.pendingOrderCount }} 单</text>
				</view>
				<view class="summary-item">
					<text class="summary-item__label">在批金额</text>
					<text class="summary-item__value is-batch">{{ formatFen(inBatchFen) }}</text>
					<text class="summary-item__sub">未放行结算批次</text>
				</view>
				<view class="summary-item">
					<text class="summary-item__label">已结金额</text>
					<text class="summary-item__value is-settled">{{
						formatFen(summary.settledAmountFen)
					}}</text>
					<text class="summary-item__sub">已放行结算</text>
				</view>
			</view>

			<!-- 状态筛选 -->
			<view class="filters">
				<view
					v-for="f in filters"
					:key="f.key"
					class="filters__item"
					:class="{ 'is-on': statusFilter === f.key }"
					@tap="setFilter(f.key)"
				>
					{{ f.label }}
				</view>
			</view>

			<!-- 加载中 / 失败：保持页面骨架，不白屏 -->
			<view v-if="loading" class="lf-card state-card">
				<text class="state-card__text">加载中…</text>
			</view>

			<view
				v-else-if="error"
				class="lf-card state-card"
				:class="{ 'is-tap': retryable }"
				@tap="onErrorTap"
			>
				<text class="state-card__text">{{ error }}</text>
				<text v-if="retryable" class="state-card__retry">点击重试</text>
			</view>

			<view v-else-if="!list.length" class="lf-card state-card">
				<text class="state-card__text">{{ emptyText }}</text>
				<text class="state-card__hint">订单确认收货记账后会出现在这里，可下拉刷新</text>
			</view>

			<template v-else>
				<view
					v-for="it in list"
					:key="it.id"
					class="lf-card ledger-card"
					@tap="openDetail(it)"
				>
					<view class="ledger-card__head">
						<text class="ledger-card__order">订单 {{ it.orderNo || "—" }}</text>
						<view
							class="ledger-card__status"
							:style="{
								background: settlementLedgerStatusTone(it.status).bg,
								color: settlementLedgerStatusTone(it.status).color,
							}"
						>
							<text
								class="ledger-card__status-text"
								:style="{ color: settlementLedgerStatusTone(it.status).color }"
							>
								{{ settlementLedgerStatusLabel(it.status) }}
							</text>
						</view>
					</view>

					<view class="ledger-card__meta-line">
						<text class="ledger-card__time">{{
							formatSettlementTime(it.recordedAt)
						}}</text>
						<text class="ledger-card__source">{{ settlementSourceLabel(it.source) }}</text>
					</view>

					<view class="ledger-card__main">
						<view class="ledger-card__amount-wrap">
							<text class="ledger-card__amount-label">{{ viewerLabel(it) }}</text>
							<text class="ledger-card__amount">{{ viewerAmountText(it) }}</text>
						</view>
						<view class="ledger-card__meta">
							<text class="ledger-card__meta-text"
								>分账基数 {{ formatFen(it.calcBaseFen) }}</text
							>
						</view>
					</view>

					<view v-if="it.shareBatchId || it.shareBatchNo" class="ledger-card__foot">
						<text class="ledger-card__batch"
							>批次 {{ it.shareBatchNo || it.shareBatchId }}</text
						>
						<view
							v-if="it.shareBatchId"
							class="ledger-card__batch-btn"
							@tap.stop="openBatch(it)"
						>
							<text class="ledger-card__batch-btn-text">查看批次</text>
						</view>
					</view>
				</view>

				<view v-if="loadingMore" class="loadmore">
					<text class="loadmore__text">加载中…</text>
				</view>
				<view v-else-if="hasMore" class="loadmore is-tap" @tap="loadMore">
					<text class="loadmore__text">加载更多</text>
				</view>
				<view v-else class="loadmore">
					<text class="loadmore__text">共 {{ total }} 条明细 · 已全部展示</text>
				</view>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onPullDownRefresh, onReachBottom, onShow } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import { MOCK } from "/@/config/mock";
import {
	MallApiError,
	getMallStaff,
	mallGetSettlementLedgers,
	mallStaffIdentity,
} from "/@/cool/service/mall";
import {
	formatFen,
	formatFenGrouped,
	formatSettlementTime,
	normalizeSettlementSummary,
	resolveSettlementRole,
	resolveViewerAmountFen,
	settlementEntrySubtitle,
	settlementLedgerEmptyText,
	settlementLedgerStatusLabel,
	settlementLedgerStatusTone,
	settlementSourceLabel,
	type SettlementBatchSummary,
	type SettlementLedgerItemView,
	type SettlementRoleKind,
} from "/@/utils/settlement";

/**
 * 订单级分账明细列表（item 176，B 方案）：
 * - 顶部汇总卡：待结 / 在批 / 已结（与 batches.vue 同风格）；
 * - 筛选 chips：全部 / 待结 / 在批 / 已结 → GET /api/staff/settlement/ledgers；
 * - 卡片点击进入分账详情，命中批次时可单独「查看批次」。
 * 角色范围由服务端按会话裁决（经销商=本经销商 / 店长=本店 / 美容师·美导=本人 / 总部=全部）。
 */

const PAGE_SIZE = 20;

const filters: Array<{ key: string; label: string }> = [
	{ key: "ALL", label: "全部" },
	{ key: "PENDING", label: "待结" },
	{ key: "IN_BATCH", label: "在批" },
	{ key: "SETTLED", label: "已结" },
];

const role = ref<SettlementRoleKind>(null);
const statusFilter = ref("ALL");
const list = ref<SettlementLedgerItemView[]>([]);
const total = ref(0);
const summary = ref<SettlementBatchSummary>(normalizeSettlementSummary(null));
const loading = ref(true);
const loadingMore = ref(false);
const error = ref("");
const retryable = ref(false);
const page = ref(1);
let requestSeq = 0;

const navSub = computed(
	() => settlementEntrySubtitle(role.value) || "按订单查看分账明细"
);

const inBatchFen = computed(() => summary.value.inBatchAmountFen ?? 0);
const hasMore = computed(() => list.value.length < total.value);
const emptyText = computed(() => settlementLedgerEmptyText(statusFilter.value));

function viewerLabel(it: SettlementLedgerItemView): string {
	return resolveViewerAmountFen(it) != null ? "我分得" : "分账基数";
}

function viewerAmountText(it: SettlementLedgerItemView): string {
	const amount = resolveViewerAmountFen(it);
	return formatFenGrouped(amount != null ? amount : it.calcBaseFen);
}

function classifyError(err: any): { message: string; canRetry: boolean } {
	const status = err instanceof MallApiError ? err.statusCode : Number(err?.statusCode) || 0;
	const code = err instanceof MallApiError ? err.code : String(err?.code || "");
	if (status === 403) {
		return { message: "当前账号无权查看分账明细", canRetry: false };
	}
	if (status === 401 || code === "STAFF_SESSION_EXPIRED") {
		return { message: "登录状态已过期，请重新进入", canRetry: false };
	}
	return {
		message: String(err?.message || "分账明细服务暂不可用，请稍后再试"),
		canRetry: true,
	};
}

/** 当前演示角色（仅 VITE_STAFF_MOCK=1 时动态加载） */
async function resolveMockRoleKey(): Promise<string> {
	try {
		const ctx: any = await import("/@/mock/context");
		return String(ctx?.demo?.role || "guide");
	} catch (e) {
		return "guide";
	}
}

async function resolveRole(): Promise<SettlementRoleKind> {
	if (MOCK) {
		// 演示模式：按演示角色（guide/manager/dealer）映射
		const ctx: any = await import("/@/mock/context");
		const key = String(ctx?.demo?.role || "guide");
		if (key === "dealer") return "dealer";
		if (key === "manager") return "manager";
		return "employee";
	}
	try {
		const staff = await mallStaffIdentity();
		const resolved = resolveSettlementRole(staff);
		if (resolved) return resolved;
	} catch (e) {
		// 会话未建立：回退读本地会话
	}
	return resolveSettlementRole(getMallStaff());
}

async function fetchPage(pageNo: number) {
	const seq = ++requestSeq;
	if (pageNo === 1) {
		loading.value = true;
		error.value = "";
		retryable.value = false;
	} else {
		loadingMore.value = true;
	}
	try {
		const currentRole = role.value || (await resolveRole());
		role.value = currentRole;
		let result;
		if (MOCK) {
			const mockKey = await resolveMockRoleKey();
			const mod: any = await import("/@/mock/settlement");
			result = mod.mockSettlementLedgers(mockKey, {
				status: statusFilter.value,
				page: pageNo,
				pageSize: PAGE_SIZE,
			});
		} else {
			result = await mallGetSettlementLedgers({
				status: statusFilter.value || "ALL",
				page: pageNo,
				pageSize: PAGE_SIZE,
			});
		}
		if (seq !== requestSeq) return;
		page.value = pageNo;
		if (pageNo === 1) {
			list.value = result.list;
		} else {
			list.value = [...list.value, ...result.list];
		}
		total.value = result.total;
		summary.value = result.summary;
	} catch (err: any) {
		if (seq !== requestSeq) return;
		if (pageNo === 1) {
			const classified = classifyError(err);
			list.value = [];
			total.value = 0;
			error.value = classified.message;
			retryable.value = classified.canRetry;
		} else {
			uni.showToast({ title: err?.message || "加载更多失败", icon: "none" });
		}
	} finally {
		if (seq === requestSeq) {
			loading.value = false;
			loadingMore.value = false;
		}
	}
}

async function load() {
	if (!role.value) {
		role.value = await resolveRole();
	}
	await fetchPage(1);
}

function onErrorTap() {
	if (retryable.value) load();
}

function setFilter(key: string) {
	if (statusFilter.value === key) return;
	statusFilter.value = key;
	list.value = [];
	total.value = 0;
	void fetchPage(1);
}

function loadMore() {
	if (loading.value || loadingMore.value || !hasMore.value) return;
	void fetchPage(page.value + 1);
}

function openDetail(it: SettlementLedgerItemView) {
	if (!it.id) return;
	uni.navigateTo({
		url: `/pages/settlement/detail?id=${encodeURIComponent(it.id)}`,
	});
}

function openBatch(it: SettlementLedgerItemView) {
	if (!it.shareBatchId) return;
	uni.navigateTo({
		url: `/pages/settlement/batch-detail?id=${encodeURIComponent(it.shareBatchId)}`,
	});
}

function toBatches() {
	uni.navigateTo({ url: "/pages/settlement/batches" });
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/today" }),
	});
}

onShow(() => {
	// 每次回到列表都刷新（详情页操作后状态可能变化）
	void load();
});

onPullDownRefresh(async () => {
	await load();
	uni.stopPullDownRefresh();
});

onReachBottom(() => {
	loadMore();
});
</script>

<style lang="scss" scoped>
.lf-page {
	min-height: 100vh;
	background-color: #f6f5f8;
	padding: 24rpx 32rpx 60rpx;
	box-sizing: border-box;
}

.lf-nav {
	display: flex;
	align-items: center;
	gap: 20rpx;
	padding: 16rpx 0 28rpx;
}

.lf-nav__back {
	padding: 8rpx;
}

.lf-nav__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 6rpx;
}

.lf-nav__title {
	font-size: 36rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.lf-nav__sub {
	font-size: 24rpx;
	color: #8a8a92;
}

.lf-nav__right {
	flex: none;
	padding: 10rpx 22rpx;
	border-radius: 999rpx;
	background: #f1eaf9;
	border: 1rpx solid #d9c7f0;
}

.lf-nav__right:active {
	opacity: 0.7;
}

.lf-nav__right-text {
	font-size: 24rpx;
	font-weight: 600;
	color: #6e47b0;
}

.lf-card {
	background: #ffffff;
	border-radius: 24rpx;
	padding: 32rpx;
	margin-bottom: 24rpx;
}

/* 汇总卡 */
.summary-card {
	display: flex;
	align-items: stretch;
	gap: 12rpx;
	padding: 28rpx 16rpx;
}

.summary-item {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8rpx;
	text-align: center;

	& + .summary-item {
		border-left: 1rpx solid #f2f2f5;
	}
}

.summary-item__label {
	font-size: 22rpx;
	color: #8a8a92;
}

.summary-item__value {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
	word-break: break-all;

	&.is-pending {
		color: #d97706;
	}

	&.is-batch {
		color: #6e47b0;
	}

	&.is-settled {
		color: #16a34a;
	}
}

.summary-item__sub {
	font-size: 20rpx;
	color: #a5a5ad;
}

/* 状态筛选 */
.filters {
	display: flex;
	gap: 16rpx;
	margin-bottom: 24rpx;
	overflow-x: auto;
}

.filters__item {
	flex: none;
	padding: 12rpx 28rpx;
	border-radius: 999rpx;
	background: #ffffff;
	border: 1rpx solid #e6e6ec;
	font-size: 24rpx;
	color: #5a5a62;
}

.filters__item.is-on {
	background: #f1eaf9;
	border-color: #d9c7f0;
	color: #6e47b0;
	font-weight: 600;
}

/* 状态卡 */
.state-card {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
	align-items: center;
	padding: 64rpx 32rpx;
}

.state-card.is-tap:active {
	opacity: 0.7;
}

.state-card__text {
	font-size: 28rpx;
	color: #5a5a62;
	text-align: center;
}

.state-card__retry {
	font-size: 26rpx;
	color: #6e47b0;
	font-weight: 600;
}

.state-card__hint {
	font-size: 22rpx;
	color: #a5a5ad;
	text-align: center;
}

/* 流水卡 */
.ledger-card {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
}

.ledger-card:active {
	opacity: 0.85;
}

.ledger-card__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
}

.ledger-card__order {
	flex: 1;
	min-width: 0;
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
	font-family: monospace;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ledger-card__status {
	flex: none;
	padding: 8rpx 20rpx;
	border-radius: 999rpx;
}

.ledger-card__status-text {
	font-size: 22rpx;
	font-weight: 600;
}

.ledger-card__meta-line {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
}

.ledger-card__time {
	font-size: 22rpx;
	color: #a5a5ad;
}

.ledger-card__source {
	font-size: 22rpx;
	color: #8a8a92;
}

.ledger-card__main {
	display: flex;
	align-items: flex-end;
	justify-content: space-between;
	gap: 16rpx;
}

.ledger-card__amount-wrap {
	display: flex;
	flex-direction: column;
	gap: 4rpx;
}

.ledger-card__amount-label {
	font-size: 22rpx;
	color: #8a8a92;
}

.ledger-card__amount {
	font-size: 44rpx;
	font-weight: 700;
	color: #2a2a2e;
	line-height: 1.15;
}

.ledger-card__meta {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 6rpx;
}

.ledger-card__meta-text {
	font-size: 22rpx;
	color: #8a8a92;
}

.ledger-card__foot {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
	padding-top: 16rpx;
	border-top: 1rpx solid #f2f2f5;
}

.ledger-card__batch {
	flex: 1;
	min-width: 0;
	font-size: 24rpx;
	color: #5a5a62;
	font-family: monospace;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ledger-card__batch-btn {
	flex: none;
	padding: 8rpx 22rpx;
	border-radius: 999rpx;
	background: #f1eaf9;
}

.ledger-card__batch-btn:active {
	opacity: 0.7;
}

.ledger-card__batch-btn-text {
	font-size: 22rpx;
	font-weight: 600;
	color: #6e47b0;
}

.loadmore {
	text-align: center;
	padding: 12rpx 0 20rpx;
}

.loadmore.is-tap:active {
	opacity: 0.7;
}

.loadmore__text {
	font-size: 22rpx;
	color: #a5a5ad;
}
</style>

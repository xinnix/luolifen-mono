<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">分账结算</text>
					<text class="lf-nav__sub">{{ navSub }}</text>
				</view>
			</view>

			<!-- 汇总卡：待结 / 在批 / 已结金额 -->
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
				<text class="state-card__hint">总部生成结算批次后会出现在这里，可下拉刷新</text>
			</view>

			<template v-else>
				<view
					v-for="b in list"
					:key="b.id"
					class="lf-card batch-card"
					@tap="openBatch(b)"
				>
					<view class="batch-card__head">
						<view class="batch-card__title-wrap">
							<text class="batch-card__name">{{ b.beneficiaryName || "未命名受益方" }}</text>
							<view class="batch-card__type">
								<text class="batch-card__type-text">{{ beneficiaryTypeLabel(b.beneficiaryType) }}</text>
							</view>
						</view>
						<view
							class="batch-card__status"
							:style="{ background: batchStatusTone(b.status).bg, color: batchStatusTone(b.status).color }"
						>
							<text
								class="batch-card__status-text"
								:style="{ color: batchStatusTone(b.status).color }"
							>
								{{ batchStatusLabel(b.status) }}
							</text>
						</view>
					</view>

					<text class="batch-card__no">批次号 {{ b.batchNo || "—" }}</text>

					<view class="batch-card__main">
						<view class="batch-card__amount-wrap">
							<text class="batch-card__amount-label">应结合计</text>
							<text class="batch-card__amount">{{ formatFen(b.totalAmountFen) }}</text>
						</view>
						<view class="batch-card__meta">
							<text class="batch-card__meta-text">{{ b.orderCount }} 单</text>
							<text v-if="periodText(b)" class="batch-card__meta-text">{{ periodText(b) }}</text>
						</view>
					</view>

					<view class="batch-card__foot">
						<text class="batch-card__invoice">{{ batchInvoiceSummary(b) }}</text>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
				</view>

				<view v-if="loadingMore" class="loadmore">
					<text class="loadmore__text">加载中…</text>
				</view>
				<view v-else-if="hasMore" class="loadmore is-tap" @tap="loadMore">
					<text class="loadmore__text">加载更多</text>
				</view>
				<view v-else class="loadmore">
					<text class="loadmore__text">共 {{ total }} 个批次 · 已全部展示</text>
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
	mallGetSettlementBatches,
	mallStaffIdentity,
} from "/@/cool/service/mall";
import {
	batchInvoiceSummary,
	batchStatusLabel,
	batchStatusTone,
	beneficiaryTypeLabel,
	formatFen,
	formatSettlementDate,
	normalizeSettlementSummary,
	resolveSettlementRole,
	sumInBatchFen,
	settlementEntrySubtitle,
	type SettlementBatchSummary,
	type SettlementBatchView,
	type SettlementRoleKind,
} from "/@/utils/settlement";

/**
 * 分账结算批次列表（员工端 / 店长端 / 经销商端共用）：
 * - 经销商：看本经销商结算批次，可对 DRAFT 批次提交发票（详情页）
 * - 店长：看本门店结算批次，可对 DRAFT 批次提交发票（详情页）
 * - 美容师/美导：只读本人结算批次与明细
 * - 总部：只读全部（可选）
 * 数据走 mallGetSettlementBatches → GET /api/staff/settlement/batches。
 */

const PAGE_SIZE = 20;

const filters: Array<{ key: string; label: string }> = [
	{ key: "", label: "全部" },
	{ key: "DRAFT", label: "待开票" },
	{ key: "INVOICED", label: "待放行" },
	{ key: "SETTLED", label: "已结算" },
];

const role = ref<SettlementRoleKind>(null);
const statusFilter = ref("");
const list = ref<SettlementBatchView[]>([]);
const total = ref(0);
const summary = ref<SettlementBatchSummary>(normalizeSettlementSummary(null));
/** 在批金额（分）：无筛选时从列表汇总并缓存，避免切筛选后丢失 */
const inBatchCache = ref<number | null>(null);
const loading = ref(true);
const loadingMore = ref(false);
const error = ref("");
const retryable = ref(false);
const page = ref(1);
let requestSeq = 0;

const navSub = computed(
	() => settlementEntrySubtitle(role.value) || "结算批次与发票"
);

const inBatchFen = computed(() => {
	if (summary.value.inBatchAmountFen != null) return summary.value.inBatchAmountFen;
	return inBatchCache.value ?? 0;
});

const hasMore = computed(() => list.value.length < total.value);

const emptyText = computed(() => {
	if (statusFilter.value === "DRAFT") return "暂无待开票的结算批次";
	if (statusFilter.value === "INVOICED") return "暂无待放行的结算批次";
	if (statusFilter.value === "SETTLED") return "暂无已结算的结算批次";
	return "暂无结算批次";
});

function periodText(b: SettlementBatchView): string {
	if (!b.periodStart && !b.periodEnd) return "";
	const start = b.periodStart ? formatSettlementDate(b.periodStart) : "";
	const end = b.periodEnd ? formatSettlementDate(b.periodEnd) : "";
	if (start && end) return `${start} ~ ${end}`;
	return start || end;
}

function classifyError(err: any): { message: string; canRetry: boolean } {
	const status = err instanceof MallApiError ? err.statusCode : Number(err?.statusCode) || 0;
	const code = err instanceof MallApiError ? err.code : String(err?.code || "");
	if (status === 403) {
		return { message: "当前账号无权查看分账结算", canRetry: false };
	}
	if (status === 401 || code === "STAFF_SESSION_EXPIRED") {
		return { message: "登录状态已过期，请重新进入", canRetry: false };
	}
	return {
		message: String(err?.message || "分账结算服务暂不可用，请稍后再试"),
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
			result = mod.mockSettlementList(mockKey, {
				status: statusFilter.value,
				page: pageNo,
				pageSize: PAGE_SIZE,
			});
		} else {
			result = await mallGetSettlementBatches({
				status: statusFilter.value || undefined,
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
		if (!statusFilter.value && result.summary.inBatchAmountFen == null) {
			inBatchCache.value = sumInBatchFen(result.list);
		}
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

function openBatch(b: SettlementBatchView) {
	if (!b.id) return;
	uni.navigateTo({
		url: `/pages/settlement/batch-detail?id=${encodeURIComponent(b.id)}`,
	});
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/today" }),
	});
}

onShow(() => {
	// 每次回到列表都刷新（详情页提交发票后状态会变化）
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

/* 批次卡 */
.batch-card {
	display: flex;
	flex-direction: column;
	gap: 14rpx;
}

.batch-card:active {
	opacity: 0.85;
}

.batch-card__head {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 16rpx;
}

.batch-card__title-wrap {
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 12rpx;
	flex-wrap: wrap;
}

.batch-card__name {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	max-width: 420rpx;
}

.batch-card__type {
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #f6f6f8;
}

.batch-card__type-text {
	font-size: 20rpx;
	color: #5a5a62;
}

.batch-card__status {
	flex: none;
	padding: 8rpx 20rpx;
	border-radius: 999rpx;
}

.batch-card__status-text {
	font-size: 22rpx;
	font-weight: 600;
}

.batch-card__no {
	font-size: 22rpx;
	color: #a5a5ad;
	font-family: monospace;
}

.batch-card__main {
	display: flex;
	align-items: flex-end;
	justify-content: space-between;
	gap: 16rpx;
}

.batch-card__amount-wrap {
	display: flex;
	flex-direction: column;
	gap: 4rpx;
}

.batch-card__amount-label {
	font-size: 22rpx;
	color: #8a8a92;
}

.batch-card__amount {
	font-size: 44rpx;
	font-weight: 700;
	color: #2a2a2e;
	line-height: 1.15;
}

.batch-card__meta {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 6rpx;
}

.batch-card__meta-text {
	font-size: 22rpx;
	color: #8a8a92;
}

.batch-card__foot {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
	padding-top: 16rpx;
	border-top: 1rpx solid #f2f2f5;
}

.batch-card__invoice {
	flex: 1;
	min-width: 0;
	font-size: 24rpx;
	color: #5a5a62;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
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

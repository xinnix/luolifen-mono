<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">我的积分</text>
					<text class="lf-nav__sub">销售积分 · 明细 · 去兑换</text>
				</view>
			</view>

			<!-- 余额卡 -->
			<view class="lf-card balance-card">
				<text class="balance-card__label">销售积分余额</text>
				<text class="balance-card__value">{{ summary ? summary.balance : "—" }}</text>
				<text class="balance-card__sub">
					{{ summary ? `累计获得 ${summary.totalEarned}` : "" }}
				</text>
			</view>

			<!-- 去兑换 -->
			<view class="lf-card redeem-card" @tap="toRedeem">
				<view class="redeem-card__main">
					<text class="redeem-card__title">去兑换</text>
					<text class="redeem-card__desc">用销售积分在美丽俱乐部商城兑换礼品</text>
				</view>
				<view class="redeem-card__arrow" />
			</view>

			<!-- 明细 -->
			<view class="lf-card ledger-card">
				<text class="ledger-card__title">积分明细</text>

				<view v-if="loading" class="ledger-card__state">加载中…</view>

				<view v-else-if="error" class="ledger-card__state is-error" @tap="reload">
					{{ error }}
					<text class="ledger-card__retry">点击重试</text>
				</view>

				<view v-else-if="items.length === 0" class="ledger-card__state">暂无积分记录</view>

				<template v-else>
					<view v-for="(row, i) in items" :key="row.id" class="ledger-row">
						<view class="ledger-row__main">
							<text class="ledger-row__type">{{ typeLabel(row) }}</text>
							<text class="ledger-row__time">{{ formatDateTime(row.createdAt) }}</text>
						</view>
						<view class="ledger-row__side">
							<text
								class="ledger-row__amount"
								:class="row.amount >= 0 ? 'is-earn' : 'is-spend'"
							>
								{{ row.amount >= 0 ? "+" : "" }}{{ row.amount }}
							</text>
							<text class="ledger-row__balance">余额 {{ row.balanceAfter }}</text>
						</view>
					</view>

					<view v-if="hasMore" class="ledger-card__more" @tap="loadMore">
						{{ loadingMore ? "加载中…" : "加载更多" }}
					</view>
					<view v-else class="ledger-card__end">没有更多了</view>
				</template>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { onShow } from "@dcloudio/uni-app";
import { computed, ref } from "vue";
import { formatDateTime } from "/@/utils/datetime";
import {
	mallStaffPoints,
	mallStaffPointsLedger,
	goMeiliclubPointsMall,
	type MallStaffPointsSummary,
	type MallStaffPointsLedgerItem
} from "/@/cool/service/mall";

/**
 * 员工「我的积分」（D5-B）：销售积分唯一事实源在美丽俱乐部（D5-A staff_points_*），
 * 本页走商城会话只读（余额/明细分页）；兑换在美丽俱乐部商城内完成，
 * 「去兑换」经 navigateToMiniProgram extraData 交接会话（见 mall.ts goMeiliclubPointsMall）。
 */

const PAGE_SIZE = 20;

const summary = ref<MallStaffPointsSummary | null>(null);
const items = ref<MallStaffPointsLedgerItem[]>([]);
const page = ref(1);
const total = ref(0);
const loading = ref(true);
const loadingMore = ref(false);
const error = ref("");

const hasMore = computed(() => items.value.length < total.value);

/** 来源摘要：type+sourceType 组合转中文（端点不回传手机号/客户信息） */
function typeLabel(row: MallStaffPointsLedgerItem): string {
	if (row.type === "REDEEM") return "礼品兑换";
	if (row.type === "IMPORT") return "存量导入";
	if (row.type === "REVOKE") return "退货扣回";
	switch (row.sourceType) {
		case "CLAIM":
			return "一物一码核销";
		case "VERIFY":
			return "码校验";
		case "ACTIVATE":
			return "激活入账";
		case "RETURN":
			return "退货扣回";
		default:
			return "积分入账";
	}
}

async function loadSummary() {
	try {
		summary.value = await mallStaffPoints();
	} catch (e: any) {
		// 余额拉取失败不阻塞明细，卡片展示 —
		summary.value = null;
	}
}

async function loadPage(p: number): Promise<boolean> {
	const res = await mallStaffPointsLedger(p, PAGE_SIZE);
	total.value = res.total;
	if (p === 1) {
		items.value = res.items;
	} else {
		items.value = items.value.concat(res.items);
	}
	page.value = p;
	return items.value.length < res.total;
}

async function reload() {
	loading.value = true;
	error.value = "";
	try {
		await Promise.all([loadSummary(), loadPage(1)]);
	} catch (e: any) {
		error.value = e?.message || "加载失败，请稍后再试";
	} finally {
		loading.value = false;
	}
}

async function loadMore() {
	if (loadingMore.value) return;
	loadingMore.value = true;
	try {
		await loadPage(page.value + 1);
	} catch (e: any) {
		uni.showToast({ title: e?.message || "加载失败", icon: "none" });
	} finally {
		loadingMore.value = false;
	}
}

function toRedeem() {
	goMeiliclubPointsMall();
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/index" })
	});
}

onShow(() => {
	reload();
});
</script>

<style lang="scss" scoped>
.lf-page {
	min-height: 100vh;
	background-color: #f6f5f8;
	padding: 24rpx 32rpx 60rpx;
	box-sizing: border-box;
}

/* 导航（照 store-visit 自绘形态） */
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

/* 卡片基形（照 store-visit lf-card） */
.lf-card {
	background: #ffffff;
	border-radius: 24rpx;
	padding: 32rpx;
	margin-bottom: 24rpx;
}

/* 余额卡（紫渐变，同商城员工余额卡语言） */
.balance-card {
	display: flex;
	flex-direction: column;
	gap: 10rpx;
	background: linear-gradient(135deg, #6e47b0 0%, #8b64c4 100%);
}

.balance-card__label {
	font-size: 24rpx;
	color: rgba(255, 255, 255, 0.8);
}

.balance-card__value {
	font-size: 80rpx;
	font-weight: 700;
	color: #ffffff;
	line-height: 1.1;
}

.balance-card__sub {
	font-size: 24rpx;
	color: rgba(255, 255, 255, 0.72);
}

/* 去兑换 */
.redeem-card {
	display: flex;
	align-items: center;
	justify-content: space-between;

	&:active {
		opacity: 0.8;
	}
}

.redeem-card__main {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.redeem-card__title {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.redeem-card__desc {
	font-size: 24rpx;
	color: #8a8a92;
}

.redeem-card__arrow {
	width: 16rpx;
	height: 16rpx;
	border-top: 4rpx solid #c9c9d0;
	border-right: 4rpx solid #c9c9d0;
	transform: rotate(45deg);
	flex-shrink: 0;
}

/* 明细 */
.ledger-card__title {
	display: block;
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
	margin-bottom: 20rpx;
}

.ledger-card__state {
	padding: 60rpx 0;
	text-align: center;
	font-size: 26rpx;
	color: #8a8a92;
	display: flex;
	flex-direction: column;
	gap: 12rpx;
	align-items: center;

	&.is-error {
		color: #dc2626;
	}
}

.ledger-card__retry {
	font-size: 24rpx;
	color: #6e47b0;
	font-weight: 600;
}

.ledger-card__more {
	padding: 24rpx 0 4rpx;
	text-align: center;
	font-size: 26rpx;
	color: #6e47b0;
	font-weight: 600;
}

.ledger-card__end {
	padding: 24rpx 0 4rpx;
	text-align: center;
	font-size: 24rpx;
	color: #b9b9c2;
}

.ledger-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
	padding: 20rpx 0;
	border-bottom: 2rpx solid rgba(42, 42, 46, 0.06);

	&:last-of-type {
		border-bottom: none;
	}
}

.ledger-row__main {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
	min-width: 0;
}

.ledger-row__type {
	font-size: 28rpx;
	color: #2a2a2e;
	font-weight: 600;
}

.ledger-row__time {
	font-size: 22rpx;
	color: #8a8a92;
}

.ledger-row__side {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 8rpx;
	flex-shrink: 0;
}

.ledger-row__amount {
	font-size: 30rpx;
	font-weight: 700;

	&.is-earn {
		color: #059669;
	}

	&.is-spend {
		color: #dc2626;
	}
}

.ledger-row__balance {
	font-size: 22rpx;
	color: #8a8a92;
}
</style>

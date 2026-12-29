<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">分账详情</text>
					<text class="lf-nav__sub">订单确认收货后的记账分账</text>
				</view>
			</view>

			<!-- 加载中 / 失败：任何情况都保持页面骨架，不白屏 -->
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

			<template v-else-if="detail">
				<!-- 当前查看人高亮 -->
				<view class="lf-card hero-card">
					<view class="hero-card__head">
						<view class="hero-card__role">
							<text class="hero-card__role-text">{{ viewerRoleText }}</text>
						</view>
						<view
							class="hero-card__status"
							:style="{ background: statusTone.bg, color: statusTone.color }"
						>
							<text class="hero-card__status-text" :style="{ color: statusTone.color }">
								{{ statusText }}
							</text>
						</view>
					</view>
					<template v-if="viewerAmount != null">
						<text class="hero-card__label">您分得</text>
						<text class="hero-card__amount">{{ formatFen(viewerAmount) }}</text>
					</template>
					<template v-else>
						<text class="hero-card__label">分账基数</text>
						<text class="hero-card__amount">{{ formatFen(detail.calcBaseFen) }}</text>
					</template>
					<text class="hero-card__order">订单 {{ detail.orderNo }}</text>
				</view>

				<!-- 订单信息 -->
				<view class="lf-card info-card">
					<text class="info-card__title">订单信息</text>
					<view class="kv-row">
						<text class="kv-row__label">订单号</text>
						<text class="kv-row__value">{{ detail.orderNo }}</text>
					</view>
					<view class="kv-row">
						<text class="kv-row__label">订单来源</text>
						<text class="kv-row__value">{{ sourceText }}</text>
					</view>
					<view class="kv-row">
						<text class="kv-row__label">分账基数</text>
						<text class="kv-row__value">{{ formatFen(detail.calcBaseFen) }}</text>
					</view>
					<template v-if="showFee">
						<view class="kv-row">
							<text class="kv-row__label">手续费（{{ formatFeeRateBps(feeRateBps) }}）</text>
							<text class="kv-row__value">{{ formatFen(feeAmountFen) }}</text>
						</view>
						<view class="kv-row">
							<text class="kv-row__label">可分配基数</text>
							<text class="kv-row__value">{{ formatFen(distributableBaseFen) }}</text>
						</view>
					</template>
				</view>

				<!-- 分账明细 -->
				<view class="lf-card info-card">
					<text class="info-card__title">分账明细</text>
					<view class="share-row" :class="{ 'is-self': detail.viewerRole === 'DEALER' }">
						<view class="share-row__main">
							<text class="share-row__name">{{ detail.dealerName || "经销商" }}</text>
							<text class="share-row__sub">经销商 · {{ formatRateBps(detail.dealerRateBps) }}</text>
						</view>
						<text class="share-row__amount">{{ formatFen(detail.dealerAmountFen) }}</text>
					</view>
					<view class="share-row" :class="{ 'is-self': detail.viewerRole === 'STORE' }">
						<view class="share-row__main">
							<text class="share-row__name">{{ detail.storeName || "门店" }}</text>
							<text class="share-row__sub">门店 · {{ formatRateBps(detail.storeRateBps) }}</text>
						</view>
						<text class="share-row__amount">{{ formatFen(detail.storeAmountFen) }}</text>
					</view>
					<view
						v-if="showBeauticianRow"
						class="share-row"
						:class="{ 'is-self': detail.viewerRole === 'BEAUTICIAN' }"
					>
						<view class="share-row__main">
							<text class="share-row__name">美容师</text>
							<text class="share-row__sub">美容师 · {{ formatRateBps(detail.beauticianRateBps) }}</text>
						</view>
						<text class="share-row__amount">{{ formatFen(detail.beauticianAmountFen) }}</text>
					</view>
					<view class="share-row">
						<view class="share-row__main">
							<text class="share-row__name">品牌</text>
							<text class="share-row__sub">品牌留存</text>
						</view>
						<text class="share-row__amount">{{ formatFen(detail.brandAmountFen) }}</text>
					</view>
				</view>

				<!-- 状态与时间 -->
				<view class="lf-card info-card">
					<text class="info-card__title">状态与时间</text>
					<view class="kv-row">
						<text class="kv-row__label">当前状态</text>
						<text class="kv-row__value" :style="{ color: statusTone.color }">{{ statusText }}</text>
					</view>
					<view class="kv-row">
						<text class="kv-row__label">记录时间</text>
						<text class="kv-row__value">{{ formatSettlementTime(detail.recordedAt) }}</text>
					</view>
					<view v-if="detail.settledAt" class="kv-row">
						<text class="kv-row__label">结算时间</text>
						<text class="kv-row__value">{{ formatSettlementTime(detail.settledAt) }}</text>
					</view>
					<view v-if="detail.settleNote" class="kv-row">
						<text class="kv-row__label">备注</text>
						<text class="kv-row__value">{{ detail.settleNote }}</text>
					</view>
				</view>

				<text class="footnote">本页为记账分账展示，实际资金结算以线下为准</text>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onLoad, onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import {
	MallApiError,
	mallStaffProfitSharingLedger,
	type MallStaffProfitSharingLedgerDetail,
} from "/@/cool/service/mall";
import {
	formatFen,
	formatFeeRateBps,
	formatRateBps,
	formatSettlementTime,
	settlementSourceLabel,
	settlementStatusLabel,
	settlementStatusTone,
	hasBeauticianShare,
	hasSettlementFee,
	resolveDistributableBaseFen,
	resolveViewerAmountFen,
	viewerRoleLabel,
} from "/@/utils/settlement";

/**
 * 分账详情页（item 121）：
 * 企微应用消息模板卡片 pagepath = pages/settlement/detail?id=<ledgerId>。
 * 数据走 mallStaffProfitSharingLedger → GET /api/staff/settlement/ledger/:id。
 * 403 无权查看 / 404 记录不存在 / 401 会话过期分别给明确文案，不重试、不吞错。
 */

const ledgerId = ref("");
const loading = ref(true);
const error = ref("");
/** 仅网络/服务端临时错误允许点击重试；403/404/401/参数缺失不提供重试 */
const retryable = ref(false);
const detail = ref<MallStaffProfitSharingLedgerDetail | null>(null);
let requestSeq = 0;

const statusText = computed(() => settlementStatusLabel(detail.value?.status));
const statusTone = computed(() => settlementStatusTone(detail.value?.status));
const sourceText = computed(() => settlementSourceLabel(detail.value?.source));
const viewerRoleText = computed(() => viewerRoleLabel(detail.value?.viewerRole));
/** 美容师视角：顶部金额优先 viewerAmountFen，缺失时回退 beauticianAmountFen */
const viewerAmount = computed(() => resolveViewerAmountFen(detail.value));
/** 仅当规则/字段存在时展示美容师分账行（老数据不展示） */
const showBeauticianRow = computed(() => hasBeauticianShare(detail.value));
/** 手续费/可分配基数：仅手续费或费率 > 0 时展示（老数据不新增噪音行） */
const showFee = computed(() => hasSettlementFee(detail.value));
const feeRateBps = computed(() => {
	const n = Number(detail.value?.feeRateBps);
	return Number.isFinite(n) ? n : 0;
});
const feeAmountFen = computed(() => {
	const n = Number(detail.value?.feeAmountFen);
	return Number.isFinite(n) ? n : 0;
});
const distributableBaseFen = computed(() => resolveDistributableBaseFen(detail.value));

function classifyError(err: any): { message: string; canRetry: boolean } {
	const status =
		err instanceof MallApiError ? err.statusCode : Number(err?.statusCode) || 0;
	const code = err instanceof MallApiError ? err.code : String(err?.code || "");
	if (status === 403) {
		return { message: "无权查看该分账记录", canRetry: false };
	}
	if (status === 404) {
		return { message: "分账记录不存在或已失效", canRetry: false };
	}
	if (status === 401 || code === "STAFF_SESSION_EXPIRED") {
		return { message: "登录状态已过期，请重新进入", canRetry: false };
	}
	return {
		message: String(err?.message || "分账服务暂不可用，请稍后再试"),
		canRetry: true,
	};
}

async function load() {
	const id = ledgerId.value;
	if (!id) {
		loading.value = false;
		error.value = "参数缺失，无法查看分账详情";
		retryable.value = false;
		detail.value = null;
		return;
	}
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	retryable.value = false;
	try {
		const res = await mallStaffProfitSharingLedger(id);
		if (seq !== requestSeq) return;
		detail.value = res;
		loading.value = false;
	} catch (err: any) {
		if (seq !== requestSeq) return;
		const classified = classifyError(err);
		detail.value = null;
		error.value = classified.message;
		retryable.value = classified.canRetry;
		loading.value = false;
	}
}

function onErrorTap() {
	if (retryable.value) load();
}

onLoad((options: any) => {
	// uni H5 会对 query 再编一层，统一 decode 还原
	const dec = (v: any) => {
		const s = String(v || "").trim();
		try {
			return s.includes("%") ? decodeURIComponent(s) : s;
		} catch (e) {
			return s;
		}
	};
	ledgerId.value = dec(options?.id);
});

onShow(() => {
	load();
});

onPullDownRefresh(async () => {
	await load();
	uni.stopPullDownRefresh();
});

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/index" }),
	});
}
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

/* 状态卡（加载/失败） */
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

/* 查看人高亮卡 */
.hero-card {
	display: flex;
	flex-direction: column;
	gap: 10rpx;
}

.hero-card__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
}

.hero-card__role {
	padding: 8rpx 22rpx;
	border-radius: 999rpx;
	background: #f1eaf9;
}

.hero-card__role-text {
	font-size: 24rpx;
	font-weight: 600;
	color: #6e47b0;
}

.hero-card__status {
	padding: 8rpx 22rpx;
	border-radius: 999rpx;
}

.hero-card__status-text {
	font-size: 24rpx;
	font-weight: 600;
}

.hero-card__label {
	margin-top: 12rpx;
	font-size: 24rpx;
	color: #8a8a92;
}

.hero-card__amount {
	font-size: 64rpx;
	font-weight: 700;
	color: #2a2a2e;
	line-height: 1.15;
}

.hero-card__order {
	font-size: 22rpx;
	color: #a5a5ad;
}

/* 信息卡 */
.info-card {
	display: flex;
	flex-direction: column;
	gap: 4rpx;
}

.info-card__title {
	font-size: 28rpx;
	font-weight: 700;
	color: #2a2a2e;
	margin-bottom: 12rpx;
}

.kv-row {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 24rpx;
	padding: 18rpx 0;

	& + .kv-row {
		border-top: 1rpx solid #f2f2f5;
	}
}

.kv-row__label {
	flex: none;
	font-size: 26rpx;
	color: #8a8a92;
}

.kv-row__value {
	flex: 1;
	min-width: 0;
	text-align: right;
	font-size: 26rpx;
	font-weight: 500;
	color: #2a2a2e;
	word-break: break-all;
}

/* 分账明细行 */
.share-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
	padding: 22rpx 0;
	border-radius: 16rpx;

	& + .share-row {
		border-top: 1rpx solid #f2f2f5;
	}

	&.is-self {
		background: #faf6ff;
		padding-left: 16rpx;
		padding-right: 16rpx;
	}
}

.share-row__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 6rpx;
}

.share-row__name {
	font-size: 28rpx;
	font-weight: 600;
	color: #2a2a2e;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.share-row__sub {
	font-size: 22rpx;
	color: #8a8a92;
}

.share-row__amount {
	flex: none;
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.footnote {
	display: block;
	text-align: center;
	font-size: 22rpx;
	color: #a5a5ad;
	padding: 8rpx 0 20rpx;
}
</style>

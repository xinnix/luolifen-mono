<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">到店核销</text>
					<text class="lf-nav__sub">扫顾客券码 · 确认后核销</text>
				</view>
			</view>

			<view class="lf-body verify-body">
				<!-- 初始态 -->
				<view v-if="phase === 'idle'" class="lf-card intro">
					<view class="intro__icon">
						<ui-icon name="check" :size="52" color="#059669" />
					</view>
					<text class="intro__title">扫顾客出示的到店券</text>
					<text class="intro__desc">
						扫码后先核对项目、顾客、门店与券状态，再由员工确认核销。核销结果以商城接口返回为准。
					</text>
					<view class="lf-btn is-block intro__btn" @tap="scan">开始扫码</view>
				</view>

				<!-- 查询中 -->
				<view v-else-if="phase === 'loading'" class="lf-card state-card">
					<text class="state-card__title">正在查询到店单…</text>
					<text class="state-card__text">请保持网络畅通，勿重复扫码。</text>
				</view>

				<!-- 查询失败/越权门店/无效码 -->
				<view v-else-if="phase === 'error'" class="lf-card state-card">
					<view class="state-card__icon">
						<ui-icon name="close" :size="42" color="#DC2626" />
					</view>
					<text class="state-card__title">无法查询这张券</text>
					<text class="state-card__text">{{ error }}</text>
					<view class="lf-btn is-ghost is-block retry" @tap="scan">重新扫码</view>
				</view>

				<!-- 查到订单 / 核销成功 -->
				<template v-else>
					<view v-if="phase === 'success'" class="lf-card success-card">
						<view class="success-card__icon">
							<ui-icon name="check" :size="52" color="#2A2A2E" />
						</view>
						<text class="success-card__title">{{ successTitle }}</text>
						<text class="success-card__desc">{{ successDesc }}</text>
					</view>

					<view class="lf-card order-card">
						<view class="order-card__head">
							<text class="order-card__title">到店单信息</text>
							<text class="lf-pill">{{ couponStatusLabel(order?.couponStatus || "") }}</text>
						</view>
						<view class="lf-rows">
							<view v-for="(r, i) in orderRows" :key="i" class="lf-row">
								<text class="lf-row__k">{{ r[0] }}</text>
								<text class="lf-row__v">{{ r[1] }}</text>
							</view>
						</view>
					</view>

					<view v-if="blockReason" class="notice-card">
						<text class="notice-card__text">{{ blockReason }}</text>
					</view>
					<view v-if="error" class="notice-card is-error">
						<text class="notice-card__text">{{ error }}</text>
					</view>

					<view v-if="phase === 'success'" class="verify-actions">
						<view class="lf-btn is-ghost is-block" @tap="scan">再扫一张</view>
						<view class="lf-btn is-block" @tap="goTools">返回工具</view>
					</view>
					<view v-else class="verify-actions">
						<view
							class="lf-btn is-block"
							:class="{ 'is-disabled': !canFulfill || busy }"
							@tap="confirm"
						>
							{{ busy ? "核销中…" : canFulfill ? "确认核销" : "不可核销" }}
						</view>
						<view class="lf-btn is-ghost is-block" @tap="scan">重新扫码</view>
					</view>
				</template>
			</view>

			<view v-if="busy" class="lf-loading"><view class="lf-loading__box">正在提交核销…</view></view>
			<tabbar current="tools" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";
import {
	mallStaffFulfillOrder,
	mallStaffOrderByCode,
	type MallStaffFulfillResult,
	type MallStaffOrder,
} from "/@/cool/service/mall";
import { toast } from "/@/utils/feedback";
import { formatDateTime } from "/@/utils/datetime";
import { storeVisitErrorMessage } from "/@/utils/staff-errors";
import {
	couponStatusLabel,
	orderStatusLabel,
	storeVisitBlockReason,
} from "/@/utils/staff-view";

type Phase = "idle" | "loading" | "ready" | "success" | "error";

const phase = ref<Phase>("idle");
const error = ref("");
const busy = ref(false);
const order = ref<MallStaffOrder | null>(null);
const fulfillResult = ref<MallStaffFulfillResult | null>(null);
let requestSeq = 0;

const blockReason = computed(() => (order.value ? storeVisitBlockReason(order.value) : ""));
const canFulfill = computed(() => !!order.value?.canFulfill && !blockReason.value && !error.value);
const successTitle = computed(() =>
	fulfillResult.value?.idempotent ? "该券此前已核销" : "核销成功"
);
const successDesc = computed(() =>
	fulfillResult.value?.idempotent
		? "商城返回幂等结果：无需重复核销，也不会重复生成应结凭证。"
		: "订单已完成，券已置为已核销。请让顾客确认到店项目完成情况。"
);
const orderRows = computed<[string, string][]>(() => {
	const o = order.value;
	if (!o) return [];
	return [
		["项目", o.productName || "—"],
		["顾客", o.customerNickname || "—"],
		["门店", o.store?.name || "未关联门店"],
		["订单状态", orderStatusLabel(o.orderStatus)],
		["券状态", couponStatusLabel(o.couponStatus || "")],
		["订单号", o.orderNo || "—"],
		["有效期", formatDateTime(o.expireAt, "—")],
	];
});

function extractToken(raw: string): string {
	const text = String(raw || "").trim();
	if (!text) return "";
	let match = text.match(/[?&]token=([^&#]+)/i);
	if (!match) match = text.match(/\/code\/([^/?#]+)/i);
	if (!match) return text;
	try {
		return decodeURIComponent(match[1]);
	} catch (e) {
		return match[1];
	}
}

async function lookup(token: string) {
	const clean = extractToken(token);
	if (!clean) {
		error.value = "没有识别到券码，请让顾客重新出示。";
		phase.value = "error";
		return;
	}
	const seq = ++requestSeq;
	phase.value = "loading";
	error.value = "";
	order.value = null;
	fulfillResult.value = null;
	try {
		const result = await mallStaffOrderByCode(clean);
		if (seq !== requestSeq) return;
		order.value = result;
		phase.value = "ready";
	} catch (err: any) {
		if (seq !== requestSeq) return;
		error.value = storeVisitErrorMessage(err);
		phase.value = "error";
	}
}

function scan() {
	// 体验模式：不调起相机，直接用演示券码查单
	if (isExperienceActive()) {
		void lookup("EXPERIENCE-TOKEN");
		return;
	}
	uni.scanCode({
		onlyFromCamera: false,
		scanType: ["qrCode"],
		success: (res) => void lookup(res.result),
		fail: (err) => {
			if (String(err?.errMsg || "").includes("cancel")) return;
			error.value = "扫码失败，请重试或检查相机权限。";
			phase.value = "error";
		},
	});
}

async function confirm() {
	const current = order.value;
	if (!current || busy.value) return;
	if (!canFulfill.value) {
		toast(blockReason.value || error.value || "当前状态不可核销");
		return;
	}
	busy.value = true;
	error.value = "";
	try {
		const result = await mallStaffFulfillOrder(current.orderId);
		fulfillResult.value = result;
		order.value = { ...current, orderStatus: "COMPLETED", couponStatus: "REDEEMED", canFulfill: false };
		phase.value = "success";
	} catch (err: any) {
		error.value = storeVisitErrorMessage(err, current);
		phase.value = "ready";
	} finally {
		busy.value = false;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/tools" }),
	});
}

function goTools() {
	uni.reLaunch({ url: "/pages/index/tools" });
}

onLoad((options: any) => {
	// 支持联调时从页面参数带入券码；正式路径仍由 uni.scanCode 发起。
	if (options?.token) void lookup(String(options.token));
});
</script>

<style lang="scss" scoped>
.verify-body {
	padding-top: 10rpx;
}

.intro,
.state-card,
.success-card,
.order-card {
	padding: 36rpx 34rpx;
}

.intro {
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;
}

.intro__icon,
.state-card__icon,
.success-card__icon {
	width: 112rpx;
	height: 112rpx;
	border-radius: 56rpx;
	background: #ecfdf5;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 28rpx;
}

.state-card__icon {
	background: #fef2f2;
}

.success-card__icon {
	background: #e8edc8;
}

.intro__title,
.state-card__title,
.success-card__title {
	display: block;
	font-family: $lf-serif;
	font-size: 38rpx;
	line-height: 1.3;
	color: #2a2a2e;
}

.intro__desc,
.state-card__text,
.success-card__desc {
	display: block;
	margin-top: 14rpx;
	font-size: 24rpx;
	line-height: 1.65;
	color: #8a8a92;
}

.intro__btn,
.retry {
	margin-top: 34rpx;
}

.order-card {
	margin-top: 24rpx;
}

.order-card__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
	margin-bottom: 14rpx;
}

.order-card__title {
	font-size: 30rpx;
	font-weight: 500;
}

.notice-card {
	margin-top: 22rpx;
	padding: 22rpx 26rpx;
	border-radius: 28rpx;
	background: #fffbeb;
	border: 1rpx solid #fde68a;
}

.notice-card.is-error {
	background: #fef2f2;
	border-color: #fecaca;
}

.notice-card__text {
	font-size: 23rpx;
	line-height: 1.6;
	color: #92400e;
}

.notice-card.is-error .notice-card__text {
	color: #991b1b;
}

.verify-actions {
	display: flex;
	flex-direction: column;
	gap: 18rpx;
	margin-top: 30rpx;
}
</style>

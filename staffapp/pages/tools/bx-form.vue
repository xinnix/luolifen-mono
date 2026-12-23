<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ meta.title }}</text>
					<text class="lf-nav__sub">{{ meta.sub }}</text>
				</view>
			</view>

			<view class="lf-body bx-body">
				<!-- 结果卡 -->
				<view v-if="result" class="lf-card success-card">
					<text class="success-card__title">{{ resultTitle }}</text>
					<text class="success-card__desc">{{ resultDesc }}</text>
				</view>

				<!-- 业绩登记 / 激活积分：扫码取码 -->
				<view v-if="kind === 'performance' || kind === 'points'" class="lf-card bx-card">
					<text class="bx-card__label">产品码</text>
					<view class="bx-code">
						<text class="bx-code__value">{{ code || "未扫码" }}</text>
					</view>
					<view class="lf-btn is-ghost is-block" @tap="scanCode">扫码取码</view>
				</view>

				<!-- 存量券核销：券ID + 核销码 -->
				<view v-if="kind === 'coupon'" class="lf-card bx-card">
					<text class="bx-card__label">券ID</text>
					<input v-model="couponId" class="bx-input" type="number" placeholder="顾客券ID" />
					<text class="bx-card__label">核销码</text>
					<input v-model="verifyCode" class="bx-input" placeholder="顾客出示的核销码" />
					<text class="bx-card__hint">核销仅限门店柜台，核销结果会记录员工与门店。</text>
				</view>

				<!-- 美容师注册 -->
				<view v-if="kind === 'expert'" class="lf-card bx-card">
					<text class="bx-card__label">姓名</text>
					<input v-model="expertName" class="bx-input" placeholder="美容师姓名" />
					<text class="bx-card__label">手机号</text>
					<input v-model="expertPhone" class="bx-input" type="number" maxlength="11" placeholder="11 位手机号" />
					<text class="bx-card__hint">所属门店按当前账号自动归属，无需选择。</text>
				</view>

				<!-- 产品手册：产品 id -->
				<view v-if="kind === 'manual'" class="lf-card bx-card">
					<text class="bx-card__label">产品ID</text>
					<input v-model="productId" class="bx-input" type="number" placeholder="产品 ID" />
					<view class="lf-btn is-block" @tap="loadManual">查看手册</view>
				</view>

				<view v-if="manualData" class="lf-card bx-card">
					<text class="bx-card__label">{{ manualData.name }}</text>
					<image
						v-if="manualData.manual"
						class="bx-manual"
						mode="widthFix"
						:src="manualData.manual"
					/>
					<text v-else class="bx-card__hint">该产品暂未上传手册。</text>
				</view>

				<view v-if="error" class="notice-card is-error">
					<text class="notice-card__text">{{ error }}</text>
				</view>

				<view v-if="!manualOnly" class="bx-actions">
					<view class="lf-btn is-block" :class="{ 'is-disabled': busy }" @tap="submit">
						{{ busy ? "提交中…" : meta.action }}
					</view>
				</view>
			</view>

			<view v-if="busy" class="lf-loading"><view class="lf-loading__box">正在提交…</view></view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import {
	staffActivateSalePoints,
	staffAddPerformance,
	staffProductManual,
	staffRegisterExpert,
	staffVerifyCoupon,
	type StaffProductManual,
} from "/@/cool/service/staff-bx";
import { toast } from "/@/utils/feedback";

type Kind = "performance" | "points" | "coupon" | "expert" | "manual";

const META: Record<Kind, { title: string; sub: string; action: string; done: string }> = {
	performance: { title: "业绩登记", sub: "扫码登记美导业绩", action: "登记业绩", done: "业绩已登记" },
	points: { title: "激活销售积分", sub: "扫码激活本人销售积分", action: "激活积分", done: "销售积分已激活" },
	coupon: { title: "存量券核销", sub: "门店柜台核销顾客券", action: "确认核销", done: "券已核销" },
	expert: { title: "美容师注册", sub: "登记本店美容师", action: "提交注册", done: "美容师已登记，待审核" },
	manual: { title: "产品手册", sub: "按产品查看手册", action: "查看手册", done: "" },
};

const kind = ref<Kind>("performance");
const code = ref("");
const couponId = ref("");
const verifyCode = ref("");
const expertName = ref("");
const expertPhone = ref("");
const productId = ref("");
const busy = ref(false);
const error = ref("");
const result = ref<any>(null);
const manualData = ref<StaffProductManual | null>(null);

const meta = computed(() => META[kind.value]);
const manualOnly = computed(() => kind.value === "manual");
const resultTitle = computed(() => META[kind.value].done);
const resultDesc = computed(() => {
	const r = result.value;
	if (!r) return "";
	if (kind.value === "coupon") return "券状态已置为已使用，核销记录已留存。";
	if (kind.value === "expert") return "美容师已登记到本店，审核通过后可使用。";
	if (kind.value === "points") return "销售积分已按规则入账。";
	return "业绩已记入本次登记。";
});

function scanCode() {
	// 体验模式：不调起相机，直接填入演示码
	if (isExperienceActive()) {
		code.value = "LF26121000731";
		error.value = "";
		return;
	}
	uni.scanCode({
		onlyFromCamera: false,
		scanType: ["qrCode"],
		success: (res) => {
			code.value = String(res.result || "").trim();
			error.value = "";
		},
		fail: (err) => {
			if (String(err?.errMsg || "").includes("cancel")) return;
			error.value = "扫码失败，请重试或检查相机权限。";
		},
	});
}

function validate(): string {
	if (kind.value === "performance" || kind.value === "points") {
		return code.value ? "" : "请先扫码取码";
	}
	if (kind.value === "coupon") {
		if (!/^\d+$/.test(couponId.value)) return "请输入正确的券ID";
		return verifyCode.value.trim() ? "" : "请输入核销码";
	}
	if (kind.value === "expert") {
		if (!expertName.value.trim()) return "请输入姓名";
		return /^1[3-9]\d{9}$/.test(expertPhone.value) ? "" : "手机号格式不正确";
	}
	return "";
}

async function submit() {
	if (busy.value) return;
	const msg = validate();
	if (msg) {
		error.value = msg;
		return;
	}
	busy.value = true;
	error.value = "";
	try {
		if (kind.value === "performance") {
			result.value = await staffAddPerformance({ code: code.value });
		} else if (kind.value === "points") {
			result.value = await staffActivateSalePoints(code.value);
		} else if (kind.value === "coupon") {
			result.value = await staffVerifyCoupon({
				userCouponId: Number(couponId.value),
				verifyCode: verifyCode.value.trim(),
			});
		} else if (kind.value === "expert") {
			result.value = await staffRegisterExpert({
				name: expertName.value.trim(),
				phone: expertPhone.value,
			});
		}
		writeToast(META[kind.value].done);
	} catch (err: any) {
		error.value = String(err?.message || "提交失败，请稍后重试");
	} finally {
		busy.value = false;
	}
}

async function loadManual() {
	const id = Number(productId.value);
	if (!Number.isInteger(id) || id <= 0) {
		error.value = "请输入正确的产品ID";
		return;
	}
	busy.value = true;
	error.value = "";
	try {
		manualData.value = await staffProductManual(id);
	} catch (err: any) {
		manualData.value = null;
		error.value = String(err?.message || "读取手册失败");
	} finally {
		busy.value = false;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/tools" }),
	});
}

onLoad((options: any) => {
	const k = String(options?.kind || "") as Kind;
	if (k in META) kind.value = k;
	if (kind.value === "manual" && options?.productId) {
		productId.value = String(options.productId);
	}
});
</script>

<style lang="scss" scoped>
.bx-body {
	padding-top: 8rpx;
}

.bx-card {
	margin-bottom: 20rpx;
}

.bx-card__label {
	display: block;
	margin: 16rpx 0 8rpx;
	font-size: 24rpx;
	color: #6e6e76;
}

.bx-card__hint {
	display: block;
	margin-top: 12rpx;
	font-size: 22rpx;
	color: #8a8a92;
	line-height: 1.5;
}

.bx-code {
	padding: 24rpx;
	border-radius: 20rpx;
	background: #f5f5f7;
	margin-bottom: 20rpx;
}

.bx-code__value {
	font-size: 28rpx;
	word-break: break-all;
}

.bx-input {
	height: 80rpx;
	padding: 0 20rpx;
	border-radius: 16rpx;
	background: #f5f5f7;
	font-size: 28rpx;
}

.bx-manual {
	width: 100%;
	margin-top: 16rpx;
}

.bx-actions {
	margin-top: 24rpx;
}

.success-card {
	padding: 36rpx 34rpx;
	margin-bottom: 20rpx;
}

.success-card__title {
	display: block;
	font-family: $lf-serif;
	font-size: 38rpx;
	line-height: 1.3;
	color: #2a2a2e;
}

.success-card__desc {
	display: block;
	margin-top: 14rpx;
	font-size: 24rpx;
	line-height: 1.65;
	color: #8a8a92;
}

.notice-card {
	margin-bottom: 20rpx;
	padding: 24rpx 28rpx;
	border-radius: 24rpx;
	background: #fffbeb;
}

.notice-card.is-error {
	background: #fef2f2;
}

.lf-btn.is-disabled {
	opacity: 0.5;
}
</style>

<template>
	<cl-page :padding="20">
		<experience-bar />
		<view class="page">
			<view v-if="loadError" class="hint-empty">
				<text>{{ loadError }}</text>
			</view>

			<template v-else>
				<!-- 主体卡 -->
				<view v-if="my?.merchant" class="card owner-card">
					<view class="owner-row">
						<text class="owner-type">
							{{ my.merchant.ownerType === "STORE" ? "门店" : "经销商" }}
						</text>
						<text class="owner-name">{{ my.merchant.name }}</text>
					</view>
					<view v-if="my.merchant.subMchid" class="submchid">
						特约商户号 {{ my.merchant.subMchid }}
					</view>
				</view>

				<!-- 未进件:引导 -->
				<view v-if="!applyment" class="card">
					<view class="card-title">还没有进件申请</view>
					<text class="tips">
						提交营业执照与结算信息，开通微信支付特约商户号后即可在本主体下收款。
					</text>
					<cl-button type="success" round fill size="large" @tap="goApply">开始进件</cl-button>
				</view>

				<template v-else>
					<!-- 状态时间线 -->
					<view class="card">
						<view class="card-title">进件进度</view>
						<view class="timeline">
							<view
								v-for="(s, i) in flow"
								:key="s.state"
								class="flow-item"
								:class="{ done: currentIndex > i, active: currentIndex === i }"
							>
								<view class="flow-dot">
									<text v-if="currentIndex > i">✓</text>
								</view>
								<view class="flow-body">
									<text class="flow-label">{{ s.label }}</text>
									<text v-if="currentIndex === i" class="flow-desc">{{ stateDesc || s.desc }}</text>
								</view>
							</view>
						</view>
						<view v-if="terminalState" class="terminal-row">
							<text class="terminal-text" :class="{ danger: isRejected }">
								{{ terminalText }}
							</text>
						</view>
					</view>

					<!-- 待账户验证 -->
					<view v-if="applyment.state === 'ACCOUNT_NEED_VERIFY' && validation" class="card action-card">
						<view class="card-title">账户验证</view>
						<view v-if="validation.legal_validation_url" class="action-block">
							<text class="tips">请经营者/法人本人完成微信验证：</text>
							<cl-button type="info" round fill @tap="copy(validation.legal_validation_url)">
								复制法人验证链接（微信打开）
							</cl-button>
						</view>
						<view v-if="validation.pay_amount" class="action-block">
							<text class="tips">
								向微信支付指定账户汇款验证（汇款后微信自动核对）：
							</text>
							<view class="kv"><text class="k">收款卡号</text><text>{{ validation.destination_account_number }}</text></view>
							<view class="kv"><text class="k">收款户名</text><text>{{ validation.destination_account_name }}</text></view>
							<view class="kv"><text class="k">收款银行</text><text>{{ validation.destination_account_bank }}</text></view>
							<view class="kv"><text class="k">汇款金额</text><text>{{ (validation.pay_amount / 100).toFixed(2) }} 元</text></view>
							<view class="kv"><text class="k">汇款备注</text><text>{{ validation.remark }}</text></view>
							<view class="kv"><text class="k">截止时间</text><text>{{ validation.deadline }}</text></view>
							<text class="tips">户名必须与申请单付款户名一致（法人本人账户）。</text>
						</view>
					</view>

					<!-- 待签约 -->
					<view v-if="applyment.state === 'NEED_SIGN' && applyment.signUrl" class="card action-card">
						<view class="card-title">签约</view>
						<text class="tips">
							申请单超级管理员（法人本人）用微信打开签约链接，完成特约商户协议签署：
						</text>
						<cl-button type="success" round fill @tap="copy(applyment.signUrl)">
							复制签约链接（微信打开）
						</cl-button>
					</view>

					<!-- 驳回 -->
					<view v-if="isRejected" class="card action-card">
						<view class="card-title">驳回原因</view>
						<view
							v-for="(d, i) in applyment.auditDetail || []"
							:key="i"
							class="reject-item"
						>
							<text class="reject-field">{{ d.param_name }}</text>
							<text class="reject-reason">{{ d.reject_reason }}</text>
						</view>
						<text v-if="!(applyment.auditDetail || []).length" class="tips">
							{{ applyment.stateDesc || "资料被驳回" }}
						</text>
						<cl-button type="warning" round fill size="large" @tap="goApply">
							修改并重新提交
						</cl-button>
					</view>

					<!-- 操作区 -->
					<view class="footer">
						<cl-button size="large" round fill type="info" :loading="syncing" @tap="refresh">
							刷新状态
						</cl-button>
						<cl-button
							v-if="applyment.state === 'DRAFT'"
							size="large"
							round
							fill
							type="success"
							@tap="goApply"
						>
							继续填写
						</cl-button>
					</view>
				</template>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import {
	mallMerchantMy,
	mallMerchantSync,
	type MallMerchantApplyment,
	type MallMerchantMy,
} from "/@/cool/service/mall";

// 微信侧流转主线（REJECTED/FROZEN/CANCELED 不在线上，落终态提示区）
const flow = [
	{ state: "CHECKING", label: "资料校验", desc: "微信正在校验提交的资料" },
	{ state: "ACCOUNT_NEED_VERIFY", label: "账户验证", desc: "需要法人验证或汇款验证" },
	{ state: "AUDITING", label: "微信审核", desc: "微信支付人工审核中（1-3 个工作日）" },
	{ state: "NEED_SIGN", label: "协议签约", desc: "超管用微信扫码完成签约" },
	{ state: "FINISH", label: "进件完成", desc: "特约商户号已开通" },
];

const my = ref<MallMerchantMy | null>(null);
const applyment = ref<MallMerchantApplyment | null>(null);
const syncing = ref(false);
const loadError = ref("");

const currentIndex = computed(() => {
	const s = applyment.value?.state;
	if (!s) return -1;
	const idx = flow.findIndex((f) => f.state === s);
	return idx;
});

const isRejected = computed(() => applyment.value?.state === "REJECTED");

const terminalState = computed(() =>
	["REJECTED", "FROZEN", "CANCELED"].includes(applyment.value?.state || "")
);

const terminalText = computed(() => {
	switch (applyment.value?.state) {
		case "REJECTED":
			return "申请被驳回，请按原因修改后重新提交";
		case "FROZEN":
			return "账户已被冻结，请联系品牌运营处理";
		case "CANCELED":
			return "申请单已作废，请重新发起进件";
		default:
			return "";
	}
});

const stateDesc = computed(() => applyment.value?.stateDesc || "");

const validation = computed(() => applyment.value?.accountValidation || null);

function goApply() {
	uni.navigateTo({ url: "/pages/merchant/apply" });
}

function copy(text?: string) {
	if (!text) return;
	uni.setClipboardData({
		data: text,
		success: () => {
			uni.showToast({ title: "已复制，请在微信中打开", icon: "none" });
		},
	});
}

async function refresh() {
	if (!applyment.value) return;
	syncing.value = true;
	try {
		const latest = await mallMerchantSync();
		applyment.value = latest;
		if (latest?.state === "FINISH" && my.value?.merchant) {
			my.value.merchant.subMchid = latest.subMchid || my.value.merchant.subMchid;
		}
	} catch (e: any) {
		uni.showToast({ title: e?.message || "刷新失败", icon: "none" });
	} finally {
		syncing.value = false;
	}
}

async function load() {
	try {
		const data = await mallMerchantMy();
		my.value = data;
		applyment.value = data.applyment;
	} catch (e: any) {
		loadError.value = e?.message || "服务暂不可用,请稍后再试";
	}
}

onShow(() => {
	load();
});
</script>

<style lang="scss" scoped>
.page {
	padding-bottom: 40rpx;
}

.hint-empty {
	background: #fff;
	border-radius: 16rpx;
	padding: 60rpx 40rpx;
	text-align: center;
	color: #64748b;
	font-size: 28rpx;
}

.card {
	background: #fff;
	border-radius: 16rpx;
	padding: 32rpx;
	margin-bottom: 20rpx;
}

.card-title {
	font-size: 32rpx;
	font-weight: 600;
	color: #1e293b;
	margin-bottom: 20rpx;
}

.owner-row {
	display: flex;
	align-items: center;
	gap: 12rpx;
}

.owner-type {
	background: #eff6ff;
	color: #2563eb;
	font-size: 22rpx;
	padding: 4rpx 16rpx;
	border-radius: 8rpx;
}

.owner-name {
	font-size: 30rpx;
	font-weight: 600;
	color: #1e293b;
}

.submchid {
	margin-top: 12rpx;
	font-size: 24rpx;
	color: #64748b;
	font-family: monospace;
}

.tips {
	display: block;
	font-size: 24rpx;
	color: #94a3b8;
	line-height: 1.7;
	margin: 12rpx 0;
}

.timeline {
	display: flex;
	flex-direction: column;
	gap: 0;
}

.flow-item {
	display: flex;
	gap: 16rpx;
	padding-bottom: 28rpx;
	position: relative;
}

.flow-item::before {
	content: "";
	position: absolute;
	left: 15rpx;
	top: 34rpx;
	bottom: 0;
	width: 2rpx;
	background: #e2e8f0;
}

.flow-item:last-child::before {
	display: none;
}

.flow-dot {
	width: 32rpx;
	height: 32rpx;
	border-radius: 50%;
	background: #f1f5f9;
	color: #fff;
	font-size: 20rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	z-index: 1;
}

.flow-item.done .flow-dot {
	background: #10b981;
}

.flow-item.active .flow-dot {
	background: #2563eb;
}

.flow-body {
	display: flex;
	flex-direction: column;
	gap: 4rpx;
}

.flow-label {
	font-size: 28rpx;
	color: #1e293b;
}

.flow-item:not(.active):not(.done) .flow-label {
	color: #94a3b8;
}

.flow-desc {
	font-size: 22rpx;
	color: #94a3b8;
}

.terminal-row {
	margin-top: 8rpx;
}

.terminal-text {
	color: #d97706;
	font-size: 26rpx;
}

.terminal-text.danger {
	color: #dc2626;
}

.action-card {
	border: 2rpx solid #dbeafe;
}

.action-block {
	margin-bottom: 20rpx;
}

.kv {
	display: flex;
	justify-content: space-between;
	padding: 10rpx 0;
	font-size: 26rpx;
	color: #1e293b;
	border-bottom: 2rpx solid #f8fafc;
}

.kv .k {
	color: #94a3b8;
	width: 180rpx;
	flex-shrink: 0;
}

.reject-item {
	padding: 12rpx 0;
	border-bottom: 2rpx solid #f8fafc;
}

.reject-field {
	display: block;
	font-size: 24rpx;
	color: #dc2626;
	font-weight: 600;
}

.reject-reason {
	display: block;
	font-size: 26rpx;
	color: #475569;
	margin-top: 4rpx;
}

.footer {
	display: flex;
	gap: 16rpx;
	margin-top: 20rpx;
}
</style>

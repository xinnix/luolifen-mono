<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">业绩登记</text>
					<text class="lf-nav__sub">扫码或口述，核对后登记</text>
				</view>
			</view>

			<view class="lf-body perf-body">
				<!-- 结果卡 -->
				<view v-if="result" class="lf-card success-card">
					<text class="success-card__title">业绩已登记</text>
					<text class="success-card__desc">
						{{ result.productName ? result.productName + " · " : "" }}码 {{ result.code }} 已记入本次登记。
					</text>
					<view class="lf-btn is-ghost is-sm again-btn" @tap="resetForNext">再记一笔</view>
				</view>

				<!-- 口述语音（微信小程序 + 录音可用才显示；语音不可用手动填写兜底） -->
				<view v-if="voiceSupported" class="lf-card voice-card">
					<view class="voice-head">
						<text class="lf-card-title">口述登记</text>
						<text class="voice-head__hint">按住说话，松手后由小芬整理草稿</text>
					</view>
					<view
						class="mic-btn"
						:class="{ 'is-holding': holding, 'is-busy': draftBusy }"
						@touchstart.prevent="voiceStart"
						@touchend="voiceStop"
						@touchcancel="voiceStop"
					>
						<ui-icon name="mic" :size="40" color="#FFFFFF" />
						<text class="mic-btn__text">{{ holding ? "松开 结束" : draftBusy ? "转写中…" : "按住 说话" }}</text>
					</view>
					<text v-if="recognizedText" class="voice-text">「{{ recognizedText }}」</text>
					<!-- 草稿核对卡：AI 只出草稿，字段可改可清空，提交永远人手按 -->
					<view v-if="draftCard" class="draft-card" :class="{ 'is-degraded': draftDegraded }">
						<view class="draft-head">
							<text class="draft-head__title">{{ draftDegraded ? "AI 没能整理出口述" : "小芬整理的草稿 · 请核对" }}</text>
						</view>
						<view v-if="!draftDegraded" class="rows">
							<view v-if="draftCard.productName" class="rows__row">
								<text class="rows__k">产品</text>
								<text class="rows__v">{{ draftCard.productName }}</text>
							</view>
							<view v-if="draftCard.quantity && draftCard.quantity > 1" class="rows__row">
								<text class="rows__k">笔数</text>
								<text class="rows__v">{{ draftCard.quantity }} 笔（一码一笔，请逐码登记）</text>
							</view>
							<view v-if="draftCard.customerName" class="rows__row">
								<text class="rows__k">顾客</text>
								<text class="rows__v">{{ draftCard.customerName }}</text>
							</view>
							<view v-if="draftCard.note" class="rows__row">
								<text class="rows__k">备注</text>
								<text class="rows__v">{{ draftCard.note }}</text>
							</view>
						</view>
						<text v-for="(m, i) in draftMissing" :key="'m' + i" class="draft-issue">{{ m }}</text>
						<text v-for="(issue, i) in draftIssues" :key="'i' + i" class="draft-issue">{{ issue }}</text>
					</view>
				</view>

				<!-- 产品码：手输 + 扫码（手动填写完整保留，AI 不可用照常） -->
				<view class="lf-card perf-card">
					<text class="perf-card__label">产品码</text>
					<input
						v-model="code"
						class="perf-input"
						placeholder="扫码自动填入，也可手动输入"
						:disabled="!!result"
					/>
					<view class="perf-card__actions">
						<view class="lf-btn is-ghost is-sm" @tap="scanCode">扫码取码</view>
						<view v-if="code && !result" class="lf-btn is-ghost is-sm" @tap="clearCode">清空</view>
					</view>
					<text class="perf-card__hint">登记窗口以顾客领分时刻起算，过期码无法登记；提交时带定位用于门店距离核验。</text>
				</view>

				<view v-if="error" class="notice-card is-error">
					<text class="notice-card__text">{{ error }}</text>
				</view>

				<view class="perf-actions">
					<view class="lf-btn is-block" :class="{ 'is-disabled': busy || !!result }" @tap="submit">
						{{ busy ? "提交中…" : "登记业绩" }}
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
import { ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import { mallPerformanceDraft, type MallPerformanceDraft } from "/@/cool/service/mall";
import { staffAddPerformance, type StaffPerformanceResult } from "/@/cool/service/staff-bx";
import { toast } from "/@/utils/feedback";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
// 微信同声传译封装（契约搬开颜 voice.ts）；H5 上 supported=false 隐藏语音入口
import { createVoiceInput } from "/@/utils/voice";

const code = ref("");
const busy = ref(false);
const error = ref("");
const result = ref<StaffPerformanceResult | null>(null);

// ── 口述语音 ──
const holding = ref(false);
const draftBusy = ref(false);
const recognizedText = ref("");
const draftCard = ref<MallPerformanceDraft["draft"] | null>(null);
const draftDegraded = ref(false);
const draftMissing = ref<string[]>([]);
const draftIssues = ref<string[]>([]);

const voice = createVoiceInput({
	onStart: () => {
		holding.value = true;
		error.value = "";
	},
	// 服务端整段转写无实时逐字文本:松手后展示「转写中」(draftBusy 覆盖转写+草稿全程)
	onTranscribing: () => {
		draftBusy.value = true;
		recognizedText.value = "";
	},
	onFinal: (t) => {
		holding.value = false;
		recognizedText.value = t;
		if (!t || !t.trim()) {
			draftBusy.value = false;
			toast("没听清，再按住说一次试试");
			return;
		}
		callDraft(t.trim());
	},
	onError: (message) => {
		holding.value = false;
		draftBusy.value = false;
		toast(message);
	},
});
const voiceSupported = voice.supported;

function voiceStart() {
	if (busy.value || draftBusy.value || result.value) return;
	recognizedText.value = "";
	voice.start();
}

function voiceStop() {
	// 未真正起录（权限预检窗口 / onStart 前松手）也交给 voice.stop() 静默复位
	voice.stop();
}

/** 口述文本 → 商城草稿端点 → 回填（只填空码，不覆盖已扫/已输的码；可改可清空） */
async function callDraft(text: string) {
	draftBusy.value = true;
	error.value = "";
	try {
		const res = await mallPerformanceDraft({
			text,
			...(code.value ? { code: code.value.trim() } : {}),
		});
		draftCard.value = res.draft;
		draftDegraded.value = res.degraded;
		draftMissing.value = res.missing || [];
		draftIssues.value = res.issues || [];
		// 码是唯一提交凭据：只填空位，绝不覆盖人工扫/输的码
		if (!res.degraded && res.draft.codeValue && !code.value) {
			code.value = res.draft.codeValue;
		}
		if (res.degraded) toast(res.issues[0] || "AI 没能整理，请手动填写");
	} catch (err: any) {
		draftCard.value = null;
		draftMissing.value = [];
		draftIssues.value = [];
		toast(staffServiceErrorMessage(err));
	} finally {
		draftBusy.value = false;
	}
}

// ── 手动填写 ──

function scanCode() {
	// 体验模式：不调起相机，直接填入演示产品码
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

function clearCode() {
	code.value = "";
	error.value = "";
}

/** 提交定位（best effort：拿不到也允许提交，mono 侧有验真流水坐标兜底与距离文案） */
function getLocation(): Promise<{ latitude?: number; longitude?: number }> {
	// 体验模式：不申请定位权限
	if (isExperienceActive()) return Promise.resolve({});
	return new Promise((resolve) => {
		uni.getLocation({
			type: "gcj02",
			success: (res) => resolve({ latitude: res.latitude, longitude: res.longitude }),
			fail: () => resolve({}),
		});
	});
}

async function submit() {
	if (busy.value || result.value) return;
	if (!code.value.trim()) {
		error.value = "请先扫码或手动输入产品码";
		return;
	}
	busy.value = true;
	error.value = "";
	try {
		const loc = await getLocation();
		result.value = await staffAddPerformance({
			code: code.value.trim(),
			...(loc.latitude != null && loc.longitude != null
				? { latitude: loc.latitude, longitude: loc.longitude }
				: {}),
		});
		writeToast("业绩已登记");
	} catch (err: any) {
		// mono 校验文案原样透出（超期/不在门店/距离/重复登记等）
		error.value = staffServiceErrorMessage(err);
	} finally {
		busy.value = false;
	}
}

function resetForNext() {
	result.value = null;
	code.value = "";
	draftCard.value = null;
	draftMissing.value = [];
	draftIssues.value = [];
	recognizedText.value = "";
	error.value = "";
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/tools" }),
	});
}

onLoad((options: any) => {
	// 任务详情「去处理」带码进来（M3-R PERFORMANCE_DEADLINE → 业绩登记页）
	if (options?.code) code.value = String(options.code).trim();
});
</script>

<style lang="scss" scoped>
.perf-body {
	padding-top: 8rpx;
}

.voice-card,
.perf-card {
	margin-bottom: 20rpx;
}

.lf-card-title {
	font-family: $lf-serif;
	font-size: 30rpx;
	color: #2a2a2e;
}

.voice-head__hint {
	display: block;
	margin-top: 6rpx;
	font-size: 22rpx;
	color: #8a8a92;
}

.mic-btn {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 10rpx;
	height: 96rpx;
	margin-top: 20rpx;
	border-radius: 48rpx;
	background: #6e47b0;

	&.is-holding {
		background: #563688;
	}

	&.is-busy {
		opacity: 0.6;
	}
}

.mic-btn__text {
	font-size: 28rpx;
	color: #ffffff;
}

.voice-text {
	display: block;
	margin-top: 16rpx;
	font-size: 24rpx;
	line-height: 1.6;
	color: #6e6e76;
	word-break: break-all;
}

.draft-card {
	margin-top: 20rpx;
	padding: 20rpx 24rpx;
	border-radius: 20rpx;
	background: #f5f2fc;

	&.is-degraded {
		background: #f5f5f7;
	}
}

.draft-head__title {
	display: block;
	margin-bottom: 8rpx;
	font-size: 24rpx;
	color: #6e47b0;
}

.is-degraded .draft-head__title {
	color: #8a8a92;
}

.rows__row {
	display: flex;
	gap: 16rpx;
	padding: 8rpx 0;
}

.rows__k {
	flex-shrink: 0;
	font-size: 24rpx;
	color: #8a8a92;
}

.rows__v {
	font-size: 24rpx;
	color: #2a2a2e;
	word-break: break-all;
}

.draft-issue {
	display: block;
	margin-top: 8rpx;
	font-size: 22rpx;
	line-height: 1.5;
	color: #b45309;
}

.perf-card__label {
	display: block;
	margin: 16rpx 0 8rpx;
	font-size: 24rpx;
	color: #6e6e76;
}

.perf-input {
	height: 80rpx;
	padding: 0 20rpx;
	border-radius: 16rpx;
	background: #f5f5f7;
	font-size: 28rpx;
}

.perf-card__actions {
	display: flex;
	gap: 16rpx;
	margin-top: 16rpx;
}

.perf-card__hint {
	display: block;
	margin-top: 12rpx;
	font-size: 22rpx;
	color: #8a8a92;
	line-height: 1.5;
}

.perf-actions {
	margin-top: 24rpx;
}

.lf-btn.is-disabled {
	opacity: 0.5;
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

.again-btn {
	margin-top: 20rpx;
}

.notice-card {
	margin-bottom: 20rpx;
	padding: 24rpx 28rpx;
	border-radius: 24rpx;
	background: #fef2f2;
}

.notice-card__text {
	font-size: 24rpx;
	line-height: 1.6;
	color: #b91c1c;
	word-break: break-all;
}
</style>

<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">批次详情</text>
					<text class="lf-nav__sub">结算批次摘要、明细与发票</text>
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

			<template v-else-if="batch">
				<!-- 批次摘要 -->
				<view class="lf-card hero-card">
					<view class="hero-card__head">
						<view class="hero-card__title-wrap">
							<text class="hero-card__name">{{ batch.beneficiaryName || "未命名受益方" }}</text>
							<view class="hero-card__type">
								<text class="hero-card__type-text">{{ beneficiaryTypeLabel(batch.beneficiaryType) }}</text>
							</view>
						</view>
						<view
							class="hero-card__status"
							:style="{ background: batchStatusTone(batch.status).bg, color: batchStatusTone(batch.status).color }"
						>
							<text
								class="hero-card__status-text"
								:style="{ color: batchStatusTone(batch.status).color }"
							>
								{{ batchStatusLabel(batch.status) }}
							</text>
						</view>
					</view>

					<text class="hero-card__label">应结合计</text>
					<text class="hero-card__amount">{{ formatFen(batch.totalAmountFen) }}</text>
					<text class="hero-card__no">批次号 {{ batch.batchNo || "—" }}</text>

					<view class="hero-card__meta">
						<view class="kv-row">
							<text class="kv-row__label">订单数</text>
							<text class="kv-row__value">{{ batch.orderCount }} 单</text>
						</view>
						<view v-if="periodText" class="kv-row">
							<text class="kv-row__label">结算周期</text>
							<text class="kv-row__value">{{ periodText }}</text>
						</view>
						<view v-if="batch.createdAt" class="kv-row">
							<text class="kv-row__label">创建时间</text>
							<text class="kv-row__value">{{ formatSettlementTime(batch.createdAt) }}</text>
						</view>
					</view>
				</view>

				<!-- 批次状态提示 -->
				<view
					v-if="statusHint"
					class="lf-card hint-card"
					:style="{ background: batchStatusTone(batch.status).bg }"
				>
					<text class="hint-card__text" :style="{ color: batchStatusTone(batch.status).color }">
						{{ statusHint }}
					</text>
				</view>

				<!-- 明细列表 -->
				<view class="lf-card info-card">
					<text class="info-card__title">结算明细（{{ items.length }}）</text>
					<view v-if="!items.length" class="empty-row">
						<text class="empty-row__text">暂无明细</text>
					</view>
					<view v-for="it in items" :key="it.id || it.ledgerId" class="item-row">
						<view class="item-row__top">
							<text class="item-row__order">订单 {{ it.orderNo || "—" }}</text>
							<text class="item-row__amount">{{ formatFen(it.amountFen) }}</text>
						</view>
						<view class="item-row__sub">
							<view class="item-row__tag">
								<text class="item-row__tag-text">{{ settlementSourceLabel(it.orderSource) }}</text>
							</view>
							<text class="item-row__time">{{ formatSettlementTime(it.recordedAt) }}</text>
						</view>
						<view class="item-row__foot">
							<text class="item-row__base">分账基数 {{ formatFen(it.calcBaseFen) }}</text>
							<text
								v-if="it.ledgerStatus && it.ledgerStatus !== 'PENDING'"
								class="item-row__ledger"
							>
								{{ settlementStatusLabel(it.ledgerStatus) }}
							</text>
						</view>
					</view>
				</view>

				<!-- 发票信息（只读） -->
				<view v-if="hasBatchInvoiceInfo(batch)" class="lf-card info-card">
					<text class="info-card__title">发票信息</text>
					<view class="kv-row">
						<text class="kv-row__label">发票号码</text>
						<text class="kv-row__value">{{ batch.invoiceNo || "—" }}</text>
					</view>
					<view v-if="batch.invoicedAt" class="kv-row">
						<text class="kv-row__label">开票日期</text>
						<text class="kv-row__value">{{ formatSettlementDate(batch.invoicedAt) }}</text>
					</view>
					<view v-if="batch.invoiceAmountFen != null" class="kv-row">
						<text class="kv-row__label">价税合计</text>
						<text class="kv-row__value">{{ formatFen(batch.invoiceAmountFen) }}</text>
					</view>
					<view v-if="batch.invoiceRemark" class="kv-row">
						<text class="kv-row__label">备注</text>
						<text class="kv-row__value">{{ batch.invoiceRemark }}</text>
					</view>
					<view v-if="batch.invoiceImageUrls.length" class="image-grid">
						<view
							v-for="(url, i) in batch.invoiceImageUrls"
							:key="url + i"
							class="image-thumb"
							@tap="previewInvoiceImage(i)"
						>
							<image :src="url" mode="aspectFill" class="image-thumb__img" />
						</view>
					</view>
				</view>

				<!-- 结算信息 -->
				<view v-if="hasSettlementInfo" class="lf-card info-card">
					<text class="info-card__title">结算信息</text>
					<view v-if="batch.settlementMethod" class="kv-row">
						<text class="kv-row__label">结算方式</text>
						<text class="kv-row__value">{{ settlementMethodLabel(batch.settlementMethod) }}</text>
					</view>
					<view v-if="batch.settledAt" class="kv-row">
						<text class="kv-row__label">结算时间</text>
						<text class="kv-row__value">{{ formatSettlementTime(batch.settledAt) }}</text>
					</view>
					<view v-if="batch.settleNote" class="kv-row">
						<text class="kv-row__label">结算备注</text>
						<text class="kv-row__value">{{ batch.settleNote }}</text>
					</view>
				</view>

				<!-- 发票表单（仅 DEALER/STORE 本人范围且 status=DRAFT） -->
				<view v-if="showInvoiceForm" class="lf-card form-card">
					<text class="info-card__title">提交发票</text>
					<text class="form-card__hint">提交发票后批次进入「待放行」，等待总部放行结算。</text>

					<view class="form-field">
						<text class="form-field__label">发票号码 <text class="form-field__req">*</text></text>
						<input
							v-model="form.invoiceNo"
							class="form-field__input"
							type="text"
							maxlength="40"
							placeholder="请填写发票号码"
							placeholder-class="form-field__placeholder"
						/>
					</view>

					<view class="form-field">
						<text class="form-field__label">开票日期 <text class="form-field__req">*</text></text>
						<picker
							mode="date"
							:value="form.invoicedAt"
							:end="today"
							@change="onDateChange"
						>
							<view class="form-field__picker">
								<text
									class="form-field__picker-text"
									:class="{ 'is-placeholder': !form.invoicedAt }"
								>
									{{ form.invoicedAt || "请选择开票日期" }}
								</text>
								<ui-icon name="down" :size="28" color="#8A8A92" />
							</view>
						</picker>
					</view>

					<view class="form-field">
						<text class="form-field__label">价税合计（元） <text class="form-field__req">*</text></text>
						<input
							v-model="form.amountYuan"
							class="form-field__input"
							type="digit"
							maxlength="12"
							placeholder="如 398.00"
							placeholder-class="form-field__placeholder"
						/>
					</view>

					<view class="form-field">
						<text class="form-field__label">备注</text>
						<textarea
							v-model="form.invoiceRemark"
							class="form-field__textarea"
							maxlength="200"
							placeholder="选填，如开票说明"
							placeholder-class="form-field__placeholder"
						/>
					</view>

					<view class="form-field">
						<text class="form-field__label">
							发票图片（1–5 张） <text class="form-field__req">*</text>
						</text>
						<view class="uploader">
							<view
								v-for="(img, i) in images"
								:key="img.key"
								class="uploader__item"
							>
								<image
									v-if="img.status === 'done'"
									:src="img.url"
									mode="aspectFill"
									class="uploader__img"
									@tap="previewLocalImage(i)"
								/>
								<image
									v-else
									:src="img.localPath"
									mode="aspectFill"
									class="uploader__img is-dim"
								/>
								<view v-if="img.status === 'uploading'" class="uploader__mask">
									<text class="uploader__mask-text">{{ img.progress }}%</text>
								</view>
								<view
									v-else-if="img.status === 'failed'"
									class="uploader__mask is-failed"
									@tap="retryUpload(i)"
								>
									<text class="uploader__mask-text">失败</text>
									<text class="uploader__mask-sub">点击重试</text>
								</view>
								<view
									v-if="img.status !== 'uploading'"
									class="uploader__del"
									@tap.stop="removeImage(i)"
								>
									<text class="uploader__del-text">×</text>
								</view>
							</view>
							<view
								v-if="images.length < MAX_IMAGES"
								class="uploader__add"
								:class="{ 'is-disabled': submitting }"
								@tap="pickImages"
							>
								<text class="uploader__add-icon">+</text>
								<text class="uploader__add-text">上传图片</text>
							</view>
						</view>
						<text class="form-card__hint">
							支持 jpg / png / webp，单张不超过 5MB，最多 5 张
						</text>
					</view>

					<view class="form-card__submit">
						<cl-button
							type="success"
							round
							fill
							size="large"
							:loading="submitting"
							:disabled="submitting"
							@tap="submitInvoice"
						>
							提交发票
						</cl-button>
					</view>
				</view>

				<!-- 只读提示（非提交角色 / 非待开票状态） -->
				<text v-if="readonlyHint" class="footnote">{{ readonlyHint }}</text>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, reactive, ref } from "vue";
import { onLoad, onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import { MOCK } from "/@/config/mock";
import { useUserStore } from "/@/cool/store/user";
import {
	MallApiError,
	getMallStaff,
	mallGetSettlementBatch,
	mallStaffIdentity,
	mallSubmitSettlementBatchInvoice,
	mallUploadSettlementInvoiceMedia,
} from "/@/cool/service/mall";
import {
	batchStatusLabel,
	batchStatusTone,
	beneficiaryTypeLabel,
	canSubmitInvoice,
	dateInputToIso,
	fenToYuanInput,
	formatFen,
	formatSettlementDate,
	formatSettlementTime,
	hasBatchInvoiceInfo,
	resolveSettlementRole,
	resolveSettlementRoleFromUserInfo,
	settlementMethodLabel,
	settlementSourceLabel,
	settlementStatusLabel,
	todayDateInput,
	validateInvoiceForm,
	type SettlementBatchItemView,
	type SettlementBatchView,
	type SettlementRoleKind,
} from "/@/utils/settlement";

/**
 * 结算批次详情页：
 * - 批次摘要 + 明细列表 + 发票信息（只读，可预览图片）+ 结算信息
 * - 经销商/店长（本人范围）且 status=DRAFT：可提交发票（号码/日期/价税合计/备注/1–5 张图片）
 * - 其余状态/角色只读
 * 数据走 mallGetSettlementBatch / mallSubmitSettlementBatchInvoice。
 */

const MAX_IMAGES = 5;

const user = useUserStore();
const batchId = ref("");
const loading = ref(true);
const error = ref("");
const retryable = ref(false);
const role = ref<SettlementRoleKind>(null);
const batch = ref<SettlementBatchView | null>(null);
const items = ref<SettlementBatchItemView[]>([]);
const submitting = ref(false);
let requestSeq = 0;

interface UploadImage {
	key: string;
	localPath: string;
	url: string;
	status: "uploading" | "done" | "failed";
	progress: number;
	error: string;
}

const images = ref<UploadImage[]>([]);
let imageSeq = 0;

const form = reactive({
	invoiceNo: "",
	invoicedAt: "",
	amountYuan: "",
	invoiceRemark: "",
});
let formPrefilled = false;

const today = todayDateInput();

const periodText = computed(() => {
	const b = batch.value;
	if (!b) return "";
	if (!b.periodStart && !b.periodEnd) return "";
	const start = b.periodStart ? formatSettlementDate(b.periodStart) : "";
	const end = b.periodEnd ? formatSettlementDate(b.periodEnd) : "";
	if (start && end) return `${start} ~ ${end}`;
	return start || end;
});

const showInvoiceForm = computed(() => canSubmitInvoice(batch.value, role.value));

const hasSettlementInfo = computed(() => {
	const b = batch.value;
	if (!b) return false;
	return !!(b.settlementMethod || b.settledAt || b.settleNote);
});

const statusHint = computed(() => {
	const b = batch.value;
	if (!b) return "";
	const status = String(b.status || "").toUpperCase();
	if (status === "DRAFT") {
		return "批次待开票：请经销商/店长在下方提交发票，等待总部放行。";
	}
	if (status === "INVOICED") return "发票已提交，等待总部放行。";
	if (status === "EXECUTING") return "总部已放行，微信分账执行中。";
	if (status === "SETTLED") return "该批次已完成结算。";
	if (status === "PARTIAL_FAILED") return "批次部分分账失败，请联系总部处理。";
	if (status === "CANCELLED") return "该批次已取消，份额已释放回待结。";
	return "";
});

const readonlyHint = computed(() => {
	const b = batch.value;
	if (!b) return "";
	if (showInvoiceForm.value) return "";
	const status = String(b.status || "").toUpperCase();
	if (status === "DRAFT") {
		if (role.value === "employee") return "本批次为只读查看，发票由经销商或店长提交";
		if (role.value === "hq") return "总部视角只读查看";
	}
	return "";
});

function classifyError(err: any): { message: string; canRetry: boolean } {
	const status = err instanceof MallApiError ? err.statusCode : Number(err?.statusCode) || 0;
	const code = err instanceof MallApiError ? err.code : String(err?.code || "");
	if (status === 403) {
		return { message: "无权查看该结算批次", canRetry: false };
	}
	if (status === 404) {
		return { message: "结算批次不存在或已失效", canRetry: false };
	}
	if (status === 401 || code === "STAFF_SESSION_EXPIRED") {
		return { message: "登录状态已过期，请重新进入", canRetry: false };
	}
	return {
		message: String(err?.message || "分账结算服务暂不可用，请稍后再试"),
		canRetry: true,
	};
}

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
		const key = await resolveMockRoleKey();
		if (key === "dealer") return "dealer";
		if (key === "manager") return "manager";
		return "employee";
	}
	try {
		const staff = await mallStaffIdentity();
		const resolved = resolveSettlementRole(staff);
		if (resolved) return resolved;
	} catch (e) {
		// 会话未建立：回退本地会话 / 用户信息
	}
	const fromSession = resolveSettlementRole(getMallStaff());
	if (fromSession) return fromSession;
	return resolveSettlementRoleFromUserInfo(user.info);
}

function prefillForm(b: SettlementBatchView) {
	if (formPrefilled) return;
	formPrefilled = true;
	form.invoiceNo = b.invoiceNo || "";
	form.invoicedAt = b.invoicedAt
		? formatSettlementDate(b.invoicedAt, today)
		: today;
	form.amountYuan =
		b.invoiceAmountFen != null
			? fenToYuanInput(b.invoiceAmountFen)
			: fenToYuanInput(b.totalAmountFen);
	form.invoiceRemark = b.invoiceRemark || "";
}

async function load() {
	const id = batchId.value;
	if (!id) {
		loading.value = false;
		error.value = "参数缺失，无法查看批次详情";
		retryable.value = false;
		batch.value = null;
		return;
	}
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	retryable.value = false;
	try {
		const nextRole = await resolveRole();
		role.value = nextRole;
		let detail;
		if (MOCK) {
			const mockKey = await resolveMockRoleKey();
			const mod: any = await import("/@/mock/settlement");
			detail = mod.mockSettlementDetail(mockKey, id);
		} else {
			detail = await mallGetSettlementBatch(id);
		}
		if (seq !== requestSeq) return;
		batch.value = detail.batch;
		items.value = detail.items;
		prefillForm(detail.batch);
		loading.value = false;
	} catch (err: any) {
		if (seq !== requestSeq) return;
		const classified = classifyError(err);
		batch.value = null;
		items.value = [];
		error.value = classified.message;
		retryable.value = classified.canRetry;
		loading.value = false;
	}
}

function onErrorTap() {
	if (retryable.value) load();
}

async function uploadOne(img: UploadImage) {
	img.status = "uploading";
	img.progress = 0;
	img.error = "";
	try {
		const res = await mallUploadSettlementInvoiceMedia(img.localPath, (pct) => {
			img.progress = pct;
		});
		img.url = res.url;
		img.progress = 100;
		img.status = "done";
	} catch (err: any) {
		img.status = "failed";
		img.error = String(err?.message || "上传失败");
	}
}

async function pickImages() {
	if (submitting.value) return;
	const remain = MAX_IMAGES - images.value.length;
	if (remain <= 0) {
		uni.showToast({ title: "最多上传 5 张发票图片", icon: "none" });
		return;
	}
	let tempPaths: string[] = [];
	try {
		const res: any = await new Promise((resolve, reject) => {
			uni.chooseImage({
				count: remain,
				sizeType: ["compressed"],
				sourceType: ["album", "camera"],
				success: resolve,
				fail: reject,
			});
		});
		tempPaths = res.tempFilePaths || res.tempFiles?.map((f: any) => f.path) || [];
	} catch (err: any) {
		const msg = String(err?.errMsg || "");
		if (!msg.includes("cancel")) {
			uni.showToast({ title: "选择图片失败", icon: "none" });
		}
		return;
	}
	const additions: UploadImage[] = tempPaths.slice(0, remain).map((p) => ({
		key: `img-${Date.now()}-${++imageSeq}`,
		localPath: p,
		url: "",
		status: "uploading",
		progress: 0,
		error: "",
	}));
	images.value = [...images.value, ...additions];
	for (const img of additions) {
		await uploadOne(img);
	}
}

function retryUpload(i: number) {
	const img = images.value[i];
	if (!img || img.status === "uploading" || submitting.value) return;
	void uploadOne(img);
}

function removeImage(i: number) {
	if (submitting.value) return;
	const img = images.value[i];
	if (img && img.status === "uploading") return;
	images.value.splice(i, 1);
}

function previewInvoiceImage(i: number) {
	const urls = batch.value?.invoiceImageUrls || [];
	previewUrls(urls, i);
}

function previewLocalImage(i: number) {
	const urls = images.value
		.filter((x) => x.status === "done" && x.url)
		.map((x) => x.url);
	const current = images.value[i]?.url;
	const idx = urls.indexOf(current);
	previewUrls(urls, idx >= 0 ? idx : 0);
}

function previewUrls(urls: string[], current: number) {
	if (!urls.length) return;
	try {
		uni.previewImage({ urls, current: Math.max(0, Math.min(current, urls.length - 1)) });
	} catch (e) {
		// 体验模式假地址预览失败静默
	}
}

function onDateChange(e: any) {
	form.invoicedAt = String(e?.detail?.value || "");
}

async function submitInvoice() {
	if (submitting.value) return;
	const uploading = images.value.some((x) => x.status === "uploading");
	if (uploading) {
		uni.showToast({ title: "图片上传中，请稍候", icon: "none" });
		return;
	}
	const imageUrls = images.value
		.filter((x) => x.status === "done" && x.url)
		.map((x) => x.url);
	const check = validateInvoiceForm({
		invoiceNo: form.invoiceNo,
		invoicedAt: form.invoicedAt,
		amountYuan: form.amountYuan,
		imageUrls,
	});
	if (!check.ok) {
		uni.showToast({ title: check.message || "请检查发票信息", icon: "none" });
		return;
	}
	submitting.value = true;
	try {
		const id = batchId.value;
		const payload = {
			invoiceNo: form.invoiceNo.trim(),
			invoiceAmountFen: check.invoiceAmountFen as number,
			invoicedAt:
				dateInputToIso(form.invoicedAt) || new Date().toISOString(),
			invoiceRemark: form.invoiceRemark.trim(),
			invoiceImageUrls: imageUrls,
		};
		if (MOCK) {
			const mockKey = await resolveMockRoleKey();
			const mod: any = await import("/@/mock/settlement");
			mod.mockSettlementSubmitInvoice(mockKey, id, payload);
		} else {
			await mallSubmitSettlementBatchInvoice(id, payload);
		}
		uni.showToast({ title: "发票已提交，等待总部放行", icon: "none", duration: 2200 });
		images.value = [];
		formPrefilled = false;
		await load();
	} catch (err: any) {
		uni.showToast({
			title: String(err?.message || "提交失败，请稍后重试"),
			icon: "none",
			duration: 2200,
		});
	} finally {
		submitting.value = false;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/settlement/batches" }),
	});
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
	batchId.value = dec(options?.id);
});

onShow(() => {
	void load();
});

onPullDownRefresh(async () => {
	await load();
	uni.stopPullDownRefresh();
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

/* 批次摘要卡 */
.hero-card {
	display: flex;
	flex-direction: column;
	gap: 10rpx;
}

.hero-card__head {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 16rpx;
}

.hero-card__title-wrap {
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 12rpx;
	flex-wrap: wrap;
}

.hero-card__name {
	font-size: 32rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.hero-card__type {
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #f6f6f8;
}

.hero-card__type-text {
	font-size: 20rpx;
	color: #5a5a62;
}

.hero-card__status {
	flex: none;
	padding: 8rpx 20rpx;
	border-radius: 999rpx;
}

.hero-card__status-text {
	font-size: 22rpx;
	font-weight: 600;
}

.hero-card__label {
	margin-top: 12rpx;
	font-size: 24rpx;
	color: #8a8a92;
}

.hero-card__amount {
	font-size: 60rpx;
	font-weight: 700;
	color: #2a2a2e;
	line-height: 1.15;
}

.hero-card__no {
	font-size: 22rpx;
	color: #a5a5ad;
	font-family: monospace;
}

.hero-card__meta {
	margin-top: 16rpx;
	display: flex;
	flex-direction: column;
}

/* 状态提示 */
.hint-card {
	padding: 24rpx 28rpx;
}

.hint-card__text {
	font-size: 24rpx;
	line-height: 1.6;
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

/* 明细行 */
.empty-row {
	padding: 32rpx 0;
	text-align: center;
}

.empty-row__text {
	font-size: 26rpx;
	color: #a5a5ad;
}

.item-row {
	display: flex;
	flex-direction: column;
	gap: 10rpx;
	padding: 22rpx 0;

	& + .item-row {
		border-top: 1rpx solid #f2f2f5;
	}
}

.item-row__top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
}

.item-row__order {
	flex: 1;
	min-width: 0;
	font-size: 26rpx;
	font-weight: 600;
	color: #2a2a2e;
	word-break: break-all;
}

.item-row__amount {
	flex: none;
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.item-row__sub {
	display: flex;
	align-items: center;
	gap: 12rpx;
}

.item-row__tag {
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #f6f6f8;
}

.item-row__tag-text {
	font-size: 20rpx;
	color: #5a5a62;
}

.item-row__time {
	font-size: 22rpx;
	color: #8a8a92;
}

.item-row__foot {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12rpx;
}

.item-row__base {
	font-size: 22rpx;
	color: #a5a5ad;
}

.item-row__ledger {
	font-size: 22rpx;
	color: #8a8a92;
}

/* 发票图片网格 */
.image-grid {
	display: flex;
	flex-wrap: wrap;
	gap: 16rpx;
	margin-top: 16rpx;
}

.image-thumb {
	width: 150rpx;
	height: 150rpx;
	border-radius: 16rpx;
	overflow: hidden;
	background: #f4f4f6;
}

.image-thumb__img {
	width: 100%;
	height: 100%;
}

/* 发票表单 */
.form-card {
	display: flex;
	flex-direction: column;
}

.form-card__hint {
	display: block;
	font-size: 22rpx;
	color: #a5a5ad;
	line-height: 1.6;
	margin-bottom: 8rpx;
}

.form-field {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
	margin-top: 24rpx;
}

.form-field__label {
	font-size: 26rpx;
	color: #5a5a62;
	font-weight: 500;
}

.form-field__req {
	color: #dc2626;
}

.form-field__input {
	height: 88rpx;
	line-height: 88rpx;
	padding: 0 24rpx;
	border-radius: 16rpx;
	background: #f6f5f8;
	border: 1rpx solid #e6e6ec;
	font-size: 28rpx;
	color: #2a2a2e;
	box-sizing: border-box;
}

.form-field__textarea {
	min-height: 140rpx;
	padding: 20rpx 24rpx;
	border-radius: 16rpx;
	background: #f6f5f8;
	border: 1rpx solid #e6e6ec;
	font-size: 28rpx;
	color: #2a2a2e;
	box-sizing: border-box;
	width: 100%;
}

.form-field__placeholder {
	color: #b4b4bc;
}

.form-field__picker {
	height: 88rpx;
	padding: 0 24rpx;
	border-radius: 16rpx;
	background: #f6f5f8;
	border: 1rpx solid #e6e6ec;
	display: flex;
	align-items: center;
	justify-content: space-between;
	box-sizing: border-box;
}

.form-field__picker-text {
	font-size: 28rpx;
	color: #2a2a2e;

	&.is-placeholder {
		color: #b4b4bc;
	}
}

/* 图片上传 */
.uploader {
	display: flex;
	flex-wrap: wrap;
	gap: 16rpx;
}

.uploader__item {
	position: relative;
	width: 160rpx;
	height: 160rpx;
	border-radius: 16rpx;
	overflow: hidden;
	background: #f4f4f6;
}

.uploader__img {
	width: 100%;
	height: 100%;

	&.is-dim {
		opacity: 0.45;
	}
}

.uploader__mask {
	position: absolute;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	background: rgba(42, 42, 46, 0.45);
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 4rpx;

	&.is-failed {
		background: rgba(220, 38, 38, 0.55);
	}
}

.uploader__mask-text {
	font-size: 24rpx;
	color: #ffffff;
	font-weight: 600;
}

.uploader__mask-sub {
	font-size: 18rpx;
	color: #ffffff;
}

.uploader__del {
	position: absolute;
	top: 0;
	right: 0;
	width: 40rpx;
	height: 40rpx;
	border-bottom-left-radius: 16rpx;
	background: rgba(42, 42, 46, 0.65);
	display: flex;
	align-items: center;
	justify-content: center;
}

.uploader__del-text {
	font-size: 28rpx;
	color: #ffffff;
	line-height: 1;
}

.uploader__add {
	width: 160rpx;
	height: 160rpx;
	border-radius: 16rpx;
	border: 2rpx dashed #c9c9d2;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 6rpx;
	box-sizing: border-box;

	&.is-disabled {
		opacity: 0.5;
	}
}

.uploader__add-icon {
	font-size: 52rpx;
	color: #8a8a92;
	line-height: 1;
}

.uploader__add-text {
	font-size: 20rpx;
	color: #8a8a92;
}

.form-card__submit {
	margin-top: 32rpx;
}

.footnote {
	display: block;
	text-align: center;
	font-size: 22rpx;
	color: #a5a5ad;
	padding: 8rpx 0 20rpx;
}
</style>

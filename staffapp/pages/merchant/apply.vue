<template>
	<cl-page :padding="20">
		<experience-bar />
		<view class="page">
			<!-- 资格提示 -->
			<view v-if="!owner" class="hint-empty">
				<text>{{ loadError || "当前账号没有可进件的门店/经销商（仅门店/经销商管理员可用）" }}</text>
			</view>

			<template v-else>
				<!-- 步骤条 -->
				<view class="steps">
					<view
						v-for="(s, i) in stepLabels"
						:key="i"
						class="step-item"
						:class="{ done: i < step, active: i === step }"
					>
						<text class="step-index">{{ i < step ? "✓" : i + 1 }}</text>
						<text class="step-label">{{ s }}</text>
					</view>
				</view>

				<!-- Step 0 主体确认 -->
				<view v-if="step === 0" class="card">
					<view class="card-title">进件主体</view>
					<view class="owner-row">
						<text class="owner-type">{{ owner.ownerType === "STORE" ? "门店" : "经销商" }}</text>
						<text class="owner-name">{{ owner.name }}</text>
					</view>
					<text class="tips">
						进件将以此主体向微信支付申请特约商户号，审核通过后资金结算到主体自己的商户号。
						后续各步骤的信息须与主体营业执照一致。
					</text>
				</view>

				<!-- Step 1 主体类型与营业执照 -->
				<view v-if="step === 1" class="card">
					<view class="card-title">主体类型与营业执照</view>
					<view class="field-label">主体类型</view>
					<view class="type-row">
						<view
							class="type-item"
							:class="{ active: form.subjectType === 'SUBJECT_TYPE_INDIVIDUAL' }"
							@click="form.subjectType = 'SUBJECT_TYPE_INDIVIDUAL'"
						>
							<text>个体工商户</text>
						</view>
						<view
							class="type-item"
							:class="{ active: form.subjectType === 'SUBJECT_TYPE_ENTERPRISE' }"
							@click="form.subjectType = 'SUBJECT_TYPE_ENTERPRISE'"
						>
							<text>企业</text>
						</view>
					</view>

					<view class="field-label">营业执照照片</view>
					<image-picker v-model="form.subject.licenseCopyUrl" :disabled="loading" />

					<view class="field-label">统一社会信用代码</view>
					<cl-input v-model="form.subject.licenseNumber" placeholder="18 位社会信用代码" />

					<view class="field-label">商户名称（执照）</view>
					<cl-input v-model="form.subject.merchantName" placeholder="与营业执照完全一致" />

					<view class="field-label">经营者 / 法定代表人</view>
					<cl-input v-model="form.subject.legalPerson" placeholder="执照上的姓名" />

					<view class="field-label">注册地址</view>
					<cl-input v-model="form.subject.licenseAddress" placeholder="执照上的地址" />

					<view class="field-label">执照有效期起</view>
					<cl-select-date
						v-model="form.subject.periodBegin"
						:mode="['year', 'month', 'date']"
						format="YYYY-MM-DD"
					/>

					<view class="field-label">执照有效期止</view>
					<view class="long-term-row">
						<cl-checkbox-group v-model="licenseLongTerm">
							<cl-checkbox :label="true">长期</cl-checkbox>
						</cl-checkbox-group>
						<cl-select-date
							v-if="!licenseLongTerm.includes(true)"
							v-model="form.subject.periodEnd"
							:mode="['year', 'month', 'date']"
							format="YYYY-MM-DD"
						/>
						<cl-input v-else value="长期" :disabled="true" />
					</view>
				</view>

				<!-- Step 2 经营者/法人证件 (+企业受益人) -->
				<view v-if="step === 2" class="card">
					<view class="card-title">经营者 / 法定代表人身份证</view>
					<view class="id-card-row">
						<view class="id-card-item">
							<image-picker v-model="form.subject.idCardFrontUrl" :disabled="loading" />
							<text class="id-card-label">人像面</text>
						</view>
						<view class="id-card-item">
							<image-picker v-model="form.subject.idCardBackUrl" :disabled="loading" />
							<text class="id-card-label">国徽面</text>
						</view>
					</view>

					<view class="field-label">证件姓名</view>
					<cl-input v-model="form.subject.idCardName" placeholder="身份证姓名" />

					<view class="field-label">身份证号</view>
					<cl-input v-model="form.subject.idCardNumber" placeholder="18 位身份证号" />

					<view class="field-label">证件有效期</view>
					<view class="long-term-row">
						<cl-checkbox-group v-model="idCardLongTerm">
							<cl-checkbox :label="true">长期</cl-checkbox>
						</cl-checkbox-group>
						<cl-select-date
							v-if="!idCardLongTerm.includes(true)"
							v-model="form.subject.idCardValidTime"
							:mode="['year', 'month', 'date']"
							format="YYYY-MM-DD"
						/>
						<cl-input v-else value="长期" :disabled="true" />
					</view>

					<template v-if="form.subjectType === 'SUBJECT_TYPE_ENTERPRISE'">
						<view class="card-title" style="margin-top: 24rpx">最终受益人（企业必填）</view>
						<view v-for="(ubo, i) in form.subject.uboList" :key="i" class="ubo-block">
							<view class="ubo-header">
								<text>受益人 {{ i + 1 }}</text>
								<cl-button
									v-if="form.subject.uboList.length > 1"
									type="info"
									size="small"
									round
									@click="removeUbo(i)"
									>删除</cl-button
								>
							</view>
							<view class="id-card-row">
								<view class="id-card-item">
									<image-picker v-model="ubo.idCardFrontUrl" :disabled="loading" />
									<text class="id-card-label">人像面</text>
								</view>
								<view class="id-card-item">
									<image-picker v-model="ubo.idCardBackUrl" :disabled="loading" />
									<text class="id-card-label">国徽面</text>
								</view>
							</view>
							<cl-input v-model="ubo.name" placeholder="受益人姓名" />
							<cl-input v-model="ubo.idCardNumber" placeholder="身份证号" style="margin-top: 12rpx" />
							<cl-select-date
								v-model="ubo.validTime"
								:mode="['year', 'month', 'date']"
								format="YYYY-MM-DD"
								placeholder="证件有效期止"
							/>
						</view>
						<cl-button
							v-if="form.subject.uboList.length < 4"
							type="info"
							round
							fill
							@click="addUbo"
							>+ 添加受益人</cl-button
						>
					</template>
				</view>

				<!-- Step 3 结算账户 -->
				<view v-if="step === 3" class="card">
					<view class="card-title">结算银行账户</view>
					<view class="field-label">账户类型</view>
					<view class="type-row">
						<view
							class="type-item"
							:class="{ active: form.bank.bankAccountType === 'BANK_ACCOUNT_TYPE_CORPORATE' }"
							@click="form.bank.bankAccountType = 'BANK_ACCOUNT_TYPE_CORPORATE'"
						>
							<text>对公账户</text>
						</view>
						<view
							v-if="form.subjectType === 'SUBJECT_TYPE_INDIVIDUAL'"
							class="type-item"
							:class="{ active: form.bank.bankAccountType === 'BANK_ACCOUNT_TYPE_PERSONAL' }"
							@click="form.bank.bankAccountType = 'BANK_ACCOUNT_TYPE_PERSONAL'"
						>
							<text>经营者个人卡</text>
						</view>
					</view>
					<text v-if="form.subjectType === 'SUBJECT_TYPE_ENTERPRISE'" class="tips">
						企业主体必须使用对公账户。
					</text>

					<view class="field-label">开户名称</view>
					<cl-input v-model="form.bank.accountName" placeholder="与银行开户名完全一致" />

					<view class="field-label">银行账号</view>
					<cl-input v-model="form.bank.accountNumber" placeholder="银行账号" />

					<view class="field-label">开户银行</view>
					<cl-input v-model="form.bank.accountBank" placeholder="如「工商银行」（微信支持的银行简称）" />

					<view class="field-label">支行全名（选填）</view>
					<cl-input v-model="form.bank.bankName" placeholder="如「工商银行杭州滨江支行」" />
				</view>

				<!-- Step 4 经营场景 -->
				<view v-if="step === 4" class="card">
					<view class="card-title">经营场景</view>
					<view class="field-label">商户简称</view>
					<cl-input v-model="form.business.merchantShortname" placeholder="如「XX美容滨江店」（收单显示名）" />

					<view class="field-label">客服电话</view>
					<cl-input v-model="form.business.servicePhone" placeholder="顾客可见的客服电话" />

					<view class="field-label">小程序页面截图（1-5 张）</view>
					<image-picker
						v-model="form.business.miniProgramPics"
						multiple
						:limit="5"
						:disabled="loading"
					/>
					<text class="tips">
						进件经营场景为品牌小程序商城，截图用小程序内实际页面（如商品页/首页）。
					</text>
				</view>

				<!-- Step 5 超级管理员 -->
				<view v-if="step === 5" class="card">
					<view class="card-title">超级管理员</view>
					<text class="tips">
						超级管理员默认为经营者/法定代表人本人（推荐）：微信审核的签约、验证通知都发到本人微信，
						且可免汇款账户验证。请填法人本人信息。
					</text>
					<view class="field-label">姓名</view>
					<cl-input v-model="form.contact.contactName" placeholder="与身份证一致的姓名" />

					<view class="field-label">手机号</view>
					<cl-input v-model="form.contact.mobilePhone" placeholder="11 位手机号" />

					<view class="field-label">邮箱</view>
					<cl-input v-model="form.contact.contactEmail" placeholder="接收微信支付通知的邮箱" />
				</view>

				<!-- Step 6 预览提交 -->
				<view v-if="step === 6" class="card">
					<view class="card-title">确认提交</view>
					<view class="preview-row" v-for="p in previewRows" :key="p.label">
						<text class="preview-label">{{ p.label }}</text>
						<text class="preview-value">{{ p.value || "—" }}</text>
					</view>
					<text class="tips">
						提交后微信支付将审核 1-3 个工作日；驳回会标明原因，可在本页修改后重新提交。
						敏感信息将加密保存与传输。
					</text>
				</view>

				<!-- 底部操作 -->
				<view class="footer">
					<cl-button v-if="step > 0" size="large" round fill @tap="prevStep">上一步</cl-button>
					<cl-button
						v-if="step < 6"
						size="large"
						round
						fill
						type="info"
						:loading="loading"
						@click="saveDraft"
					>
						保存草稿
					</cl-button>
					<cl-button
						v-if="step < 6"
						size="large"
						round
						fill
						type="success"
						:loading="loading"
						@click="nextStep"
					>
						下一步
					</cl-button>
					<cl-button
						v-if="step === 6"
						size="large"
						round
						fill
						type="success"
						:loading="submitting"
						@click="submit"
					>
						提交进件
					</cl-button>
				</view>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, reactive, ref } from "vue";
import { useUi } from "/$/cool-ui";
import { onLoad } from "@dcloudio/uni-app";
import {
	getMallStaff,
	mallMerchantMy,
	mallMerchantSaveForm,
	mallMerchantSubmit,
	mallMerchantPickUpload,
} from "/@/cool/service/mall";
import ImagePicker from "./components/image-picker.vue";

const ui = useUi();

const stepLabels = ["主体", "执照", "证件", "账户", "场景", "超管", "确认"];

// 空表单(敏感字段编辑时回填掩码,提交回传由商城沿用旧密文)
function emptyForm() {
	return {
		subjectType: "SUBJECT_TYPE_INDIVIDUAL",
		contact: { contactName: "", mobilePhone: "", contactEmail: "" },
		subject: {
			licenseCopyUrl: "",
			licenseNumber: "",
			merchantName: "",
			legalPerson: "",
			licenseAddress: "",
			periodBegin: "",
			periodEnd: "",
			idCardFrontUrl: "",
			idCardBackUrl: "",
			idCardName: "",
			idCardNumber: "",
			idCardValidTime: "",
			uboList: [],
		},
		business: { merchantShortname: "", servicePhone: "", miniProgramPics: [] },
		settlement: { settlementId: "", qualificationType: "" },
		bank: {
			bankAccountType: "BANK_ACCOUNT_TYPE_CORPORATE",
			accountName: "",
			accountNumber: "",
			accountBank: "",
			bankName: "",
		},
	};
}

const form = reactive(emptyForm());
// 进件主体(页面只用 ownerType/name 两个字段;首次进件时从商城会话兜底构造)
const owner = ref<{ ownerType: "STORE" | "DEALER"; name: string } | null>(null);
const step = ref(0);
const loading = ref(false);
const submitting = ref(false);
const loadError = ref("");

const licenseLongTerm = ref<boolean[]>([]);
const idCardLongTerm = ref<boolean[]>([]);

// 掩码值(含 *)标记长期字段的勾选态
function isLongTerm(v: string) {
	return v === "长期";
}

const previewRows = computed(() => [
	{ label: "主体", value: owner.value?.name },
	{
		label: "主体类型",
		value:
			form.subjectType === "SUBJECT_TYPE_ENTERPRISE" ? "企业" : "个体工商户",
	},
	{ label: "商户名称", value: form.subject.merchantName },
	{ label: "法人", value: form.subject.legalPerson },
	{ label: "结算账户", value: `${form.bank.accountBank} ${form.bank.accountNumber}` },
	{ label: "商户简称", value: form.business.merchantShortname },
	{ label: "客服电话", value: form.business.servicePhone },
	{ label: "超管", value: `${form.contact.contactName} ${form.contact.mobilePhone}` },
]);

function addUbo() {
	if (form.subject.uboList.length >= 4) return;
	form.subject.uboList.push({
		idCardFrontUrl: "",
		idCardBackUrl: "",
		name: "",
		idCardNumber: "",
		validTime: "",
	});
}

function removeUbo(i: number) {
	form.subject.uboList.splice(i, 1);
}

/** 加载已有草稿/驳回单(掩码回填) */
function fillFromApplyment(a: any) {
	if (!a?.form) return;
	const f = a.form;
	Object.assign(form.contact, f.contact || {});
	Object.assign(form.bank, f.bank || {});
	Object.assign(form.business, {
		merchantShortname: f.business?.merchantShortname || "",
		servicePhone: f.business?.servicePhone || "",
		miniProgramPics: f.business?.miniProgramPics || [],
	});
	form.subjectType = f.subjectType || "SUBJECT_TYPE_INDIVIDUAL";
	Object.assign(form.subject, {
		...(f.subject || {}),
		uboList: f.subject?.uboList || [],
	});
	// 草稿的结算规则由商城系统参数注入,不回填
	licenseLongTerm.value = isLongTerm(f.subject?.periodEnd) ? [true] : [];
	idCardLongTerm.value = isLongTerm(f.subject?.idCardValidTime) ? [true] : [];
}

/** 单步校验(轻量:必填+形状,深度校验由商城 save/submit 兜底) */
function validateStep(cur: number): string | null {
	const f: any = form;
	if (cur === 1) {
		if (!f.subject.licenseCopyUrl) return "请上传营业执照照片";
		if (!f.subject.licenseNumber) return "请填写统一社会信用代码";
		if (!f.subject.merchantName) return "请填写商户名称";
		if (!f.subject.legalPerson) return "请填写经营者/法定代表人";
		if (!f.subject.licenseAddress) return "请填写注册地址";
		if (!f.subject.periodBegin) return "请选择执照有效期起";
		if (!f.subject.periodEnd) return "请选择执照有效期止";
	}
	if (cur === 2) {
		if (!f.subject.idCardFrontUrl) return "请上传身份证人像面";
		if (!f.subject.idCardBackUrl) return "请上传身份证国徽面";
		if (!f.subject.idCardName) return "请填写证件姓名";
		if (!f.subject.idCardNumber) return "请填写身份证号";
		if (!f.subject.idCardValidTime) return "请选择证件有效期";
		if (
			f.subjectType === "SUBJECT_TYPE_ENTERPRISE" &&
			f.subject.uboList.length === 0
		) {
			return "企业主体至少填写 1 位最终受益人";
		}
		for (const [i, u] of f.subject.uboList.entries()) {
			if (!u.idCardFrontUrl || !u.idCardBackUrl || !u.name || !u.idCardNumber || !u.validTime) {
				return `受益人 ${i + 1} 资料未填完整`;
			}
		}
	}
	if (cur === 3) {
		if (f.subjectType === "SUBJECT_TYPE_ENTERPRISE" && f.bank.bankAccountType !== "BANK_ACCOUNT_TYPE_CORPORATE") {
			return "企业主体必须使用对公账户";
		}
		if (!f.bank.accountName) return "请填写开户名称";
		if (!f.bank.accountNumber) return "请填写银行账号";
		if (!f.bank.accountBank) return "请填写开户银行";
	}
	if (cur === 4) {
		if (!f.business.merchantShortname) return "请填写商户简称";
		if (!f.business.servicePhone) return "请填写客服电话";
		if (f.business.miniProgramPics.length === 0) return "请上传小程序页面截图";
	}
	if (cur === 5) {
		if (!f.contact.contactName) return "请填写超管姓名";
		if (!/^1\d{10}$/.test(f.contact.mobilePhone)) return "手机号格式不正确";
		if (!f.contact.contactEmail || !f.contact.contactEmail.includes("@")) return "邮箱格式不正确";
	}
	return null;
}

function applyLongTerm() {
	if (licenseLongTerm.value.includes(true)) form.subject.periodEnd = "长期";
	if (idCardLongTerm.value.includes(true)) form.subject.idCardValidTime = "长期";
}

async function persistDraft(): Promise<boolean> {
	applyLongTerm();
	loading.value = true;
	try {
		await mallMerchantSaveForm(JSON.parse(JSON.stringify(form)));
		return true;
	} catch (e: any) {
		ui.showToast(e?.message || "保存失败");
		return false;
	} finally {
		loading.value = false;
	}
}

async function saveDraft() {
	const err = validateStep(step.value);
	if (err) {
		ui.showToast(err);
		return;
	}
	const ok = await persistDraft();
	if (ok) ui.showToast("草稿已保存");
}

async function nextStep() {
	const err = validateStep(step.value);
	if (err) {
		ui.showToast(err);
		return;
	}
	const ok = await persistDraft();
	if (!ok) return;
	step.value += 1;
}

function prevStep() {
	if (step.value > 0) step.value -= 1;
}

async function submit() {
	applyLongTerm();
	submitting.value = true;
	try {
		await mallMerchantSaveForm(JSON.parse(JSON.stringify(form)));
		await mallMerchantSubmit();
		ui.showToast("已提交微信审核");
		setTimeout(() => {
			uni.redirectTo({ url: "/pages/merchant/progress" });
		}, 800);
	} catch (e: any) {
		ui.showToast(e?.message || "提交失败");
	} finally {
		submitting.value = false;
	}
}

onLoad(async () => {
	try {
		const my = await mallMerchantMy();
		// 无资格才拦截。eligible=true 且 merchant=null 是首次进件的正常状态:
		// 商户行在首次保存草稿时由商城自动创建,主体卡从会话身份兜底展示。
		if (!my.eligible) {
			loadError.value = "当前账号没有可进件的门店/经销商（仅门店/经销商管理员可用）";
			return;
		}
		const staff = getMallStaff();
		owner.value = my.merchant ?? {
			ownerType: staff?.scope === "DEALER" ? "DEALER" : "STORE",
			name: staff?.dealerName || "",
		};
		// 已有进行中的申请单 → 直达进度页;草稿/驳回 → 掩码回填继续填
		const state = my.applyment?.state;
		if (state && state !== "DRAFT" && state !== "REJECTED") {
			uni.redirectTo({ url: "/pages/merchant/progress" });
			return;
		}
		fillFromApplyment(my.applyment);
	} catch (e: any) {
		loadError.value = e?.message || "服务暂不可用,请稍后再试";
	}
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

.steps {
	display: flex;
	justify-content: space-between;
	background: #fff;
	border-radius: 16rpx;
	padding: 24rpx 16rpx;
	margin-bottom: 20rpx;
}

.step-item {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8rpx;
	flex: 1;
}

.step-index {
	width: 48rpx;
	height: 48rpx;
	line-height: 48rpx;
	text-align: center;
	border-radius: 50%;
	background: #f1f5f9;
	color: #94a3b8;
	font-size: 24rpx;
}

.step-label {
	font-size: 20rpx;
	color: #94a3b8;
}

.step-item.active .step-index {
	background: #2563eb;
	color: #fff;
}

.step-item.active .step-label {
	color: #2563eb;
}

.step-item.done .step-index {
	background: #10b981;
	color: #fff;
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
	margin-bottom: 16rpx;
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

.tips {
	display: block;
	font-size: 24rpx;
	color: #94a3b8;
	line-height: 1.7;
	margin: 12rpx 0;
}

.field-label {
	display: block;
	font-size: 26rpx;
	color: #475569;
	margin: 20rpx 0 8rpx;
}

.type-row {
	display: flex;
	gap: 16rpx;
}

.type-item {
	flex: 1;
	text-align: center;
	padding: 20rpx 0;
	border: 2rpx solid #e2e8f0;
	border-radius: 12rpx;
	font-size: 26rpx;
	color: #475569;
}

.type-item.active {
	border-color: #2563eb;
	color: #2563eb;
	background: #eff6ff;
}

.long-term-row {
	display: flex;
	align-items: center;
	gap: 16rpx;
}

.id-card-row {
	display: flex;
	gap: 20rpx;
}

.id-card-item {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8rpx;
}

.id-card-label {
	font-size: 22rpx;
	color: #94a3b8;
}

.ubo-block {
	border: 2rpx solid #f1f5f9;
	border-radius: 12rpx;
	padding: 16rpx;
	margin-bottom: 16rpx;
}

.ubo-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 12rpx;
	font-size: 26rpx;
	color: #475569;
}

.preview-row {
	display: flex;
	justify-content: space-between;
	padding: 14rpx 0;
	border-bottom: 2rpx solid #f8fafc;
	font-size: 26rpx;
}

.preview-label {
	color: #94a3b8;
	width: 180rpx;
	flex-shrink: 0;
}

.preview-value {
	color: #1e293b;
	text-align: right;
	word-break: break-all;
}

.footer {
	display: flex;
	gap: 16rpx;
	margin-top: 20rpx;
}
</style>

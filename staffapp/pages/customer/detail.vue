<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ navTitle }}</text>
					<text class="lf-nav__sub">顾客资料与跟进要点</text>
				</view>
			</view>

			<view v-if="loading && !detail" class="lf-empty">正在加载顾客资料…</view>
			<view v-else-if="error && !detail" class="lf-body detail-body">
				<view class="lf-card lf-card--flat state-card">
					<text class="state-card__title">顾客资料暂不可用</text>
					<text class="state-card__text">{{ error }}</text>
					<view class="lf-btn is-ghost is-sm retry" @tap="loadDetail">重新加载</view>
				</view>
			</view>

			<view v-else-if="detail" class="lf-body detail-body">
				<!-- 资料卡 -->
				<view class="lf-card">
					<view class="prof">
						<view class="lf-ava prof__ava" :style="{ background: avaBg, color: avaFg }">
							{{ shortName(detail.profile.nickname) }}
						</view>
						<view class="prof__main">
							<view class="prof__top">
								<text class="prof__name">{{ detail.profile.nickname }}</text>
								<text v-if="detail.profile.levelName" class="prof__level">{{ detail.profile.levelName }}</text>
							</view>
							<text class="prof__phone">{{ detail.profile.phoneMasked || "未留手机号" }}</text>
						</view>
						<view v-if="detail.contactLinked" class="prof__wecom">
							<ui-icon name="check" :size="22" color="#047857" />
							<text>已加企微</text>
						</view>
					</view>
					<view class="prof__stats">
						<view class="prof__stat">
							<text class="prof__stat-v">{{ pointsLabel }}</text>
							<text class="prof__stat-l">积分余额</text>
						</view>
						<view class="prof__stat">
							<text class="prof__stat-v">{{ detail.profile.boundStoreName || "—" }}</text>
							<text class="prof__stat-l">绑定门店</text>
						</view>
						<view class="prof__stat">
							<text class="prof__stat-v">{{ detail.profile.boundBeauticianName || "—" }}</text>
							<text class="prof__stat-l">绑定美容师</text>
						</view>
					</view>
					<text v-if="detail.profile.boundAt" class="prof__bound-at">绑定于 {{ boundAtLabel }}</text>
				</view>

				<!-- 拨号 -->
				<view class="lf-btn is-block call-btn" @tap="callCustomer">
					<ui-icon name="phone" :size="30" color="#FFFFFF" />
					<text>拨打顾客电话</text>
				</view>
				<!-- 去会话：在企微客户端内直接打开与该顾客的企微单聊 -->
				<view v-if="detail.externalUserId" class="lf-btn is-ghost is-block chat-btn" @tap="goChat">
					<text>去会话</text>
				</view>

				<!-- 近期订单 -->
				<view v-if="detail.recentOrders.length" class="lf-card">
					<text class="card__title">近期订单</text>
					<view v-for="(o, i) in detail.recentOrders" :key="o.id" class="order">
						<view class="order__top">
							<text class="order__no">{{ o.orderNo || o.id }}</text>
							<text class="order__status">{{ o.statusLabel || "—" }}</text>
						</view>
						<text v-if="o.itemSummary" class="order__items">{{ o.itemSummary }}</text>
						<view class="order__foot">
							<text class="order__time">{{ formatDateTime(o.createdAt, "—") }}</text>
							<text v-if="o.paidFen !== null" class="order__paid">￥{{ fenToYuan(o.paidFen) }}</text>
						</view>
						<view v-if="i < detail.recentOrders.length - 1" class="order__gap"></view>
					</view>
				</view>

				<!-- 券 -->
				<view v-if="detail.coupons.length" class="lf-card">
					<text class="card__title">顾客券</text>
					<view v-for="(c, ci) in detail.coupons" :key="c.title + ci" class="coupon">
						<view class="coupon__main">
							<text class="coupon__title">{{ c.title }}</text>
							<text v-if="c.storeName" class="coupon__store">{{ c.storeName }}</text>
						</view>
						<view class="coupon__side">
							<text class="coupon__status">{{ c.statusLabel || "—" }}</text>
							<text v-if="c.redeemedAt" class="coupon__time">{{ formatNewsTime(c.redeemedAt) }}</text>
						</view>
					</view>
				</view>

				<!-- 测肤摘要（契约绝不含照片，前端不读照片字段） -->
				<view v-if="detail.skinSummary" class="lf-card">
					<view class="skin__head">
						<text class="card__title">测肤摘要</text>
						<text v-if="detail.skinSummary.reportDate" class="skin__date">{{ formatNewsTime(detail.skinSummary.reportDate) }}</text>
					</view>
					<view v-if="detail.skinSummary.skinType" class="skin__type-row">
						<text class="skin__type">{{ detail.skinSummary.skinType }}</text>
					</view>
					<view v-if="detail.skinSummary.concerns.length" class="skin__chips">
						<text v-for="(concern, i) in detail.skinSummary.concerns" :key="i" class="skin__chip">{{ concern }}</text>
					</view>
					<text v-if="detail.skinSummary.summary" class="skin__summary">{{ detail.skinSummary.summary }}</text>
				</view>

				<!-- 记忆卡：列表 + 写记忆 -->
				<view class="lf-card">
					<view class="mem__head">
						<text class="card__title">顾客记忆</text>
						<text class="mem__count">{{ detail.memories.length ? detail.memories.length + " 条" : "" }}</text>
					</view>

					<view v-if="detail.memories.length" class="mem__list">
						<view v-for="m in detail.memories" :key="m.id" class="mem">
							<view class="mem__top">
								<text class="mem__type">{{ mallMemoryTypeLabel(m.type) || "记忆" }}</text>
								<text v-if="m.subject" class="mem__subject">{{ m.subject }}</text>
								<text v-if="isPendingMemory(m)" class="mem__pending">AI 待确认</text>
								<text class="mem__source">{{ memorySourceLabel(m.sourceType) }}</text>
							</view>
							<text class="mem__content">{{ m.content }}</text>
							<text class="mem__time">{{ formatNewsTime(m.createdAt) }}</text>
						</view>
					</view>
					<text v-else class="state-card__text">还没有记忆。相处中留意到的偏好和禁忌，写下来下次接得更快。</text>

					<view class="mem-form">
						<view class="mem-form__label">写一条记忆</view>
						<view class="mem-form__chips">
							<view
								v-for="t in MALL_MEMORY_TYPE_OPTIONS"
								:key="t.value"
								class="mem-form__chip"
								:class="{ 'is-on': formType === t.value, 'is-sensitive': t.sensitive }"
								@tap="formType = t.value"
							>
								{{ t.label }}
							</view>
						</view>
						<input
							v-model="formSubject"
							class="mem-form__subject"
							placeholder="主题词，选填（如：过敏原、香型偏好）"
							placeholder-class="mem-form__ph"
							:maxlength="12"
						/>
						<textarea
							v-model="formContent"
							class="mem-form__content"
							placeholder="一句话结论，如「对山椒素过敏，外用含辣产品会红肿」"
							placeholder-class="mem-form__ph"
							:maxlength="200"
							:auto-height="true"
						/>
						<view
							class="lf-btn is-sm mem-form__submit"
							:class="{ 'is-disabled': memorySubmitting || !formType || !formContent.trim() }"
							@tap="submitMemory"
						>
							写入记忆
						</view>
						<text class="mem-form__tip">过敏、健康类记录提交前会再确认一次</text>
					</view>
				</view>

				<!-- 任务历史 -->
				<view v-if="detail.tasks.length" class="lf-card">
					<text class="card__title">任务历史</text>
					<view v-for="t in detail.tasks" :key="t.id" class="ctask">
						<view class="ctask__main">
							<text class="ctask__title">{{ t.title }}</text>
							<text class="ctask__time">{{ formatNewsTime(t.createdAt) }}</text>
						</view>
						<text class="lf-kind" :class="'is-' + toneOf(mallTaskKind(t.taskType))">{{ kindOf(mallTaskKind(t.taskType)) }}</text>
						<text class="ctask__status" :class="{ 'is-done': t.status === 'DONE' }">{{ taskStatusLabel(t.status) }}</text>
					</view>
				</view>

				<!-- 码记录：null 整区隐藏 -->
				<view v-if="detail.itemcode !== null" class="lf-card">
					<text class="card__title">一物一码记录</text>
					<view v-if="detail.itemcode && detail.itemcode.length" class="codes">
						<view v-for="(row, i) in detail.itemcode" :key="i" class="codes__row">
							<text class="codes__kind">{{ itemcodeKindLabel(row.kind) }}</text>
							<view class="codes__main">
								<text class="codes__product">{{ row.productName || "产品信息缺失" }}</text>
								<text v-if="row.dealerName" class="codes__dealer">{{ row.dealerName }}</text>
							</view>
							<text class="codes__time">{{ formatNewsTime(row.soldAt) }}</text>
						</view>
					</view>
					<text v-else class="state-card__text">暂无扫码或售出记录。</text>
				</view>

				<text class="page-foot">去微信粘贴发送，系统不代发</text>
			</view>

			<view v-if="busy || memorySubmitting" class="lf-loading"><view class="lf-loading__box">处理中…</view></view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref, shallowRef } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import { MOCK } from "/@/config/mock";
import {
	mallStaffCustomerDetail,
	mallStaffCustomerMemoryAdd,
	mallStaffCustomerPhone,
	mallMemoryTypeLabel,
	mallMemoryNeedsConfirm,
	mallTaskKind,
	MALL_MEMORY_TYPE_OPTIONS,
	type MallStaffCustomerDetail,
	type MallStaffCustomerMemory,
} from "/@/cool/service/mall";
import { toast } from "/@/utils/feedback";
import { openCustomerChat } from "/@/utils/open-customer-chat";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { formatNewsTime, formatDateTime } from "/@/utils/datetime";
import { kindOf, taskStatusLabel, toneOf } from "/@/utils/staff-view";

const customerId = ref("");
const detail = ref<MallStaffCustomerDetail | null>(null);
const loading = ref(false);
const error = ref("");
const busy = ref(false);
let requestSeq = 0;

// 写记忆表单
const formType = ref("");
const formSubject = ref("");
const formContent = ref("");
const memorySubmitting = ref(false);

// 演示层动态加载：VITE_STAFF_MOCK=1 才 import /@/mock/*，产线路径零 mock 引用
const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
			applyDemoDetail();
		})
		.catch(() => {
			loading.value = false;
			error.value = "演示数据加载失败";
		});
}

const navTitle = computed(() => detail.value?.profile?.nickname || "顾客详情");

const pointsLabel = computed(() => {
	const n = detail.value?.profile?.pointsBalance;
	return n === null || n === undefined ? "—" : String(n);
});

const boundAtLabel = computed(() => formatNewsTime(detail.value?.profile?.boundAt || "") || detail.value?.profile?.boundAt || "");

const avaBg = computed(() => avaColors(detail.value?.profile?.nickname || "")[0]);
const avaFg = computed(() => avaColors(detail.value?.profile?.nickname || "")[1]);

const AVA_COLORS: Array<[string, string]> = [
	["#EFF6FF", "#1D4ED8"],
	["#ECFDF5", "#047857"],
	["#F5F3FF", "#6D28D9"],
	["#FEF2F2", "#B91C1C"],
	["#FFF7ED", "#B45309"],
];

function avaColors(seed: string): [string, string] {
	let sum = 0;
	for (const ch of seed) sum += ch.codePointAt(0) || 0;
	return AVA_COLORS[sum % AVA_COLORS.length];
}

function shortName(nickname: string) {
	const name = (nickname || "").trim();
	return name ? name.slice(0, 1) : "客";
}

function fenToYuan(fen: number) {
	return (fen / 100).toFixed(2).replace(/\.00$/, "");
}

/** AI 待确认记忆显示状态标：契约英文枚举或商城映射后的中文标签都要命中 */
function isPendingMemory(m: MallStaffCustomerMemory) {
	return m.status === "NEEDS_REVIEW" || m.status === "PENDING" || m.status === "待确认";
}

const MEMORY_SOURCE_LABELS: Record<string, string> = {
	PROFILE_RUN: "AI 画像",
	STAFFAPP: "手写",
	MANUAL: "手写",
	ADMIN: "后台",
	SIDEBAR: "企微侧边栏",
	AI: "AI",
};

function memorySourceLabel(sourceType: string) {
	return MEMORY_SOURCE_LABELS[sourceType] || sourceType || "";
}

const ITEMCODE_KIND_LABELS: Record<string, string> = {
	SCAN: "扫码",
	CLAIM: "领用",
	SOLD: "售出",
	SALE: "售出",
	PERFORMANCE: "业绩",
	POINTS: "积分",
	ACTIVATED: "激活",
};

function itemcodeKindLabel(kind: string) {
	return ITEMCODE_KIND_LABELS[kind.toUpperCase()] || kind || "记录";
}

// ============================================
// 数据装载：产线走真接口；演示层从 mock 取同形数据
// ============================================
async function loadDetail() {
	if (!customerId.value) {
		error.value = "缺少顾客编号，请从顾客列表重新进入。";
		return;
	}
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	try {
		if (MOCK) {
			// mock.value 就绪前先渲染骨架，加载完成后 applyDemoDetail 填充
			return;
		}
		const res = await mallStaffCustomerDetail(customerId.value);
		if (seq !== requestSeq) return;
		detail.value = res;
	} catch (err: any) {
		if (seq === requestSeq) {
			error.value = staffServiceErrorMessage(err);
			detail.value = null;
		}
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

function applyDemoDetail() {
	const all = (mock.value as any)?.CUSTOMER_DETAIL || {};
	const data = all[customerId.value] || all.default || null;
	if (data) {
		detail.value = JSON.parse(JSON.stringify(data)) as MallStaffCustomerDetail;
		loading.value = false;
	} else {
		loading.value = false;
		error.value = "演示数据里没有这位顾客";
	}
}

onLoad((options: any) => {
	customerId.value = options?.id ? String(options.id) : "";
	if (!MOCK) void loadDetail();
	else loading.value = true; // 等 mock 动态模块就绪
});

// ============================================
// 拨号：调 phone 接口取号后拨打；真号不落页面状态
// ============================================
async function callCustomer() {
	if (MOCK) {
		toast("演示：这里会取号并调起拨号");
		return;
	}
	if (isExperienceActive()) {
		expCallToast();
		return;
	}
	if (!detail.value || busy.value) return;
	busy.value = true;
	try {
		const phone = await mallStaffCustomerPhone(customerId.value);
		uni.makePhoneCall({
			phoneNumber: phone,
			fail: () => toast("未完成拨号"),
		});
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		busy.value = false;
	}
}

/** 去会话：在企微客户端内直接打开与该顾客的企微单聊（体验/非企微等分支由 util 处理） */
function goChat() {
	const externalUserId = detail.value?.externalUserId || "";
	if (!externalUserId) return;
	void openCustomerChat(externalUserId);
}

// ============================================
// 写记忆：敏感类（过敏/健康）提交前二次确认
// ============================================
async function submitMemory() {
	if (memorySubmitting.value) return;
	const type = formType.value;
	const content = formContent.value.trim();
	if (!type) {
		toast("请选择记忆类型");
		return;
	}
	if (!content) {
		toast("请填写记忆内容");
		return;
	}
	// 敏感类（过敏/健康）确认先于数据源分支：演示与产线同一条 UI 规则
	if (mallMemoryNeedsConfirm(type, content)) {
		uni.showModal({
			title: "确认提交敏感信息？",
			content: "这条记忆涉及过敏或健康状况，写入后会用于服务与回访提醒。请确认信息准确且顾客知情。",
			confirmText: "确认写入",
			cancelText: "再看看",
			success: (res) => {
				if (!res.confirm) return;
				if (MOCK) applyDemoMemory(type, content);
				else void doSubmitMemory();
			},
		});
		return;
	}
	if (MOCK) {
		applyDemoMemory(type, content);
		return;
	}
	await doSubmitMemory();
}

/** 演示分支：本地插入一条记忆，让表单有真实反馈 */
function applyDemoMemory(type: string, content: string) {
	if (detail.value) {
		detail.value = {
			...detail.value,
			memories: [
				{
					id: "demo-" + Date.now(),
					type,
					subject: formSubject.value.trim(),
					content,
					sourceType: "STAFFAPP",
					status: "ACTIVE",
					createdAt: new Date().toISOString(),
				},
				...detail.value.memories,
			],
		};
	}
	toast("演示：已记录这条记忆");
	formSubject.value = "";
	formContent.value = "";
}

async function doSubmitMemory() {
	if (!detail.value) return;
	memorySubmitting.value = true;
	try {
		const res = await mallStaffCustomerMemoryAdd(customerId.value, {
			type: formType.value,
			subject: formSubject.value.trim() || undefined,
			content: formContent.value.trim(),
		});
		if (res.memory) {
			detail.value = { ...detail.value, memories: [res.memory, ...detail.value.memories] };
		} else {
			await loadDetail();
		}
		writeToast(res.tip || "已写入记忆");
		formSubject.value = "";
		formContent.value = "";
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		memorySubmitting.value = false;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/customer/list" }),
	});
}
</script>

<style lang="scss" scoped>
.detail-body {
	padding-top: 6rpx;
}

.card__title {
	display: block;
	font-family: $lf-serif;
	font-size: 30rpx;
	line-height: 1.3;
	margin-bottom: 18rpx;
}

/* 资料卡 */
.prof {
	display: flex;
	align-items: center;
	gap: 22rpx;
}

.prof__ava {
	width: 96rpx;
	height: 96rpx;
	font-size: 38rpx;
}

.prof__main {
	flex: 1;
	min-width: 0;
}

.prof__top {
	display: flex;
	align-items: center;
	gap: 14rpx;
	margin-bottom: 8rpx;
}

.prof__name {
	font-size: 33rpx;
	font-weight: 500;
	line-height: 1.3;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.prof__level {
	flex: none;
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #f5f3ff;
	color: #6e47b0;
	font-size: 19rpx;
	line-height: 1.3;
}

.prof__phone {
	display: block;
	font-size: 25rpx;
	color: #8a8a92;
}

.prof__wecom {
	display: flex;
	align-items: center;
	gap: 8rpx;
	flex: none;
	padding: 8rpx 18rpx;
	border-radius: 999rpx;
	background: #ecfdf5;
	color: #047857;
	font-size: 20rpx;
}

.prof__stats {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 16rpx;
	margin-top: 26rpx;
}

.prof__stat {
	background: #f6f5f8;
	border-radius: 24rpx;
	padding: 20rpx 18rpx;
}

.prof__stat-v {
	display: block;
	font-size: 27rpx;
	font-weight: 500;
	line-height: 1.3;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.prof__stat-l {
	display: block;
	margin-top: 8rpx;
	font-size: 20rpx;
	color: #8a8a92;
}

.prof__bound-at {
	display: block;
	margin-top: 16rpx;
	font-size: 20rpx;
	color: #a8a8b0;
}

.call-btn {
	display: flex;
	margin-top: 24rpx;
	gap: 14rpx;
}

.chat-btn {
	margin: 20rpx 0 24rpx;
}

/* 无「去会话」按钮时，拨打按钮与下方卡片的间距 */
.call-btn + .lf-card {
	margin-top: 24rpx;
}

/* 近期订单 */
.order {
	padding: 4rpx 0;
}

.order__gap {
	height: 1rpx;
	background: #f0f0f4;
	margin: 18rpx 0;
}

.order__top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
}

.order__no {
	font-size: 25rpx;
	font-weight: 500;
	word-break: break-all;
}

.order__status {
	flex: none;
	font-size: 21rpx;
	color: #6e47b0;
}

.order__items {
	display: block;
	margin-top: 8rpx;
	font-size: 23rpx;
	color: #5c5c64;
	line-height: 1.5;
}

.order__foot {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-top: 10rpx;
}

.order__time {
	font-size: 21rpx;
	color: #8a8a92;
}

.order__paid {
	font-size: 23rpx;
	font-weight: 500;
}

/* 券 */
.coupon {
	display: flex;
	align-items: center;
	gap: 20rpx;
	padding: 14rpx 0;
	border-bottom: 1rpx solid #f0f0f4;
}

.coupon:last-child {
	border-bottom: 0;
}

.coupon__main {
	flex: 1;
	min-width: 0;
}

.coupon__title {
	display: block;
	font-size: 25rpx;
	font-weight: 500;
	line-height: 1.4;
}

.coupon__store {
	display: block;
	margin-top: 6rpx;
	font-size: 21rpx;
	color: #8a8a92;
}

.coupon__side {
	flex: none;
	text-align: right;
}

.coupon__status {
	display: block;
	font-size: 21rpx;
	color: #6e47b0;
}

.coupon__time {
	display: block;
	margin-top: 6rpx;
	font-size: 20rpx;
	color: #a8a8b0;
}

/* 测肤摘要 */
.skin__head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 20rpx;
}

.skin__head .card__title {
	margin-bottom: 12rpx;
}

.skin__date {
	font-size: 21rpx;
	color: #a8a8b0;
}

.skin__type-row {
	margin-bottom: 14rpx;
}

.skin__type {
	display: inline-block;
	padding: 8rpx 20rpx;
	border-radius: 999rpx;
	background: #e8edc8;
	color: #4a5530;
	font-size: 22rpx;
	font-weight: 500;
}

.skin__chips {
	display: flex;
	flex-wrap: wrap;
	gap: 12rpx;
	margin-bottom: 16rpx;
}

.skin__chip {
	padding: 8rpx 18rpx;
	border-radius: 999rpx;
	background: #f6f5f8;
	color: #5c5c64;
	font-size: 21rpx;
}

.skin__summary {
	display: block;
	font-family: $lf-serif;
	font-size: 25rpx;
	line-height: 1.6;
	color: #2a2a2e;
}

/* 记忆卡 */
.mem__head {
	display: flex;
	align-items: baseline;
	gap: 14rpx;
}

.mem__head .card__title {
	margin-bottom: 12rpx;
}

.mem__count {
	font-size: 21rpx;
	color: #a8a8b0;
}

.mem__list {
	display: flex;
	flex-direction: column;
	gap: 18rpx;
	margin-bottom: 8rpx;
}

.mem {
	background: #f6f5f8;
	border-radius: 24rpx;
	padding: 20rpx 24rpx;
}

.mem__top {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 10rpx 14rpx;
	margin-bottom: 10rpx;
}

.mem__type {
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #efe8f7;
	color: #6e47b0;
	font-size: 19rpx;
}

.mem__subject {
	font-size: 21rpx;
	font-weight: 500;
	color: #2a2a2e;
}

.mem__pending {
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #fffbeb;
	color: #b45309;
	font-size: 19rpx;
}

.mem__source {
	margin-left: auto;
	font-size: 19rpx;
	color: #a8a8b0;
}

.mem__content {
	display: block;
	font-size: 23rpx;
	line-height: 1.55;
	color: #2a2a2e;
}

.mem__time {
	display: block;
	margin-top: 10rpx;
	font-size: 19rpx;
	color: #a8a8b0;
}

/* 写记忆表单 */
.mem-form {
	margin-top: 24rpx;
	padding-top: 24rpx;
	border-top: 1rpx solid #f0f0f4;
}

.mem-form__label {
	display: block;
	font-size: 25rpx;
	font-weight: 500;
	margin-bottom: 16rpx;
}

.mem-form__chips {
	display: flex;
	flex-wrap: wrap;
	gap: 12rpx;
	margin-bottom: 18rpx;
}

.mem-form__chip {
	padding: 12rpx 22rpx;
	border-radius: 999rpx;
	border: 1rpx solid #e6e6ec;
	background: #fff;
	font-size: 22rpx;
	font-weight: 500;
	line-height: 1;
	color: #5c5c64;
}

.mem-form__chip.is-on {
	background: #1c1c22;
	color: #fff;
	border-color: transparent;
}

.mem-form__chip.is-sensitive:not(.is-on) {
	border-color: #f0d9b5;
	color: #b45309;
}

.mem-form__subject {
	background: #fff;
	border: 1rpx solid #e6e6ec;
	border-radius: 24rpx;
	padding: 18rpx 24rpx;
	font-size: 23rpx;
	margin-bottom: 14rpx;
}

.mem-form__content {
	background: #fff;
	border: 1rpx solid #e6e6ec;
	border-radius: 24rpx;
	padding: 18rpx 24rpx;
	font-size: 23rpx;
	width: auto;
	min-height: 120rpx;
	box-sizing: border-box;
	margin-bottom: 18rpx;
}

.mem-form__ph {
	color: #a8a8b0;
}

.mem-form__submit {
	align-self: flex-start;
	display: inline-block;
}

.mem-form__tip {
	display: block;
	margin-top: 14rpx;
	font-size: 19rpx;
	color: #a8a8b0;
}

/* 任务历史 */
.ctask {
	display: flex;
	align-items: center;
	gap: 16rpx;
	padding: 14rpx 0;
	border-bottom: 1rpx solid #f0f0f4;
}

.ctask:last-child {
	border-bottom: 0;
}

.ctask__main {
	flex: 1;
	min-width: 0;
}

.ctask__title {
	display: block;
	font-size: 25rpx;
	font-weight: 500;
	line-height: 1.4;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ctask__time {
	display: block;
	margin-top: 4rpx;
	font-size: 20rpx;
	color: #a8a8b0;
}

.ctask__status {
	flex: none;
	font-size: 21rpx;
	color: #8a8a92;
}

.ctask__status.is-done {
	color: #047857;
}

/* 码记录 */
.codes__row {
	display: flex;
	align-items: flex-start;
	gap: 18rpx;
	padding: 12rpx 0;
	border-bottom: 1rpx solid #f0f0f4;
}

.codes__row:last-child {
	border-bottom: 0;
}

.codes__kind {
	flex: none;
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #f0f0f4;
	color: #5c5c64;
	font-size: 19rpx;
}

.codes__main {
	flex: 1;
	min-width: 0;
}

.codes__product {
	display: block;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1.4;
}

.codes__dealer {
	display: block;
	margin-top: 4rpx;
	font-size: 20rpx;
	color: #8a8a92;
}

.codes__time {
	flex: none;
	font-size: 20rpx;
	color: #a8a8b0;
}

.page-foot {
	display: block;
	text-align: center;
	padding: 10rpx 0 40rpx;
	font-size: 20rpx;
	color: #c4c4cc;
}

.state-card {
	padding: 34rpx 32rpx;
}

.state-card__title {
	display: block;
	font-size: 29rpx;
	font-weight: 500;
	margin-bottom: 10rpx;
}

.state-card__text {
	display: block;
	font-size: 23rpx;
	line-height: 1.6;
	color: #8a8a92;
}

.retry {
	margin-top: 24rpx;
}
</style>

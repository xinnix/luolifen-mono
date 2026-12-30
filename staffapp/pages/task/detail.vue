<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main"><text class="lf-nav__title">{{ navTitle }}</text></view>
			</view>

			<view v-if="loading && !view" class="lf-empty">正在加载任务详情…</view>
			<view v-else-if="error" class="lf-body detail-body">
				<view class="lf-card lf-card--flat state-card">
					<text class="state-card__title">任务详情暂不可用</text>
					<text class="state-card__text">{{ error }}</text>
					<view class="lf-btn is-ghost is-sm retry" @tap="loadDetail">重新加载</view>
				</view>
			</view>

			<view v-else-if="view" class="lf-body detail-body">
				<view class="meta">
					<text class="lf-kind" :class="'is-' + toneOf(view.kind)">{{ kindOf(view.kind) }}</text>
					<text class="meta__text">{{ view.metaText }}</text>
					<text v-if="statusBadge" class="meta__status">{{ statusBadge }}</text>
				</view>

				<!-- 1204 演示层：小芬刚建的批量回访 -->
				<view v-if="view.isBatch" class="lf-card">
					<text class="batch-text">这是小芬刚建的 12 条批量回访，明天上午开始逐条排。到时会把每位顾客的话术先写好。</text>
				</view>

				<!-- 1) CUSTOMER 顾客跟进/回访 -->
				<template v-else-if="category === 'CUSTOMER'">
					<view class="lf-card">
						<text class="card__title">顾客要点</text>
						<view v-if="view.points.length" class="points">
							<view v-for="(p, i) in view.points" :key="i" class="points__item">
								<view class="points__dot"></view>
								<text>{{ p }}</text>
							</view>
						</view>
						<text v-else class="state-card__text">暂无顾客要点。</text>
						<view v-if="view.customerId" class="view-customer-row" @tap="goCustomer">
							<text class="view-customer">查看顾客资料</text>
							<ui-icon name="right" :size="22" color="#6E47B0" />
						</view>
					</view>

					<view class="lf-card script-card">
						<view class="script__tools">
							<view class="script__ai">
								<ui-icon name="spark" :size="24" color="#6E47B0" />
								<text>小芬写的 · 发送前可以改</text>
							</view>
							<text class="script__alt" @tap="toggleAlt">换一版</text>
						</view>
						<view class="script__box" :class="{ 'is-empty': !view.script }">
							<text>{{ view.script || "暂无话术，点「生成话术」让小芬写一版。" }}</text>
						</view>
						<view class="script__actions">
							<view class="lf-btn is-ghost is-sm" @tap="copyScript">复制</view>
							<view class="lf-btn is-ghost is-sm" @tap="generateScript(false)">生成话术</view>
							<text class="script__note">去微信粘贴发送，系统不代发</text>
						</view>
					</view>

					<view v-if="actions.dial" class="lf-btn is-block call-btn" @tap="call">
						<ui-icon name="phone" :size="30" color="#FFFFFF" />
						<text>{{ dialLabel }}</text>
					</view>
					<view
						v-if="actions.chat || view.externalUserId"
						class="lf-btn is-ghost is-block chat-btn"
						@tap="goChat"
					>
						<text>去会话</text>
					</view>
				</template>

				<!-- 2/3/4) GOODS / PERFORMANCE / GENERIC：键值明细卡 -->
				<template v-else>
					<view class="lf-card">
						<view v-if="displayRows.length" class="rows">
							<view v-for="(r, i) in displayRows" :key="i" class="rows__row">
								<text class="rows__k">{{ r.label }}</text>
								<text class="rows__v">{{ r.value }}</text>
							</view>
						</view>
						<text v-else class="state-card__text">暂无更多任务明细。</text>
						<text v-if="view.tip" class="lf-tip">{{ view.tip }}</text>
					</view>

					<!-- 1204 演示层的自定义按钮 -->
					<template v-if="view.isMock">
						<view v-if="demoTask && (demoTask.primary || demoTask.secondary)" class="goods-actions">
							<view v-if="demoTask.primary" class="lf-btn is-block" @tap="onPrimary">
								{{ primaryDone && demoTask.primary.draft ? demoTask.primary.draft : demoTask.primary.label }}
							</view>
							<view v-if="demoTask.secondary" class="lf-btn is-ghost is-block" @tap="toastSecondary">
								{{ demoTask.secondary.label }}
							</view>
						</view>
					</template>
					<view v-else-if="showPrimaryAction" class="goods-actions">
						<view class="lf-btn is-block" @tap="goAction">{{ primaryLabel }}</view>
					</view>
				</template>

				<template v-if="!view.isBatch">
				<!-- 结果登记：按 category 渲染 resultOptions -->
				<view class="lf-sec result-sec">
					<view class="result-head">
						<text class="lf-sec__title result-title">结果登记</text>
						<text v-if="resultSummary" class="result-state">{{ resultSummary }}</text>
					</view>
				</view>
				<view v-if="!resultLocked" class="result-row">
					<view
						v-for="opt in resultOptions"
						:key="opt.value"
						class="result"
						:class="{ 'is-on': selectedOutcome === opt.value }"
						@tap="chooseResult(opt)"
					>
						{{ opt.label }}
					</view>
				</view>
				<view v-else class="lf-card lf-card--flat result-done">
					<text class="result-done__text">已处理：{{ resultSummary }}</text>
				</view>

				<!-- 小芬建议：后端下发 next 才展示 -->
				<view v-if="view.next" class="lf-card lf-card--lilac next">
					<view class="next__head">
						<view class="next__spark"><ui-icon name="spark" :size="26" color="#2A2A2E" /></view>
						<text class="next__title">小芬建议</text>
					</view>
					<text class="next__text">{{ view.next }}</text>
					<view v-if="view.isMock" class="lf-btn is-sm" @tap="remember">好，帮我记上</view>
				</view>

				<view v-if="actions.reschedule || actions.urge" class="detail-actions">
					<view v-if="actions.reschedule" class="lf-btn is-ghost is-sm" @tap="reschedule">改期</view>
					<view v-if="actions.urge" class="lf-btn is-ghost is-sm" @tap="urge">催办</view>
				</view>
				</template>
			</view>

			<view v-if="busy" class="lf-loading"><view class="lf-loading__box">处理中…</view></view>
			<tabbar current="tasks" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref, shallowRef } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import {
	mallStaffCustomerPhone,
	mallStaffTask,
	mallStaffTaskComplete,
	mallStaffTaskReschedule,
	mallStaffTaskScript,
	mallStaffTaskUrge,
	type MallStaffTaskDetail,
} from "/@/cool/service/mall";
import { refreshStaffBadge } from "/@/state/staff-badge";
import { copyText, toast } from "/@/utils/feedback";
import { openCustomerChat } from "/@/utils/open-customer-chat";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { kindOf, outcomeToEnum, taskStatusLabel, toneOf } from "/@/utils/staff-view";
import {
	customerDetailPath,
	defaultAllowedActions,
	defaultResultOptions,
	inferTaskCategory,
	isResultProcessed,
	maskPhone,
	resolveActiveScript,
	resolveTaskActionPath,
	statusAfterResult,
	taskOutcomeSummary,
	type TaskAllowedActions,
	type TaskCategory,
	type TaskResultOption,
	type TaskRow,
} from "/@/utils/task-detail";

const taskId = ref("");
const primaryDone = ref(false);

const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
let mockPromise: Promise<any> | null = null;
async function ensureMock() {
	if (!MOCK) return null;
	if (mock.value) return mock.value;
	if (!mockPromise) {
		mockPromise = import("/@/mock/context").then((ctx) => {
			mock.value = ctx;
			return ctx;
		});
	}
	return mockPromise;
}

const task = ref<MallStaffTaskDetail | null>(null);
const loading = ref(!!MOCK);
const error = ref("");
const busy = ref(false);
const scriptText = ref("");
let requestSeq = 0;

const demoTask = computed<any>(() => {
	if (!MOCK || !mock.value) return null;
	return mock.value.findTask(taskId.value) || mock.value.roleData().tasks[0] || null;
});

/** 页面统一视图：产线/体验模式来自 MallStaffTaskDetail，1204 演示层由 demoTask 适配 */
interface TaskView {
	id: string;
	kind: string;
	title: string;
	sub: string;
	metaText: string;
	status: string;
	outcome: string;
	category: TaskCategory;
	rows: TaskRow[];
	points: string[];
	script: string;
	alt: string;
	tip: string;
	next: string;
	customerId: string;
	customerName: string | null;
	phoneMasked: string | null;
	externalUserId: string;
	actionKey: string;
	codeValue: string;
	taskType: string;
	allowedActions: TaskAllowedActions;
	resultOptions: TaskResultOption[];
	isBatch: boolean;
	isMock: boolean;
}

/** 1204 演示层结果标签（中文）→ 枚举值 */
function mockOutcomeOf(
	category: TaskCategory,
	options: TaskResultOption[],
	resultLabel: string
): string {
	if (!resultLabel) return "";
	const hit = options.find((opt) => opt.label === resultLabel || opt.value === resultLabel);
	if (hit) return hit.value;
	return category === "CUSTOMER" ? outcomeToEnum(resultLabel) : resultLabel;
}

const mockView = computed<TaskView | null>(() => {
	if (!MOCK || !mock.value) return null;
	const t = demoTask.value;
	if (!t) return null;
	const isBatch = !!t._batch;
	const customerLike =
		!isBatch &&
		(!!t.script ||
			(Array.isArray(t.points) && t.points.length > 0) ||
			inferTaskCategory({ kind: t.kind, customerId: t.customerId }) === "CUSTOMER");
	const category: TaskCategory = isBatch ? "GENERIC" : customerLike ? "CUSTOMER" : "GOODS";
	const resultOptions = defaultResultOptions(category);
	const storedResult = String(mock.value.demo.result[t.id] || "");
	const status = mock.value.demo.done[t.id] ? "DONE" : "PENDING";
	return {
		id: t.id,
		kind: t.kind,
		title: t.title || "任务详情",
		sub: t.sub || "",
		metaText: [t.due, t.sub].filter(Boolean).join(" · "),
		status,
		outcome: mockOutcomeOf(category, resultOptions, storedResult),
		category,
		rows: (t.rows || []).map((r: any) => ({
			label: Array.isArray(r) ? String(r[0] ?? "") : String(r?.label ?? ""),
			value: Array.isArray(r) ? String(r[1] ?? "") : String(r?.value ?? ""),
		})),
		points: Array.isArray(t.points) ? t.points : [],
		script: mock.value.demo.scriptAlt[t.id] ? t.alt || "" : t.script || "",
		alt: t.alt || "",
		tip: t.tip || "",
		next: t.next || "",
		customerId: t.customerId || "",
		customerName: category === "CUSTOMER" ? t.title || null : null,
		phoneMasked: t.phone ? maskPhone(t.phone) : null,
		externalUserId: t.externalUserId || "",
		actionKey: "",
		codeValue: "",
		taskType: "",
		allowedActions: {
			complete: true,
			reschedule: true,
			urge: true,
			script: category === "CUSTOMER",
			dial: category === "CUSTOMER",
			chat: !!t.externalUserId,
		},
		resultOptions,
		isBatch,
		isMock: true,
	};
});

const realView = computed<TaskView | null>(() => {
	const t = task.value;
	if (!t) return null;
	return {
		id: t.id,
		kind: t.kind,
		title: t.title,
		sub: t.sub,
		metaText: `${t.due || taskStatusLabel(t.status)}${t.sub ? " · " + t.sub : ""}`,
		status: t.status,
		outcome: t.outcome || "",
		category: t.category,
		rows: t.rows,
		points: t.points,
		script: scriptText.value || t.script,
		alt: t.alt,
		tip: t.tip,
		next: t.next,
		customerId: t.customerId,
		customerName: t.customerName,
		phoneMasked: t.phoneMasked,
		externalUserId: t.externalUserId,
		actionKey: t.actionKey || "",
		codeValue: t.codeValue,
		taskType: t.taskType,
		allowedActions: t.allowedActions,
		resultOptions: t.resultOptions,
		isBatch: false,
		isMock: false,
	};
});

const view = computed<TaskView | null>(() => (MOCK ? mockView.value : realView.value));

const category = computed<TaskCategory>(() => view.value?.category || "CUSTOMER");
const actions = computed<TaskAllowedActions>(
	() => view.value?.allowedActions || defaultAllowedActions({ category: category.value })
);
const resultOptions = computed<TaskResultOption[]>(() =>
	view.value?.resultOptions?.length ? view.value.resultOptions : defaultResultOptions(category.value)
);

/** 当前选中结果：task.outcome 匹配 resultOptions.value（兼容中文标签/大小写） */
const selectedOutcome = computed(() => {
	const raw = String(view.value?.outcome || "").trim();
	if (!raw) return "";
	const upper = raw.toUpperCase();
	const hit = resultOptions.value.find(
		(opt) => opt.value.toUpperCase() === upper || opt.label === raw
	);
	if (hit) return hit.value;
	if (category.value === "CUSTOMER") return outcomeToEnum(raw);
	return upper;
});

const resultSummary = computed(() =>
	taskOutcomeSummary(category.value, view.value?.status, selectedOutcome.value, resultOptions.value)
);

/** 非 CUSTOMER 任务已完成/已取消：显示已处理态并隐藏结果按钮 */
const resultLocked = computed(
	() =>
		category.value !== "CUSTOMER" &&
		isResultProcessed(category.value, selectedOutcome.value, view.value?.status)
);

const statusBadge = computed(() => {
	const v = view.value;
	if (!v) return "";
	if (v.status && v.status.toUpperCase() !== "PENDING") return taskStatusLabel(v.status);
	if (resultSummary.value && resultLocked.value) return resultSummary.value;
	return "";
});

/** GOODS/PERFORMANCE/GENERIC 明细：rows 为空时回退说明/占位 */
const displayRows = computed<TaskRow[]>(() => {
	const v = view.value;
	if (!v) return [];
	if (v.rows.length) return v.rows;
	if (v.category === "GENERIC" && v.sub) return [{ label: "说明", value: v.sub }];
	return [];
});

const actionPath = computed(() => {
	const v = view.value;
	if (!v) return "";
	const key =
		v.category === "PERFORMANCE" && !v.actionKey ? "go_performance" : v.actionKey;
	return resolveTaskActionPath(key, {
		customerId: v.customerId,
		codeValue: v.codeValue,
		taskType: v.taskType,
	});
});

const showPrimaryAction = computed(() => {
	const v = view.value;
	if (!v || v.isMock) return false;
	if (v.category === "PERFORMANCE") return true;
	if (v.category === "GOODS") return !!(v.actionKey || actionPath.value);
	return false;
});

const primaryLabel = computed(() => (category.value === "PERFORMANCE" ? "去登记" : "去处理"));

const dialLabel = computed(() => {
	const masked = view.value?.phoneMasked ? " " + view.value.phoneMasked : "";
	return "拨打" + masked;
});

const navTitle = computed(() => {
	if (view.value?.isMock && demoTask.value) {
		const t = demoTask.value;
		return t.script ? "回访" + t.title : t.title;
	}
	return view.value?.title || task.value?.title || "任务详情";
});

async function loadDetail() {
	if (!taskId.value) {
		error.value = "缺少任务编号，请从任务列表重新进入。";
		return;
	}
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	try {
		const detail = await mallStaffTask(taskId.value);
		if (seq !== requestSeq) return;
		task.value = detail;
		scriptText.value = detail.script;
	} catch (err: any) {
		if (seq === requestSeq) {
			error.value = staffServiceErrorMessage(err);
			task.value = null;
		}
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

onLoad((options: any) => {
	taskId.value = options?.id ? String(options.id) : MOCK ? "g1" : "";
	if (MOCK) {
		void ensureMock().finally(() => {
			loading.value = false;
		});
	} else {
		void loadDetail();
	}
});

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/tasks" }),
	});
}

function toggleAlt() {
	if (MOCK && mock.value) {
		const t = demoTask.value;
		if (t) mock.value.demo.scriptAlt[t.id] = !mock.value.demo.scriptAlt[t.id];
		return;
	}
	void generateScript(true);
}

async function generateScript(shift: boolean) {
	if (MOCK || !task.value || busy.value) return;
	busy.value = true;
	try {
		const res = await mallStaffTaskScript(task.value.id, { shift });
		// 契约：script 恒主版、alt 恒备版，active 表示当前应展示哪一版
		const shown = resolveActiveScript(res);
		if (shown) {
			scriptText.value = shown;
		}
		if (res.degraded) {
			toast("AI 暂不可用，已用通用模板");
		} else if (shown) {
			toast(shift ? "已换一版" : "话术已更新");
		} else {
			toast("暂时没有生成话术，请稍后重试");
		}
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		busy.value = false;
	}
}

function copyScript() {
	copyText(view.value?.script || "", "已复制，去微信粘贴发送");
}

async function chooseResult(option: TaskResultOption) {
	const v = view.value;
	if (!v || busy.value) return;
	if (resultLocked.value) return;
	if (MOCK && mock.value) {
		mock.value.setResult(v.id, option.label);
		if (v.category !== "CUSTOMER") {
			if (option.value === "COMPLETED" || option.value === "CANCELLED") {
				mock.value.markDone(v.id, option.label);
			} else {
				mock.value.demo.done[v.id] = false;
			}
		}
		toast("已记下：" + option.label);
		return;
	}
	if (!task.value) return;
	busy.value = true;
	try {
		await mallStaffTaskComplete(task.value.id, option.value);
		const next = statusAfterResult(v.category, option.value);
		task.value = { ...task.value, status: next.status, outcome: next.outcome };
		writeToast("已登记：" + option.label);
		void refreshStaffBadge();
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		busy.value = false;
	}
}

function reschedule() {
	if (MOCK) {
		toast("演示：已改期");
		return;
	}
	const v = view.value;
	if (!v || busy.value) return;
	uni.showActionSheet({
		itemList: ["明天 10:00", "后天 10:00", "下周一 10:00"],
		success: async (res) => {
			const days = [1, 2, 7][res.tapIndex] || 1;
			const due = new Date();
			due.setDate(due.getDate() + days);
			due.setHours(10, 0, 0, 0);
			busy.value = true;
			try {
				await mallStaffTaskReschedule(v.id, due.toISOString());
				writeToast("已改期");
				await loadDetail();
			} catch (err: any) {
				toast(staffServiceErrorMessage(err));
			} finally {
				busy.value = false;
			}
		},
	});
}

async function urge() {
	if (MOCK) {
		toast("演示：已催办");
		return;
	}
	const v = view.value;
	if (!v || busy.value) return;
	busy.value = true;
	try {
		await mallStaffTaskUrge(v.id);
		writeToast("已催办");
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		busy.value = false;
	}
}

/** GOODS 去处理 / PERFORMANCE 去登记 */
function goAction() {
	const v = view.value;
	if (!v) return;
	if (actionPath.value) {
		uni.navigateTo({ url: actionPath.value });
		return;
	}
	toast("请从工具页处理");
}

/** CUSTOMER 拨号：走顾客取号接口拿真号，绝不用任务详情明文号 */
async function call() {
	if (MOCK) {
		toast("演示：这里会调起拨号");
		return;
	}
	if (isExperienceActive()) {
		expCallToast();
		return;
	}
	const v = view.value;
	if (!v) return;
	if (!v.customerId) {
		toast("暂无可拨号码");
		return;
	}
	if (busy.value) return;
	busy.value = true;
	try {
		const phone = await mallStaffCustomerPhone(v.customerId);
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

/** 任务带顾客标识时跳顾客详情（M3-F） */
function goCustomer() {
	const url = customerDetailPath(view.value?.customerId || "");
	if (url) uni.navigateTo({ url });
}

/** 去会话：在企微客户端内直接打开与该顾客的企微单聊（体验/非企微等分支由 util 处理） */
function goChat() {
	const externalUserId = view.value?.externalUserId || "";
	if (!externalUserId) return;
	void openCustomerChat(externalUserId);
}

function remember() {
	toast(demoTask.value?.okToast || "已记下");
}

function toastSecondary() {
	const t = demoTask.value;
	if (!t?.secondary) return;
	toast(t.secondary.toast || t.secondary.label);
}

function onPrimary() {
	const t = demoTask.value;
	if (!t?.primary) return;
	if (t.primary.draft) {
		primaryDone.value = true;
		toast(t.primary.draftToast || "草稿已生成");
		return;
	}
	toast(t.primary.toast || t.primary.label);
}
</script>

<style lang="scss" scoped>
.detail-body {
	padding-top: 6rpx;
}

.batch-text {
	display: block;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.6;
}

.meta {
	display: flex;
	align-items: center;
	gap: 14rpx;
	margin-bottom: 22rpx;
	flex-wrap: wrap;
}

.meta__text {
	font-size: 22rpx;
	color: #8a8a92;
}

.meta__status {
	font-size: 21rpx;
	font-weight: 500;
	color: #6e47b0;
	background: #efe8f7;
	border-radius: 999rpx;
	padding: 6rpx 16rpx;
	line-height: 1;
}

.card__title {
	display: block;
	font-family: $lf-serif;
	font-size: 30rpx;
	line-height: 1.3;
	margin-bottom: 18rpx;
}

.rows {
	display: flex;
	flex-direction: column;
}

.rows__row {
	display: flex;
	justify-content: space-between;
	gap: 24rpx;
	padding: 15rpx 0;
	border-bottom: 1rpx solid #e6e6ec;
	font-size: 25rpx;
}

.rows__row:last-child {
	border-bottom: 0;
}

.rows__k {
	color: #8a8a92;
	flex: none;
}

.rows__v {
	text-align: right;
	word-break: break-all;
}

.goods-actions,
.detail-actions {
	display: flex;
	flex-direction: column;
	gap: 18rpx;
	margin-top: 28rpx;
}

.detail-actions {
	flex-direction: row;
	flex-wrap: wrap;
}

.points {
	display: flex;
	flex-direction: column;
	gap: 18rpx;
}

.points__item {
	display: flex;
	align-items: flex-start;
	gap: 14rpx;
	font-size: 25rpx;
	line-height: 1.55;
	color: #2a2a2e;
}

.points__dot {
	width: 10rpx;
	height: 10rpx;
	border-radius: 50%;
	background: #6e47b0;
	flex: none;
	margin-top: 16rpx;
}

.view-customer-row {
	display: flex;
	align-items: center;
	gap: 8rpx;
	margin-top: 20rpx;
}

.view-customer {
	font-size: 23rpx;
	font-weight: 500;
	color: #6e47b0;
}

.script__tools {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 18rpx;
}

.script__ai {
	display: flex;
	align-items: center;
	gap: 8rpx;
	font-size: 22rpx;
	color: #8a8a92;
}

.script__alt {
	font-size: 23rpx;
	font-weight: 500;
	color: #6e47b0;
}

.script__box {
	background: #efe8f7;
	border-radius: 28rpx;
	padding: 26rpx;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.6;
	white-space: pre-wrap;
	word-break: break-word;
}

.script__box.is-empty {
	background: #f6f5f8;
	color: #8a8a92;
	font-family: $lf-sans;
	font-size: 24rpx;
}

.script__actions {
	display: flex;
	align-items: center;
	gap: 18rpx;
	margin-top: 20rpx;
	flex-wrap: wrap;
}

.script__note {
	font-size: 21rpx;
	color: #8a8a92;
}

.call-btn {
	display: flex;
	margin-top: 28rpx;
	gap: 14rpx;
}

.chat-btn {
	margin-top: 20rpx;
}

.result-sec {
	margin: 38rpx 0 16rpx;
}

.result-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
}

.result-title {
	font-size: 30rpx;
}

.result-state {
	font-size: 22rpx;
	font-weight: 500;
	color: #6e47b0;
}

.result-row {
	display: flex;
	flex-wrap: wrap;
	gap: 15rpx;
}

.result {
	padding: 16rpx 24rpx;
	border-radius: 999rpx;
	border: 1rpx solid #e6e6ec;
	background: #fff;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
	color: #2a2a2e;
}

.result.is-on {
	background: #efe8f7;
	border-color: #d2c2e8;
	color: #6e47b0;
}

.result-done {
	padding: 26rpx 30rpx;
}

.result-done__text {
	display: block;
	font-size: 25rpx;
	font-weight: 500;
	color: #6e47b0;
}

.next {
	margin-top: 26rpx;
}

.next__head {
	display: flex;
	align-items: center;
	gap: 14rpx;
	margin-bottom: 16rpx;
}

.next__spark {
	width: 42rpx;
	height: 42rpx;
	border-radius: 50%;
	background: #e8edc8;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.next__text {
	display: block;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.6;
	margin-bottom: 20rpx;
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

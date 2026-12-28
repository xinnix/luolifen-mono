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

			<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
			<template v-if="MOCK && mock">
				<view v-if="demoTask" class="lf-body detail-body">
					<view class="meta">
						<text class="lf-kind" :class="'is-' + toneOf(demoTask.kind)">{{ kindOf(demoTask.kind) }}</text>
						<text class="meta__text">{{ demoTask.due }} · {{ demoTask.sub }}</text>
					</view>

					<view v-if="demoTask._batch" class="lf-card">
						<text class="batch-text">这是小芬刚建的 12 条批量回访，明天上午开始逐条排。到时会把每位顾客的话术先写好。</text>
					</view>

					<template v-else-if="isGoods">
						<view class="lf-card">
							<view class="rows">
								<view v-for="(r, i) in demoTask.rows" :key="i" class="rows__row">
									<text class="rows__k">{{ r[0] }}</text>
									<text class="rows__v">{{ r[1] }}</text>
								</view>
							</view>
							<text v-if="demoTask.tip" class="lf-tip">{{ demoTask.tip }}</text>
						</view>
						<view class="goods-actions">
							<view v-if="demoTask.primary" class="lf-btn is-block" @tap="onPrimary">
								{{ primaryDone && demoTask.primary.draft ? demoTask.primary.draft : demoTask.primary.label }}
							</view>
							<view v-if="demoTask.secondary" class="lf-btn is-ghost is-block" @tap="toast(demoTask.secondary.toast)">
								{{ demoTask.secondary.label }}
							</view>
						</view>
					</template>

					<template v-else>
						<view class="lf-card">
							<text class="card__title">顾客要点</text>
							<view v-if="demoTask.points && demoTask.points.length" class="points">
								<view v-for="(p, i) in demoTask.points" :key="i" class="points__item">
									<view class="points__dot"></view>
									<text>{{ p }}</text>
								</view>
							</view>
							<text v-else class="state-card__text">暂无顾客要点。</text>
							<view v-if="demoTask.customerId" class="view-customer-row" @tap="goCustomer">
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
							<view class="script__box"><text>{{ script }}</text></view>
							<view class="script__actions">
								<view class="lf-btn is-ghost is-sm" @tap="copyScript">复制</view>
								<text class="script__note">去微信粘贴发送，系统不代发</text>
							</view>
						</view>

						<view class="lf-btn is-block call-btn" @tap="call">
							<ui-icon name="phone" :size="30" color="#FFFFFF" />
							<text>拨打</text>
						</view>
						<view
							v-if="demoTask.externalUserId"
							class="lf-btn is-ghost is-block chat-btn"
							@tap="goChat(demoTask.externalUserId)"
						>
							<text>去会话</text>
						</view>

						<view class="lf-sec result-sec"><text class="lf-sec__title result-title">结果登记</text></view>
						<view class="result-row">
							<view
								v-for="r in TASK_RESULTS"
								:key="r"
								class="result"
								:class="{ 'is-on': currentResult === r }"
								@tap="setResult(demoTask.id, r)"
							>
								{{ r }}
							</view>
						</view>

						<view v-if="currentResult === '已联系' && demoTask.next" class="lf-card lf-card--lilac next">
							<view class="next__head">
								<view class="next__spark"><ui-icon name="spark" :size="26" color="#2A2A2E" /></view>
								<text class="next__title">小芬建议</text>
							</view>
							<text class="next__text">{{ demoTask.next }}</text>
							<view class="lf-btn is-sm" @tap="remember">好，帮我记上</view>
						</view>
					</template>
				</view>
			</template>

			<!-- 产线：GET /api/staff/tasks/:id + complete/reschedule/script/urge -->
			<template v-else>
				<view v-if="loading && !task" class="lf-empty">正在加载任务详情…</view>
				<view v-else-if="error" class="lf-body detail-body">
					<view class="lf-card lf-card--flat state-card">
						<text class="state-card__title">任务详情暂不可用</text>
						<text class="state-card__text">{{ error }}</text>
						<view class="lf-btn is-ghost is-sm retry" @tap="loadDetail">重新加载</view>
					</view>
				</view>

				<view v-else-if="task" class="lf-body detail-body">
					<view class="meta">
						<text class="lf-kind" :class="'is-' + toneOf(task.kind)">{{ kindOf(task.kind) }}</text>
						<text class="meta__text">
							{{ task.due || taskStatusLabel(task.status) }}{{ task.sub ? " · " + task.sub : "" }}
						</text>
					</view>

					<template v-if="isGoods">
						<view class="lf-card">
							<view v-if="task.rows.length" class="rows">
								<view v-for="(r, i) in task.rows" :key="i" class="rows__row">
									<text class="rows__k">{{ r[0] }}</text>
									<text class="rows__v">{{ r[1] }}</text>
								</view>
							</view>
							<text v-else class="state-card__text">暂无更多任务明细。</text>
							<text v-if="task.tip" class="lf-tip">{{ task.tip }}</text>
						</view>
						<view v-if="task.actionKey" class="goods-actions">
							<view class="lf-btn is-block" @tap="goAction">去处理</view>
						</view>
					</template>

					<template v-else>
						<view class="lf-card">
							<text class="card__title">顾客要点</text>
							<view v-if="task.points.length" class="points">
								<view v-for="(p, i) in task.points" :key="i" class="points__item">
									<view class="points__dot"></view>
									<text>{{ p }}</text>
								</view>
							</view>
							<text v-else class="state-card__text">暂无顾客要点。</text>
							<!-- 任务挂了顾客标识（copilot_tasks.userId）时给一条到顾客详情的通路 -->
							<view v-if="task.customerId" class="view-customer-row" @tap="goCustomer">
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
							<view class="script__box" :class="{ 'is-empty': !script }">
								<text>{{ script || "暂无话术，点「生成话术」让小芬写一版。" }}</text>
							</view>
							<view class="script__actions">
								<view class="lf-btn is-ghost is-sm" @tap="copyScript">复制</view>
								<view class="lf-btn is-ghost is-sm" @tap="generateScript(false)">生成话术</view>
							</view>
						</view>

						<view v-if="task.phone" class="lf-btn is-block call-btn" @tap="call">
							<ui-icon name="phone" :size="30" color="#FFFFFF" />
							<text>拨打</text>
						</view>
						<view
							v-if="task.externalUserId"
							class="lf-btn is-ghost is-block chat-btn"
							@tap="goChat(task.externalUserId)"
						>
							<text>去会话</text>
						</view>
					</template>

					<view class="lf-sec result-sec"><text class="lf-sec__title result-title">结果登记</text></view>
					<view class="result-row">
						<view
							v-for="r in TASK_RESULTS"
							:key="r"
							class="result"
							:class="{ 'is-on': currentResult === r }"
							@tap="setResult(task.id, r)"
						>
							{{ r }}
						</view>
					</view>

					<view v-if="task.next" class="lf-card lf-card--lilac next">
						<view class="next__head">
							<view class="next__spark"><ui-icon name="spark" :size="26" color="#2A2A2E" /></view>
							<text class="next__title">小芬建议</text>
						</view>
						<text class="next__text">{{ task.next }}</text>
					</view>

					<view class="detail-actions">
						<view class="lf-btn is-ghost is-sm" @tap="reschedule">改期</view>
						<view class="lf-btn is-ghost is-sm" @tap="generateScript(false)">生成话术</view>
						<view class="lf-btn is-ghost is-sm" @tap="urge">催办</view>
					</view>
				</view>
			</template>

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
import { kindOf, outcomeLabel, outcomeToEnum, taskStatusLabel, TASK_RESULTS, toneOf } from "/@/utils/staff-view";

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
const loading = ref(false);
const error = ref("");
const busy = ref(false);
const resultValue = ref("");
const scriptText = ref("");
const altText = ref("");
const useAlt = ref(false);
let requestSeq = 0;

const demoTask = computed<any>(() => {
	if (!MOCK || !mock.value) return null;
	return mock.value.findTask(taskId.value) || mock.value.roleData().tasks[0] || null;
});
const currentResult = computed(() =>
	MOCK && mock.value ? mock.value.demo.result[taskId.value] || "" : resultValue.value
);
const isGoods = computed(() => {
	if (MOCK && mock.value) return !!demoTask.value && !demoTask.value.script && !demoTask.value._batch;
	if (!task.value) return false;
	// M3-C 真链路回访任务详情接口不回 points/script（话术由前端现场生成），
	// 按「两者皆空即货物任务」的启发式会误判——挂了顾客标识或回访族任务一律走顾客要点分支
	if (task.value.customerId) return false;
	const followKinds = ["follow", "repurchase", "after", "birthday", "store_visit"];
	if (followKinds.includes(task.value.kind)) return false;
	return (
		task.value.rows.length > 0 ||
		!!task.value.actionKey ||
		(!task.value.script && !task.value.points.length)
	);
});
const navTitle = computed(() => {
	if (MOCK && mock.value) {
		const t = demoTask.value;
		if (!t) return "任务详情";
		return t.script ? "回访" + t.title : t.title;
	}
	return task.value?.title || "任务详情";
});
const script = computed(() => {
	if (MOCK && mock.value) {
		const t = demoTask.value;
		if (!t) return "";
		return mock.value.demo.scriptAlt[t.id] ? t.alt || "" : t.script || "";
	}
	if (!task.value) return "";
	return useAlt.value ? altText.value || scriptText.value : scriptText.value || task.value.script;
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
		// 后端 outcome 是枚举（CONTACTED），结果行选项是中文标签，展示前转换
		resultValue.value = outcomeLabel(detail.outcome);
		scriptText.value = detail.script;
		altText.value = detail.alt;
		useAlt.value = false;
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
	if (MOCK) void ensureMock();
	else void loadDetail();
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
	if (altText.value && scriptText.value) {
		useAlt.value = !useAlt.value;
		return;
	}
	void generateScript(true);
}

async function generateScript(preferAlt: boolean) {
	if (MOCK || !task.value || busy.value) return;
	busy.value = true;
	try {
		const res = await mallStaffTaskScript(task.value.id);
		if (res.script) {
			if (preferAlt && res.alt) {
				altText.value = res.alt;
				useAlt.value = true;
			} else {
				scriptText.value = res.script;
				useAlt.value = false;
				if (res.alt) altText.value = res.alt;
			}
			toast(preferAlt && res.alt ? "已换一版" : "话术已更新");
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
	copyText(script.value, "已复制，去微信粘贴发送");
}

async function setResult(id: string, result: string) {
	if (MOCK && mock.value) {
		mock.value.setResult(id, result);
		toast("已记下：" + result);
		return;
	}
	if (busy.value) return;
	busy.value = true;
	try {
		// 契约：outcome 必须传后端枚举（CONTACTED），中文标签只用于展示
		await mallStaffTaskComplete(id, outcomeToEnum(result));
		resultValue.value = result;
		if (task.value) {
			task.value = { ...task.value, status: "DONE", outcome: outcomeToEnum(result) };
		}
		writeToast("已登记：" + result);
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
	if (!task.value || busy.value) return;
	uni.showActionSheet({
		itemList: ["明天 10:00", "后天 10:00", "下周一 10:00"],
		success: async (res) => {
			const days = [1, 2, 7][res.tapIndex] || 1;
			const due = new Date();
			due.setDate(due.getDate() + days);
			due.setHours(10, 0, 0, 0);
			busy.value = true;
			try {
				await mallStaffTaskReschedule(task.value!.id, due.toISOString());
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
	if (!task.value || busy.value) return;
	busy.value = true;
	try {
		await mallStaffTaskUrge(task.value.id);
		writeToast("已催办");
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		busy.value = false;
	}
}

const ACTION_ROUTES: Record<string, string> = {
	RECEIVE: "/pages/transfer/inBoundList",
	TRANSFER: "/pages/transfer/outBoundList",
	EXCEPTION: "/pages/transfer/returnList",
	STOCK: "/pages/datapanel/index",
	STORE_VISIT: "/pages/tools/store-visit",
	// M4-C：业绩登记到期任务「去处理」跳业绩登记页
	GO_PERFORMANCE: "/pages/performance/register",
};

function goAction() {
	const t = task.value;
	if (!t) return;
	const key = (t.actionKey || "").toUpperCase();
	// 业绩登记到期任务：带码跳业绩登记页（新任务 actionKey=go_performance；
	// 存量任务 actionKey 仍是 go_customer，按 taskType 兜底，码缺失也能到页）
	if (key === "GO_PERFORMANCE" || t.taskType === "PERFORMANCE_DEADLINE") {
		const url = t.codeValue
			? `/pages/performance/register?code=${encodeURIComponent(t.codeValue)}`
			: "/pages/performance/register";
		uni.navigateTo({ url });
		return;
	}
	const path = key ? ACTION_ROUTES[key] : "";
	if (path) uni.navigateTo({ url: path });
	else toast("请从工具页处理");
}

function call() {
	if (MOCK) {
		toast("演示：这里会调起拨号");
		return;
	}
	if (isExperienceActive()) {
		expCallToast();
		return;
	}
	if (!task.value?.phone) {
		toast("暂无可拨号码");
		return;
	}
	uni.makePhoneCall({ phoneNumber: task.value.phone });
}

/** 任务带顾客标识时跳顾客详情（M3-F） */
function goCustomer() {
	const id = task.value?.customerId || demoTask.value?.customerId || "";
	if (!id) return;
	uni.navigateTo({ url: "/pages/customer/detail?id=" + encodeURIComponent(id) });
}

/** 去会话：在企微客户端内直接打开与该顾客的企微单聊（体验/非企微等分支由 util 处理） */
function goChat(externalUserId: string) {
	if (!externalUserId) return;
	void openCustomerChat(externalUserId);
}

function remember() {
	toast(demoTask.value?.okToast || "已记下");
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
}

.call-btn {
	display: flex;
	margin-top: 28rpx;
	gap: 14rpx;
}

.chat-btn {
	margin-top: 18rpx;
}

.result-sec {
	margin: 38rpx 0 16rpx;
}

.result-title {
	font-size: 30rpx;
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

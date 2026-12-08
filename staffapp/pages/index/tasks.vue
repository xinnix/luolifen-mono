<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-page-head">
				<view class="lf-page-head__row">
					<view>
						<text class="lf-h1">任务</text>
						<text class="lf-page-head__desc">
							{{ todoTasks.length }} 条待办{{ todayDue ? " · " + todayDue + " 条今天到期" : "" }}
						</text>
					</view>
				</view>
			</view>

			<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
			<template v-if="MOCK && mock">
				<view class="lf-body tasks-body">
					<view v-if="summary.type === 'self'" class="summary">
						<view class="summary__title">
							<text>{{ summary.title }}</text>
							<text class="summary__num">{{ summary.done }} / {{ summary.total }}</text>
						</view>
						<view class="summary__bar">
							<view class="summary__bar-in" :style="{ width: selfPct + '%' }"></view>
						</view>
						<view class="summary__foot">
							<text>完成率 <text class="summary__pct">{{ selfPct }}%</text></text>
							<text>{{ summary.foot }}</text>
						</view>
					</view>

					<view v-else class="summary">
						<view class="summary__title"><text>{{ summary.title }}</text></view>
						<view class="people">
							<view v-for="(row, i) in summary.rows" :key="i" class="people__row">
								<view class="people__who">
									<text class="people__name">{{ row.name }}</text>
									<text class="people__sub">{{ row.sub }}</text>
								</view>
								<view class="people__right">
									<text class="people__pct">{{ row.pct }}%</text>
									<text class="people__meta">待办 {{ row.todo }}{{ row.od ? " · 逾期 " + row.od : "" }}</text>
								</view>
							</view>
						</view>
					</view>

					<view class="lf-seg tasks-seg">
						<view class="lf-seg__item" :class="{ 'is-on': tab === 'todo' }" @tap="tab = 'todo'">
							待办<text class="lf-seg__n">{{ todoTasks.length }}</text>
						</view>
						<view class="lf-seg__item" :class="{ 'is-on': tab === 'done' }" @tap="tab = 'done'">
							已完成<text class="lf-seg__n">{{ doneRows.length }}</text>
						</view>
					</view>

					<template v-if="tab === 'todo'">
						<view v-for="t in todoTasks" :key="t.id" class="lf-task" @tap="openTask(t.id)">
							<view class="lf-task__check" @tap.stop="complete(t.id)"></view>
							<view class="lf-task__main">
								<view class="lf-task__top">
									<text class="lf-kind" :class="'is-' + toneOf(t.kind)">{{ kindOf(t.kind) }}</text>
									<text
										class="lf-task__due"
										:class="{ 'is-warn': t.dueKind === 'warn', 'is-overdue': t.dueKind === 'overdue' }"
									>
										{{ t.due }}
									</text>
								</view>
								<text class="lf-task__title">{{ t.title }}</text>
								<text class="lf-task__sub">{{ t.sub }}</text>
							</view>
							<ui-icon name="chev" :size="28" color="#C4C4CC" />
						</view>
						<view v-if="!todoTasks.length" class="lf-empty">没有待办，今天的事都做完了</view>
					</template>
					<template v-else>
						<view v-for="(d, i) in doneRows" :key="i" class="done">
							<view class="done__ic"><ui-icon name="check" :size="26" color="#2A2A2E" /></view>
							<view class="done__main">
								<text class="done__title">{{ d[1] }}</text>
								<view class="done__line">
									<text class="lf-kind" :class="'is-' + toneOf(d[0])">{{ kindOf(d[0]) }}</text>
									<text class="done__result">{{ d[2] }}</text>
								</view>
							</view>
							<text class="done__time">{{ d[3] }}</text>
						</view>
					</template>
				</view>
			</template>

			<!-- 产线：GET /api/staff/tasks?status=；接口未上线时不显示演示数据 -->
			<template v-else>
				<view class="lf-body tasks-body">
					<view v-if="loading && !pending.length && !done.length" class="lf-empty">正在加载任务…</view>
					<view v-else-if="error" class="lf-card lf-card--flat state-card">
						<text class="state-card__title">任务列表暂不可用</text>
						<text class="state-card__text">{{ error }}</text>
						<view class="lf-btn is-ghost is-sm retry" @tap="loadTasks">重新加载</view>
					</view>
					<template v-else>
						<view v-if="!summaryIsPeople && (summary.total ?? 0) > 0" class="summary">
							<view class="summary__title">
								<text>{{ summary.title }}</text>
								<text class="summary__num">{{ summary.done ?? 0 }} / {{ summary.total ?? 0 }}</text>
							</view>
							<view class="summary__bar">
								<view class="summary__bar-in" :style="{ width: selfPct + '%' }"></view>
							</view>
							<view class="summary__foot">
								<text>完成率 <text class="summary__pct">{{ selfPct }}%</text></text>
								<text v-if="summary.foot">{{ summary.foot }}</text>
							</view>
						</view>

						<view v-else-if="summaryIsPeople && summaryRows.length" class="summary">
							<view class="summary__title"><text>{{ summary.title }}</text></view>
							<view class="people">
								<view v-for="(row, i) in summaryRows" :key="i" class="people__row">
									<view class="people__who">
										<text class="people__name">{{ row.name }}</text>
										<text class="people__sub">{{ row.sub }}</text>
									</view>
									<view class="people__right">
										<text class="people__pct">{{ rowPct(row) }}%</text>
										<text class="people__meta">{{ rowMeta(row) }}</text>
									</view>
								</view>
							</view>
						</view>

						<view class="lf-seg tasks-seg">
							<view class="lf-seg__item" :class="{ 'is-on': tab === 'todo' }" @tap="tab = 'todo'">
								待办<text class="lf-seg__n">{{ pending.length }}</text>
							</view>
							<view class="lf-seg__item" :class="{ 'is-on': tab === 'done' }" @tap="tab = 'done'">
								已完成<text class="lf-seg__n">{{ done.length }}</text>
							</view>
						</view>

						<template v-if="tab === 'todo'">
							<view v-for="t in pending" :key="t.id" class="lf-task" @tap="openTask(t.id)">
								<view class="lf-task__check" @tap.stop="complete(t.id)"></view>
								<view class="lf-task__main">
									<view class="lf-task__top">
										<text class="lf-kind" :class="'is-' + toneOf(t.kind)">{{ kindOf(t.kind) }}</text>
										<text
											class="lf-task__due"
											:class="{ 'is-warn': t.dueKind === 'warn', 'is-overdue': t.dueKind === 'overdue' }"
										>
											{{ t.due || taskStatusLabel(t.status) }}
										</text>
									</view>
									<text class="lf-task__title">{{ t.title }}</text>
									<text v-if="t.sub" class="lf-task__sub">{{ t.sub }}</text>
								</view>
								<ui-icon name="chev" :size="28" color="#C4C4CC" />
							</view>
							<view v-if="!pending.length" class="lf-empty">没有待办，今天的事都做完了</view>
							<view v-else-if="loadingMore && tab === 'todo'" class="load-more">加载中…</view>
							<view v-else-if="tab === 'todo' && !pendingMore" class="load-more is-end">— 到底了 —</view>
						</template>
						<template v-else>
							<view v-for="(d, i) in doneRows" :key="i" class="done">
								<view class="done__ic"><ui-icon name="check" :size="26" color="#2A2A2E" /></view>
								<view class="done__main">
									<text class="done__title">{{ d[1] }}</text>
									<view class="done__line">
										<text class="lf-kind" :class="'is-' + toneOf(d[0])">{{ kindOf(d[0]) }}</text>
										<text class="done__result">{{ d[2] }}</text>
									</view>
								</view>
								<text class="done__time">{{ d[3] }}</text>
							</view>
							<view v-if="!doneRows.length" class="lf-empty">还没有已完成的任务</view>
							<view v-else-if="loadingMore && tab === 'done'" class="load-more">加载中…</view>
							<view v-else-if="tab === 'done' && !doneMore" class="load-more is-end">— 到底了 —</view>
						</template>
					</template>
				</view>
			</template>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="tasks" />
			<ai-sheet v-model="sheetVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref, shallowRef } from "vue";
import { onReachBottom } from "@dcloudio/uni-app";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import {
	mallStaffStats,
	mallStaffTaskComplete,
	mallStaffTasksPage,
	type MallStaffStatsRow,
	type MallStaffStatsSummary,
	type MallStaffTask,
} from "/@/cool/service/mall";
import { refreshStaffBadge, setStaffBadge } from "/@/state/staff-badge";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { toast } from "/@/utils/feedback";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { kindOf, taskStatusLabel, toneOf } from "/@/utils/staff-view";

type DoneRow = [string, string, string, string];

const PAGE_SIZE = 20;

const tab = ref<"todo" | "done">("todo");
const sheetVisible = ref(false);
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
if (MOCK) void ensureMock();

const pending = ref<MallStaffTask[]>([]);
const done = ref<MallStaffTask[]>([]);
const pendingTotal = ref(0);
const doneTotal = ref(0);
const pendingPage = ref(1);
const donePage = ref(1);
const pendingLast = ref(0);
const doneLast = ref(0);
const pendingMore = ref(false);
const doneMore = ref(false);
const loading = ref(false);
const loadingMore = ref(false);
const error = ref("");
const statsSummary = ref<MallStaffStatsSummary | null>(null);
let requestSeq = 0;

const todoTasks = computed<any[]>(() =>
	MOCK && mock.value ? mock.value.todoList() : pending.value
);
const doneRows = computed<DoneRow[]>(() => {
	if (MOCK && mock.value) return mock.value.doneRows();
	return done.value.map(
		(t) =>
			[
				t.kind,
				t.title,
				t.outcome || taskStatusLabel(t.status),
				t.due || "",
			] as DoneRow
	);
});
const summary = computed<any>(() => {
	if (MOCK && mock.value) return mock.value.summaryData();
	// 接口汇总优先；失败退回本地计数（原兜底形态）
	if (statsSummary.value) return statsSummary.value;
	const total = pending.value.length + done.value.length;
	return {
		type: "self",
		title: "我的任务",
		done: done.value.length,
		total,
		foot: "来自任务接口",
	};
});
const summaryIsPeople = computed(() => summary.value?.type === "people");
const summaryRows = computed<MallStaffStatsRow[]>(() =>
	(summaryIsPeople.value ? summary.value?.rows || [] : []) as MallStaffStatsRow[]
);
const todayDue = computed(() => todoTasks.value.filter((t) => String(t.due || "").startsWith("今天")).length);
const selfPct = computed(() => {
	const s = summary.value;
	if (summaryIsPeople.value || !s.total) return 0;
	const doneNum = Number(s.done ?? 0);
	return Number(((doneNum / s.total) * 100).toFixed(1));
});
const dockPlaceholder = computed(() =>
	MOCK && mock.value ? mock.value.DOCK[mock.value.demo.role].tasks : "问小芬：这周我完成了多少？"
);

/** people 行完成率：优先服务端 pct，缺失按 done/(todo+done) 推导。 */
function rowPct(row: MallStaffStatsRow): string {
	if (row.pct !== null && row.pct !== undefined) return String(row.pct);
	const denom = row.todo + (row.done ?? 0);
	if (!denom) return "0";
	return (((row.done ?? 0) / denom) * 100).toFixed(1);
}

/** people 行右侧说明：有逾期显示逾期数，否则显示已完成数。 */
function rowMeta(row: MallStaffStatsRow): string {
	if (row.od) return `待办 ${row.todo} · 逾期 ${row.od}`;
	if (row.done !== null && row.done !== undefined) return `待办 ${row.todo} · 已完成 ${row.done}`;
	return `待办 ${row.todo}`;
}

function applyPage(
	status: "PENDING" | "DONE",
	res: { items: MallStaffTask[]; total: number },
	append: boolean
) {
	const isPending = status === "PENDING";
	const target = isPending ? pending : done;
	const pageRef = isPending ? pendingPage : donePage;
	const totalRef = isPending ? pendingTotal : doneTotal;
	const lastRef = isPending ? pendingLast : doneLast;
	const moreRef = isPending ? pendingMore : doneMore;
	const known = new Set(target.value.map((t) => t.id));
	const fresh = append ? res.items.filter((t) => !known.has(t.id)) : res.items;
	// 追加去重后一无所获：后端不识别分页，锁住加载更多
	if (append && res.items.length && !fresh.length) {
		moreRef.value = false;
		return;
	}
	target.value = append ? [...target.value, ...fresh] : res.items;
	totalRef.value = res.total || totalRef.value;
	lastRef.value = res.items.length;
	pageRef.value = append ? pageRef.value + 1 : 1;
	moreRef.value = target.value.length < totalRef.value || lastRef.value >= PAGE_SIZE;
}

async function loadTasks() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	try {
		if (MOCK) {
			await ensureMock();
			return;
		}
		const [p, d] = await Promise.all([
			mallStaffTasksPage("PENDING", 1, PAGE_SIZE),
			mallStaffTasksPage("DONE", 1, PAGE_SIZE),
		]);
		if (seq !== requestSeq) return;
		applyPage("PENDING", p, false);
		applyPage("DONE", d, false);
		setStaffBadge(p.total);
	} catch (err: any) {
		if (seq === requestSeq) {
			error.value = staffServiceErrorMessage(err);
			pending.value = [];
			done.value = [];
			pendingTotal.value = 0;
			doneTotal.value = 0;
			pendingMore.value = false;
			doneMore.value = false;
			setStaffBadge(0);
		}
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

/** 汇总卡：self=本人计数，people=店长/经销商视角 rows 表；失败保留本地兜底。 */
async function loadStats() {
	if (MOCK) return;
	try {
		const stats = await mallStaffStats();
		statsSummary.value = stats.summary;
	} catch (err) {
		// 汇总失败不弹错，保留本地计数兜底
		console.log("任务汇总接口不可用:", err);
	}
}

async function loadMore() {
	if (MOCK) return;
	if (loadingMore.value || loading.value || error.value) return;
	const tabAtStart = tab.value;
	const more = tabAtStart === "todo" ? pendingMore : doneMore;
	if (!more.value) return;
	loadingMore.value = true;
	try {
		const status: "PENDING" | "DONE" = tabAtStart === "todo" ? "PENDING" : "DONE";
		const nextPage = (tabAtStart === "todo" ? pendingPage : donePage).value + 1;
		const res = await mallStaffTasksPage(status, nextPage, PAGE_SIZE);
		if (tab.value !== tabAtStart) return;
		applyPage(status, res, true);
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		loadingMore.value = false;
	}
}

onReachBottom(() => {
	void loadMore();
});

async function refreshPage() {
	await Promise.all([loadTasks(), loadStats()]);
}

useStaffBadgeRefresh(refreshPage);

async function complete(id: string) {
	if (MOCK && mock.value) {
		const title = mock.value.todoList().find((t: any) => t.id === id)?.title || "任务";
		mock.value.markDone(id, "已联系");
		toast("已完成：" + title);
		void refreshStaffBadge();
		return;
	}
	try {
		await mallStaffTaskComplete(id, "已联系");
		toast("已登记完成");
		await Promise.all([loadTasks(), loadStats(), refreshStaffBadge()]);
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	}
}

function openTask(id: string) {
	if (MOCK && id === "xf1") {
		toast("这是小芬刚建的 12 条汇总，明天开始逐条跟进");
		return;
	}
	if (!id) return;
	uni.navigateTo({ url: "/pages/task/detail?id=" + encodeURIComponent(id) });
}
</script>

<style lang="scss" scoped>
.tasks-body {
	padding-top: 10rpx;
}

.summary {
	background: #fff;
	border-radius: 40rpx;
	padding: 32rpx;
	border: 1rpx solid #e6e6ec;
	margin-bottom: 24rpx;
}

.summary__title {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	font-size: 26rpx;
	color: #5c5c64;
}

.summary__num {
	font-size: 40rpx;
	font-weight: 500;
	color: #2a2a2e;
}

.summary__bar {
	height: 16rpx;
	border-radius: 8rpx;
	background: #f0f0f4;
	overflow: hidden;
	margin: 22rpx 0 16rpx;
}

.summary__bar-in {
	height: 100%;
	background: #b7c85a;
	border-radius: 8rpx;
	transition: width 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.summary__foot {
	display: flex;
	justify-content: space-between;
	font-size: 22rpx;
	color: #8a8a92;
}

.summary__pct {
	color: #2a2a2e;
	font-weight: 500;
}

.people {
	display: flex;
	flex-direction: column;
	margin-top: 12rpx;
}

.people__row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
	padding: 18rpx 0;
	border-bottom: 1rpx solid #e6e6ec;
}

.people__row:last-child {
	border-bottom: 0;
	padding-bottom: 0;
}

.people__who {
	display: flex;
	align-items: baseline;
	gap: 10rpx;
	min-width: 0;
}

.people__name {
	font-size: 25rpx;
	font-weight: 500;
}

.people__sub {
	font-size: 22rpx;
	color: #8a8a92;
}

.people__right {
	text-align: right;
	flex: none;
}

.people__pct {
	display: block;
	font-size: 27rpx;
	font-weight: 500;
	color: #6e47b0;
}

.people__meta {
	display: block;
	font-size: 20rpx;
	color: #8a8a92;
}

.tasks-seg {
	margin: 24rpx 0;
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

.load-more {
	text-align: center;
	padding: 16rpx 0 8rpx;
	font-size: 22rpx;
	color: #a8a8b0;
}

.load-more.is-end {
	color: #c4c4cc;
}

.done {
	display: flex;
	align-items: flex-start;
	gap: 18rpx;
	padding: 24rpx 0;
	border-bottom: 1rpx solid #e6e6ec;
}

.done__ic {
	width: 42rpx;
	height: 42rpx;
	border-radius: 50%;
	background: #e8edc8;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.done__main {
	flex: 1;
	min-width: 0;
}

.done__title {
	display: block;
	font-size: 27rpx;
	font-weight: 500;
	line-height: 1.4;
}

.done__line {
	display: flex;
	align-items: center;
	gap: 10rpx;
	margin-top: 7rpx;
}

.done__result {
	font-size: 22rpx;
	color: #8a8a92;
}

.done__time {
	font-size: 21rpx;
	color: #8a8a92;
	white-space: nowrap;
	flex: none;
}
</style>

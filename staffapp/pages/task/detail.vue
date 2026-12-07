<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ navTitle }}</text>
				</view>
			</view>

			<view v-if="task" class="lf-body detail-body">
				<view class="meta">
					<text class="lf-kind" :class="'is-' + toneOf(task.kind)">{{ kindOf(task.kind) }}</text>
					<text class="meta__text">{{ task.due }} · {{ task.sub }}</text>
				</view>

				<!-- 小芬批量建的任务 -->
				<view v-if="task._batch" class="lf-card">
					<text class="batch-text">
						这是小芬刚建的 12 条批量回访，明天上午开始逐条排。到时会把每位顾客的话术先写好。
					</text>
				</view>

				<!-- 货类任务 -->
				<template v-else-if="isGoods">
					<view class="lf-card">
						<view class="rows">
							<view v-for="(r, i) in task.rows" :key="i" class="rows__row">
								<text class="rows__k">{{ r[0] }}</text>
								<text class="rows__v">{{ r[1] }}</text>
							</view>
						</view>
						<text v-if="task.tip" class="lf-tip">{{ task.tip }}</text>
					</view>
					<view class="goods-actions">
						<view v-if="task.primary" class="lf-btn is-block" @tap="onPrimary">
							{{ primaryDone && task.primary.draft ? task.primary.draft : task.primary.label }}
						</view>
						<view
							v-if="task.secondary"
							class="lf-btn is-ghost is-block"
							@tap="toast(task.secondary.toast)"
						>
							{{ task.secondary.label }}
						</view>
					</view>
				</template>

				<!-- 顾客回访任务 -->
				<template v-else>
					<view class="lf-card">
						<text class="card__title">顾客要点</text>
						<view class="points">
							<view v-for="(p, i) in task.points" :key="i" class="points__item">
								<view class="points__dot"></view>
								<text>{{ p }}</text>
							</view>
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
						<view class="script__box">
							<text>{{ script }}</text>
						</view>
						<view class="script__actions">
							<view class="lf-btn is-ghost is-sm" @tap="copyScript">复制</view>
							<text class="script__note">去微信粘贴发送，系统不代发</text>
						</view>
					</view>

					<view class="lf-btn is-block call-btn" @tap="call">
						<ui-icon name="phone" :size="30" color="#FFFFFF" />
						<text>拨打</text>
					</view>

					<view class="lf-sec result-sec">
						<text class="lf-sec__title result-title">结果登记</text>
					</view>
					<view class="result-row">
						<view
							v-for="r in RESULTS"
							:key="r"
							class="result"
							:class="{ 'is-on': currentResult === r }"
							@tap="setResult(task.id, r)"
						>
							{{ r }}
						</view>
					</view>

					<!-- 登记「已联系」后的小芬建议 -->
					<view v-if="currentResult === '已联系' && task.next" class="lf-card lf-card--lilac next">
						<view class="next__head">
							<view class="next__spark">
								<ui-icon name="spark" :size="26" color="#2A2A2E" />
							</view>
							<text class="next__title">小芬建议</text>
						</view>
						<text class="next__text">{{ task.next }}</text>
						<view class="lf-btn is-sm" @tap="remember">好，帮我记上</view>
					</view>
				</template>
			</view>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="tasks" />
			<ai-sheet v-model="sheetVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";
import { DOCK, KIND, KIND_TONE, RESULTS } from "/@/mock/staff";
import {
	copyText,
	demo,
	findTask,
	roleData,
	setResult,
	toast,
} from "/@/mock/store";

const taskId = ref("g1");
const sheetVisible = ref(false);
const primaryDone = ref(false);

const task = computed(() => findTask(taskId.value) || roleData().tasks[0] || null);
const isGoods = computed(() => !task.value?.script);
const navTitle = computed(() => {
	if (!task.value) return "任务详情";
	return task.value.script ? "回访" + task.value.title : task.value.title;
});
const script = computed(() => {
	if (!task.value) return "";
	return demo.scriptAlt[task.value.id] ? task.value.alt || "" : task.value.script || "";
});
const currentResult = computed(() => demo.result[taskId.value] || "");
const dockPlaceholder = computed(() =>
	demo.role === "guide" ? "问小芬：这周我完成了多少？" : DOCK[demo.role].tasks,
);

function kindOf(kind: string) {
	return (KIND[kind] || [kind])[0];
}

function toneOf(kind: string) {
	return KIND_TONE[kind] || "lilac";
}

function onLoad(options: any) {
	if (options?.id) {
		taskId.value = options.id;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => {
			uni.reLaunch({ url: "/pages/index/tasks" });
		},
	});
}

function toggleAlt() {
	if (!task.value) return;
	demo.scriptAlt[task.value.id] = !demo.scriptAlt[task.value.id];
}

function copyScript() {
	copyText(script.value, "已复制，去微信粘贴发送");
}

function call() {
	toast("演示：这里会调起拨号");
}

function remember() {
	toast(task.value?.okToast || "已记下");
}

function onPrimary() {
	if (!task.value?.primary) return;
	if (task.value.primary.draft) {
		primaryDone.value = true;
		toast(task.value.primary.draftToast || "草稿已生成");
		return;
	}
	toast(task.value.primary.toast || task.value.primary.label);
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

.goods-actions {
	display: flex;
	flex-direction: column;
	gap: 18rpx;
	margin-top: 28rpx;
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

.script__actions {
	display: flex;
	align-items: center;
	gap: 18rpx;
	margin-top: 20rpx;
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

.next__title {
	font-size: 26rpx;
	font-weight: 500;
}

.next__text {
	display: block;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.6;
	margin-bottom: 20rpx;
}
</style>

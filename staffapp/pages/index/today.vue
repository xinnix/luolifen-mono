<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-body">
				<view class="top">
					<text class="lf-wordmark">LUOLIH-FEN</text>
					<text class="lf-submark">罗丽芬经销商助手</text>
				</view>

				<view class="lf-greet">{{ hello }}，{{ role.name }}</view>

				<!-- 身份条：点开切换账号 -->
				<view class="identity" @tap="switcherVisible = true">
					<view class="lf-ava identity__ava" :style="{ background: role.bg, color: role.fg }">
						{{ role.short }}
					</view>
					<view class="identity__meta">
						<text class="identity__role">{{ role.role }}</text>
						<text class="identity__store">{{ role.store }}</text>
					</view>
					<ui-icon name="down" :size="24" color="#8A8A92" />
				</view>

				<!-- 角色切换（演示三种身份视角） -->
				<view class="role-switch">
					<view
						v-for="k in roleOrder"
						:key="k"
						class="role-switch__item"
						:class="{ 'is-on': demo.role === k }"
						@tap="onSwitchRole(k)"
					>
						{{ roleLabel[k] }}
					</view>
				</view>

				<!-- 小芬早报 -->
				<view class="lf-card lf-card--lilac brief">
					<view class="brief__head">
						<view class="brief__spark">
							<ui-icon name="spark" :size="28" color="#2A2A2E" />
						</view>
						<text class="brief__title">小芬 · 今天 08:00 已排好</text>
						<text class="brief__ai">AI 生成</text>
					</view>
					<text class="brief__text">{{ role.brief.headline }}</text>
					<view class="brief__list">
						<view v-for="(it, i) in role.brief.items" :key="i" class="brief__item">
							<view class="brief__n">{{ i + 1 }}</view>
							<view class="brief__main">
								<view class="brief__line">
									<text class="brief__it">{{ it.title }}</text>
									<text class="brief__kind">{{ it.kind }}</text>
								</view>
								<text class="brief__note">{{ it.note }}</text>
							</view>
						</view>
					</view>
					<view class="brief__actions">
						<view
							v-for="a in role.brief.actions"
							:key="a.key"
							class="lf-btn is-sm"
							:class="{ 'is-ghost': a.key !== 'start' }"
							@tap="onBriefAction(a)"
						>
							{{ a.label }}
						</view>
					</view>
				</view>

				<!-- 本月数据 -->
				<view class="lf-sec">
					<text class="lf-sec__title">{{ role.mtitle }}</text>
				</view>
				<view class="lf-metrics">
					<view v-for="(m, i) in role.metrics" :key="i" class="lf-metric">
						<text class="lf-metric__v">{{ m.v }}</text>
						<text class="lf-metric__l">{{ m.l }}</text>
						<text v-if="m.d" class="lf-metric__d">{{ m.d }}</text>
					</view>
				</view>

				<!-- 今天的待办 -->
				<view class="lf-sec">
					<text class="lf-sec__title">今天的待办</text>
					<text class="lf-sec__link" @tap="toTasks">全部</text>
				</view>
				<view
					v-for="t in todayTasks"
					:key="t.id"
					class="lf-task"
					@tap="openTask(t.id)"
				>
					<view class="lf-task__check"></view>
					<view class="lf-task__main">
						<view class="lf-task__top">
							<text class="lf-kind" :class="'is-' + toneOf(t.kind)">{{ kindOf(t.kind) }}</text>
							<text
								class="lf-task__due"
								:class="{
									'is-warn': t.dueKind === 'warn',
									'is-overdue': t.dueKind === 'overdue',
								}"
							>
								{{ t.due }}
							</text>
						</view>
						<text class="lf-task__title">{{ t.title }}</text>
						<text class="lf-task__sub">{{ t.sub }}</text>
					</view>
					<ui-icon name="chev" :size="28" color="#C4C4CC" />
				</view>

				<!-- 营销与资讯 -->
				<view class="lf-sec">
					<text class="lf-sec__title">营销与资讯</text>
				</view>
				<view class="lf-teaser" @tap="toMarketing">
					<view class="lf-teaser__thumb">
						<ui-icon name="image" :size="56" color="#6E47B0" />
					</view>
					<view class="lf-teaser__main">
						<text class="lf-teaser__badge">总部派发</text>
						<text class="lf-teaser__title">{{ mktTitle }}</text>
						<text class="lf-teaser__sub">可发朋友圈 / 小红书 / 抖音</text>
					</view>
					<ui-icon name="chev" :size="28" color="#C4C4CC" />
				</view>
				<view class="lf-teaser" @tap="openNews(newsId)">
					<view class="lf-teaser__thumb">
						<ui-icon name="news" :size="56" color="#6E47B0" />
					</view>
					<view class="lf-teaser__main">
						<text class="lf-teaser__badge">资讯</text>
						<text class="lf-teaser__title">{{ newsTitle }}</text>
						<text class="lf-teaser__sub">{{ newsAi }}</text>
					</view>
					<ui-icon name="chev" :size="28" color="#C4C4CC" />
				</view>
			</view>

			<ai-dock :placeholder="role.placeholder" @open="sheetVisible = true" />
			<tabbar current="today" />
			<ai-sheet v-model="sheetVisible" />
			<account-switch v-model="switcherVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import AccountSwitch from "/@/components/account-switch.vue";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { useUserStore } from "/@/cool/store/user";
import { KIND, KIND_TONE, MKT, NEWS, ROLES, type RoleKey } from "/@/mock/staff";
import { demo, initRole, roleData, switchRole, toast, todoList } from "/@/mock/store";

const user = useUserStore();

const roleOrder: RoleKey[] = ["guide", "manager", "dealer"];
const roleLabel: Record<RoleKey, string> = {
	guide: "美导",
	manager: "店长",
	dealer: "经销商",
};

const sheetVisible = ref(false);
const switcherVisible = ref(false);

const role = computed(() => roleData());
const todayTasks = computed(() => todoList().slice(0, 5));

const mktTitle = computed(() => MKT[0].title);
const newsTitle = computed(() => NEWS[0].title);
const newsAi = computed(() => NEWS[0].ai);
const newsId = computed(() => NEWS[0].id);

const hello = computed(() => {
	const h = new Date().getHours();
	if (h < 11) return "早上好";
	if (h < 18) return "下午好";
	return "晚上好";
});

function kindOf(kind: string) {
	return (KIND[kind] || [kind])[0];
}

function toneOf(kind: string) {
	return KIND_TONE[kind] || "lilac";
}

function onSwitchRole(k: RoleKey) {
	if (demo.role === k) return;
	switchRole(k);
	toast("已切换到「" + roleLabel[k] + "」视角");
}

function onBriefAction(a: { key: string; label: string; toast?: string }) {
	if (a.key === "start") {
		const first = role.value.tasks[0];
		if (first) {
			openTask(first.id);
		}
		return;
	}
	if (a.key === "all") {
		toTasks();
		return;
	}
	toast(a.toast || a.label);
}

function openTask(id: string) {
	if (id === "xf1") {
		toast("这是小芬刚建的 12 条汇总，明天开始逐条跟进");
		return;
	}
	uni.navigateTo({ url: "/pages/task/detail?id=" + id });
}

function toTasks() {
	uni.reLaunch({ url: "/pages/index/tasks" });
}

function toMarketing() {
	uni.reLaunch({ url: "/pages/index/marketing" });
}

function openNews(id: string) {
	uni.navigateTo({ url: "/pages/news/detail?id=" + id });
}

onShow(async () => {
	await user.get().catch(() => {});
	initRole(user.info);
	if (!user.info?.admin) {
		uni.navigateTo({ url: "/pages/user/noPerm" });
	}
});
</script>

<style lang="scss" scoped>
.top {
	padding-top: 10rpx;
}

.lf-wordmark,
.lf-submark {
	display: block;
}

/* 身份条 */
.identity {
	display: inline-flex;
	align-items: center;
	gap: 16rpx;
	padding: 12rpx 20rpx;
	border-radius: 999rpx;
	background: #fff;
	border: 1rpx solid #e6e6ec;
	box-shadow: 0 12rpx 34rpx rgba(42, 42, 46, 0.04);
	max-width: 100%;
	box-sizing: border-box;
}

.identity__ava {
	width: 58rpx;
	height: 58rpx;
	font-size: 26rpx;
	font-weight: 500;
}

.identity__meta {
	display: flex;
	flex-direction: column;
	gap: 4rpx;
	min-width: 0;
}

.identity__role {
	align-self: flex-start;
	padding: 3rpx 13rpx;
	border-radius: 999rpx;
	background: #efe8f7;
	color: #6e47b0;
	font-size: 20rpx;
	font-weight: 500;
	line-height: 1.25;
}

.identity__store {
	font-size: 23rpx;
	color: #8a8a92;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

/* 角色切换 */
.role-switch {
	display: inline-flex;
	padding: 5rpx;
	border-radius: 999rpx;
	background: #efe8f7;
	gap: 4rpx;
	margin: 22rpx 0 30rpx;
}

.role-switch__item {
	padding: 13rpx 24rpx;
	border-radius: 999rpx;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
	color: #5c5c64;
}

.role-switch__item.is-on {
	background: #1c1c22;
	color: #fff;
}

/* 早报 */
.brief__head {
	display: flex;
	align-items: center;
	gap: 14rpx;
	margin-bottom: 18rpx;
}

.brief__spark {
	width: 44rpx;
	height: 44rpx;
	border-radius: 50%;
	background: #e8edc8;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.brief__title {
	font-size: 26rpx;
	font-weight: 500;
}

.brief__ai {
	margin-left: auto;
	font-size: 20rpx;
	color: #6e47b0;
	background: #efe8f7;
	padding: 5rpx 14rpx;
	border-radius: 999rpx;
}

.brief__text {
	display: block;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.6;
	color: #2a2a2e;
	margin-bottom: 22rpx;
}

.brief__list {
	display: flex;
	flex-direction: column;
	gap: 16rpx;
}

.brief__item {
	display: flex;
	align-items: flex-start;
	gap: 15rpx;
}

.brief__n {
	width: 36rpx;
	height: 36rpx;
	border-radius: 50%;
	background: #efe8f7;
	color: #6e47b0;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 21rpx;
	font-weight: 500;
	flex: none;
	margin-top: 2rpx;
}

.brief__main {
	flex: 1;
	min-width: 0;
}

.brief__line {
	display: flex;
	align-items: center;
	gap: 10rpx;
	flex-wrap: wrap;
}

.brief__it {
	font-size: 25rpx;
	font-weight: 500;
}

.brief__kind {
	font-size: 20rpx;
	color: #8a8a92;
}

.brief__note {
	display: block;
	margin-top: 4rpx;
	font-size: 22rpx;
	color: #8a8a92;
	line-height: 1.45;
}

.brief__actions {
	display: flex;
	flex-wrap: wrap;
	gap: 14rpx;
	margin-top: 26rpx;
}

/* 待办 */
.lf-task {
	margin-bottom: 0;
}
</style>

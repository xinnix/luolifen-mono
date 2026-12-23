<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">我的顾客</text>
					<text class="lf-nav__sub">顾客资料、记忆与回访要点</text>
				</view>
			</view>

			<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
			<template v-if="MOCK && mock">
				<view class="lf-body cust-body">
					<view class="search-bar">
						<view class="search-input">
							<input
								v-model="demoSearch"
								class="search-input__field"
								placeholder="昵称或手机号后 4 位"
								placeholder-class="search-input__ph"
								confirm-type="search"
							/>
							<text v-if="demoSearch" class="search-input__clear" @tap="demoSearch = ''">×</text>
						</view>
					</view>

					<view v-for="c in demoList" :key="c.id" class="cust" @tap="openCustomer(c.id)">
						<view class="cust__head">
							<view class="lf-ava cust__ava" :style="{ background: avaBg(c.nickname), color: avaFg(c.nickname) }">
								{{ shortName(c.nickname) }}
							</view>
							<view class="cust__main">
								<view class="cust__top">
									<text class="cust__name">{{ c.nickname }}</text>
									<text v-if="c.levelName" class="cust__level">{{ c.levelName }}</text>
								</view>
								<text class="cust__phone">{{ c.phoneMasked || "未留手机号" }}</text>
							</view>
							<ui-icon name="right" :size="24" color="#C4C4CC" />
						</view>
						<view class="cust__foot">
							<text v-if="c.boundStoreName" class="cust__foot-item">绑定店 · {{ c.boundStoreName }}</text>
							<text v-if="c.lastOrderAt" class="cust__foot-item">最近订单 {{ lastOrderLabel(c.lastOrderAt) }}</text>
						</view>
					</view>
					<view v-if="!demoList.length" class="lf-empty">{{ demoSearch ? "没有找到相关顾客" : "暂无绑定顾客" }}</view>
				</view>
			</template>

			<!-- 产线：GET /api/staff/customers 接真（M3-F 契约替身）；接口未上线时保留空/错态 -->
			<template v-else>
				<view class="lf-body cust-body">
					<view class="search-bar">
						<view class="search-input">
							<input
								v-model="searchText"
								class="search-input__field"
								placeholder="昵称或手机号后 4 位"
								placeholder-class="search-input__ph"
								confirm-type="search"
								@confirm="doSearch"
							/>
							<text v-if="searchText" class="search-input__clear" @tap="clearSearch">×</text>
						</view>
						<view class="search-btn" @tap="doSearch">搜索</view>
					</view>

					<view v-if="loading && !items.length" class="lf-empty">正在加载顾客…</view>
					<view v-else-if="error && !items.length" class="lf-card lf-card--flat state-card">
						<text class="state-card__title">顾客列表暂不可用</text>
						<text class="state-card__text">{{ error }}</text>
						<view class="lf-btn is-ghost is-sm retry" @tap="reloadCustomers">重新加载</view>
					</view>
					<template v-else>
						<view v-for="c in items" :key="c.id" class="cust" @tap="openCustomer(c.id)">
							<view class="cust__head">
								<view class="lf-ava cust__ava" :style="{ background: avaBg(c.nickname), color: avaFg(c.nickname) }">
									{{ shortName(c.nickname) }}
								</view>
								<view class="cust__main">
									<view class="cust__top">
										<text class="cust__name">{{ c.nickname }}</text>
										<text v-if="c.levelName" class="cust__level">{{ c.levelName }}</text>
									</view>
									<text class="cust__phone">{{ c.phoneMasked || "未留手机号" }}</text>
								</view>
								<ui-icon name="right" :size="24" color="#C4C4CC" />
							</view>
							<view class="cust__foot">
								<text v-if="c.boundStoreName" class="cust__foot-item">绑定店 · {{ c.boundStoreName }}</text>
								<text v-if="c.boundBeauticianName" class="cust__foot-item">美容师 {{ c.boundBeauticianName }}</text>
								<text v-if="c.lastOrderAt" class="cust__foot-item">最近订单 {{ lastOrderLabel(c.lastOrderAt) }}</text>
							</view>
						</view>

						<view v-if="!items.length" class="lf-empty">
							{{ activeSearch ? "没有找到相关顾客" : "暂无绑定顾客" }}
						</view>
						<view v-else-if="loadingMore" class="load-more">加载中…</view>
						<view v-else-if="!hasMore" class="load-more is-end">— 到底了 —</view>
					</template>
				</view>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref, shallowRef } from "vue";
import { onReachBottom } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import { MOCK } from "/@/config/mock";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { mallStaffCustomers, type MallStaffCustomer } from "/@/cool/service/mall";
import { toast } from "/@/utils/feedback";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { formatNewsTime } from "/@/utils/datetime";

const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
		})
		.catch(() => undefined);
}

// ============================================
// 演示分支：mock/staff.ts 的 CUSTOMERS 本地过滤
// ============================================
const demoSearch = ref("");
const demoList = computed<any[]>(() => {
	const all: any[] = mock.value?.CUSTOMERS || [];
	const key = demoSearch.value.trim().toLowerCase();
	if (!key) return all;
	return all.filter(
		(c) =>
			String(c.nickname || "").toLowerCase().includes(key) ||
			String(c.phoneMasked || "").includes(key)
	);
});

function openCustomer(id: string) {
	if (!id) return;
	uni.navigateTo({ url: "/pages/customer/detail?id=" + encodeURIComponent(id) });
}

// ============================================
// 产线数据：顾客列表（M3-F 契约替身，照资讯列表分页先例）
// ============================================
const PAGE_SIZE = 20;

const items = ref<MallStaffCustomer[]>([]);
const loading = ref(false);
const error = ref("");
const searchText = ref("");
const activeSearch = ref("");
const page = ref(1);
const total = ref(0);
const lastPageCount = ref(0);
const loadingMore = ref(false);
/** 后端不识别分页导致整页重复时的止损位。 */
const moreLocked = ref(false);
let requestSeq = 0;

const hasMore = computed(() => {
	if (!items.value.length || moreLocked.value) return false;
	if (total.value > items.value.length) return true;
	// total 未知时按「整页拉满」启发式判断
	return lastPageCount.value >= PAGE_SIZE;
});

async function loadCustomers() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	try {
		const res = await mallStaffCustomers(activeSearch.value, 1, PAGE_SIZE);
		if (seq !== requestSeq) return;
		items.value = res.items;
		total.value = res.total;
		lastPageCount.value = res.items.length;
		page.value = 1;
		moreLocked.value = false;
	} catch (err: any) {
		if (seq === requestSeq) {
			error.value = staffServiceErrorMessage(err);
			items.value = [];
			total.value = 0;
		}
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

function reloadCustomers() {
	void loadCustomers();
}

function doSearch() {
	const key = searchText.value.trim();
	if (key === activeSearch.value) return;
	activeSearch.value = key;
	void loadCustomers();
}

function clearSearch() {
	if (!searchText.value && !activeSearch.value) return;
	searchText.value = "";
	if (activeSearch.value) {
		activeSearch.value = "";
		void loadCustomers();
	}
}

async function loadMoreCustomers() {
	if (!hasMore.value || loadingMore.value || loading.value || error.value) return;
	const searchAtStart = activeSearch.value;
	loadingMore.value = true;
	try {
		const next = page.value + 1;
		const res = await mallStaffCustomers(searchAtStart, next, PAGE_SIZE);
		// 等待期间改了搜索词：本次追加作废
		if (activeSearch.value !== searchAtStart) return;
		const known = new Set(items.value.map((i) => i.id));
		const fresh = res.items.filter((i) => !known.has(i.id));
		// 追加去重后一无所获：后端不识别分页，锁住加载更多
		if (!fresh.length && res.items.length) {
			moreLocked.value = true;
			return;
		}
		items.value = [...items.value, ...fresh];
		total.value = res.total || total.value;
		lastPageCount.value = res.items.length;
		page.value = next;
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		loadingMore.value = false;
	}
}

function lastOrderLabel(value: string) {
	return formatNewsTime(value) || value;
}

function shortName(nickname: string) {
	const name = (nickname || "").trim();
	return name ? name.slice(0, 1) : "客";
}

const AVA_COLORS: Array<[string, string]> = [
	["#EFF6FF", "#1D4ED8"],
	["#ECFDF5", "#047857"],
	["#F5F3FF", "#6D28D9"],
	["#FEF2F2", "#B91C1C"],
	["#FFF7ED", "#B45309"],
];

function avaBg(nickname: string) {
	return AVA_COLORS[colorIndex(nickname)][0];
}

function avaFg(nickname: string) {
	return AVA_COLORS[colorIndex(nickname)][1];
}

function colorIndex(nickname: string) {
	let sum = 0;
	for (const ch of nickname || "") {
		sum += ch.codePointAt(0) || 0;
	}
	return sum % AVA_COLORS.length;
}

onReachBottom(() => {
	void loadMoreCustomers();
});

// 初始加载与下拉刷新照资讯页先例：onShow 触发角标+列表刷新，下拉由钩子兜底
useStaffBadgeRefresh(loadCustomers);

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/tools" }),
	});
}
</script>

<style lang="scss" scoped>
.cust-body {
	padding-top: 6rpx;
}

.search-bar {
	display: flex;
	align-items: center;
	gap: 16rpx;
	margin-bottom: 24rpx;
}

.search-input {
	position: relative;
	flex: 1;
	display: flex;
	align-items: center;
	background: #fff;
	border: 1rpx solid #e6e6ec;
	border-radius: 999rpx;
	padding: 0 60rpx 0 28rpx;
	height: 76rpx;
	box-sizing: border-box;
}

.search-input__field {
	flex: 1;
	font-size: 25rpx;
	height: 76rpx;
	line-height: 76rpx;
}

.search-input__ph {
	color: #a8a8b0;
}

.search-input__clear {
	position: absolute;
	right: 24rpx;
	width: 40rpx;
	height: 40rpx;
	line-height: 40rpx;
	text-align: center;
	border-radius: 50%;
	background: #f0f0f4;
	color: #8a8a92;
	font-size: 26rpx;
}

.search-btn {
	flex: none;
	padding: 0 30rpx;
	height: 76rpx;
	line-height: 76rpx;
	border-radius: 999rpx;
	background: #1c1c22;
	color: #fff;
	font-size: 25rpx;
	font-weight: 500;
}

.cust {
	background: #fff;
	border-radius: 35rpx;
	padding: 27rpx;
	border: 1rpx solid #e6e6ec;
	margin-bottom: 20rpx;
}

.cust:active {
	transform: scale(0.99);
	opacity: 0.96;
}

.cust__head {
	display: flex;
	align-items: center;
	gap: 20rpx;
}

.cust__ava {
	width: 80rpx;
	height: 80rpx;
	font-size: 32rpx;
}

.cust__main {
	flex: 1;
	min-width: 0;
}

.cust__top {
	display: flex;
	align-items: center;
	gap: 14rpx;
	margin-bottom: 6rpx;
}

.cust__name {
	font-size: 29rpx;
	font-weight: 500;
	line-height: 1.3;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.cust__level {
	flex: none;
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #f5f3ff;
	color: #6e47b0;
	font-size: 19rpx;
	line-height: 1.3;
}

.cust__phone {
	display: block;
	font-size: 23rpx;
	color: #8a8a92;
}

.cust__foot {
	display: flex;
	flex-wrap: wrap;
	gap: 8rpx 26rpx;
	margin-top: 18rpx;
	padding-top: 16rpx;
	border-top: 1rpx solid #f0f0f4;
}

.cust__foot-item {
	font-size: 21rpx;
	color: #8a8a92;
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
	padding: 18rpx 0 30rpx;
	font-size: 22rpx;
	color: #a8a8b0;
}

.load-more.is-end {
	color: #c4c4cc;
}
</style>

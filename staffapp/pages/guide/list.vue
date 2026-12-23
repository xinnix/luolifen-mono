<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page guide-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">美导</text>
					<text class="lf-nav__sub">下辖美导 · 到店情况</text>
				</view>
				<view class="lf-nav__extra" @tap="toOverview">
					<text class="lf-nav__link">巡回总览</text>
				</view>
			</view>

			<!-- 时间窗切换 -->
			<view class="lf-filters">
				<view
					v-for="opt in DAY_OPTIONS"
					:key="opt"
					class="lf-filters__item"
					:class="{ 'is-on': days === opt }"
					@tap="setDays(opt)"
				>
					{{ opt }} 天
				</view>
			</view>

			<!-- 加载中 / 失败：保持页面骨架，不白屏 -->
			<view v-if="loading && !data" class="lf-card state-card">
				<text class="state-card__text">加载中…</text>
			</view>

			<view v-else-if="error" class="lf-card state-card is-tap" @tap="load">
				<text class="state-card__text">{{ error }}</text>
				<text class="state-card__retry">点击重试</text>
			</view>

			<template v-else-if="data">
				<!-- 汇总卡 -->
				<view class="lf-card sum-card">
					<view class="sum-grid">
						<view class="sum-item">
							<text class="sum-item__v">{{ data.summary.guideCount }}</text>
							<text class="sum-item__l">下辖美导</text>
						</view>
						<view class="sum-item">
							<text class="sum-item__v">{{ data.summary.activeGuideCount }}</text>
							<text class="sum-item__l">活跃美导</text>
						</view>
						<view class="sum-item">
							<text class="sum-item__v">{{ rateText(data.summary.visitRate) }}</text>
							<text class="sum-item__l">美导到店率</text>
						</view>
					</view>
					<text class="sum-card__foot">
						数据截至 {{ data.dataDate || "—" }} · 近 {{ data.days }} 天 · 已到店
						{{ data.summary.visitedStoreCount }} 店
					</text>
				</view>

				<!-- 美导列表 -->
				<view v-if="!data.guides.length" class="lf-card state-card">
					<text class="state-card__text">暂无下辖美导</text>
				</view>
				<view v-else class="lf-card list-card">
					<view
						v-for="g in data.guides"
						:key="g.guideExtId"
						class="row"
						@tap="openGuide(g)"
					>
						<view class="row__main">
							<view class="row__top">
								<text class="row__name">{{ g.name }}</text>
								<text
									class="lf-kind"
									:class="g.ownerType === 'HQ' ? 'is-lilac' : 'is-quiet'"
								>
									{{ ownerLabel(g.ownerType) }}
								</text>
							</view>
							<text v-if="guideSub(g)" class="row__sub">{{ guideSub(g) }}</text>
							<text class="row__sub">
								下辖 {{ g.storeCount }} 店 · 已到店 {{ g.visitedStoreCount }} 店
							</text>
							<text class="row__sub">{{ visitLine(g.lastVisitAt) }}</text>
						</view>
						<view class="row__side">
							<text class="row__rate" :class="{ 'is-none': g.visitRate == null }">
								{{ rateText(g.visitRate) }}
							</text>
							<text class="row__rate-label">到店率</text>
						</view>
						<ui-icon name="chev" :size="28" color="#C4C4CC" />
					</view>
				</view>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { ref } from "vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import {
	mallStaffGuideStores,
	type MallGuideOverviewGuide,
	type MallGuideStores,
} from "/@/cool/service/mall";
import { formatDateTime } from "/@/utils/datetime";

/**
 * 美导列表（item 113，DEALER/HQ 下钻）：
 * 数据走 mallStaffGuideStores → GET /api/staff/guide-overview/stores。
 * 点行进单美导详情（可调整管辖门店）；顶部入口保留原「巡回总览」页。
 */

const DAY_OPTIONS = [7, 30];
const days = ref(30);
const loading = ref(true);
const error = ref("");
const data = ref<MallGuideStores | null>(null);
let requestSeq = 0;

function rateText(rate: number | null): string {
	if (rate == null) return "—";
	return Math.round(rate * 100) + "%";
}

function ownerLabel(ownerType: string): string {
	return ownerType === "HQ" ? "总部" : "经销商";
}

function guideSub(g: MallGuideOverviewGuide): string {
	const parts: string[] = [];
	if (g.guideCode) parts.push(`编号 ${g.guideCode}`);
	if (g.phoneTail) parts.push(`手机尾号 ${g.phoneTail}`);
	if (g.dealerName) parts.push(g.dealerName);
	return parts.join(" · ");
}

function visitLine(lastVisitAt: string | null): string {
	return lastVisitAt ? `最近签到 ${formatDateTime(lastVisitAt)}` : "最近签到 暂无";
}

async function load() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	const res = await mallStaffGuideStores(days.value);
	if (seq !== requestSeq) return;
	if (!res) {
		data.value = null;
		error.value = "美导数据暂不可用，请稍后再试";
		loading.value = false;
		return;
	}
	data.value = res;
	loading.value = false;
}

function setDays(d: number) {
	if (days.value === d) return;
	days.value = d;
	void load();
}

function openGuide(g: MallGuideOverviewGuide) {
	uni.navigateTo({
		url: `/pages/guide/detail?id=${g.guideExtId}&days=${days.value}`,
	});
}

function toOverview() {
	uni.navigateTo({ url: "/pages/guide/overview" });
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/index" }),
	});
}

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
	flex: 1;
	min-width: 0;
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

.lf-nav__extra {
	flex: none;
	padding: 10rpx 4rpx;
}

.lf-nav__link {
	font-size: 25rpx;
	font-weight: 500;
	color: #6e47b0;
}

.lf-card {
	background: #ffffff;
	border-radius: 24rpx;
	padding: 32rpx;
	margin-bottom: 24rpx;
}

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

/* 汇总卡 */
.sum-card {
	display: flex;
	flex-direction: column;
	gap: 24rpx;
}

.sum-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 24rpx 18rpx;
}

.sum-item {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
	min-width: 0;
}

.sum-item__v {
	font-size: 40rpx;
	font-weight: 700;
	color: #2a2a2e;
	line-height: 1.15;
}

.sum-item__l {
	font-size: 22rpx;
	color: #8a8a92;
}

.sum-card__foot {
	font-size: 22rpx;
	color: #a5a5ad;
	line-height: 1.5;
}

/* 列表 */
.list-card {
	padding: 8rpx 32rpx;
}

.row {
	display: flex;
	align-items: center;
	gap: 18rpx;
	padding: 26rpx 0;
}

.row + .row {
	border-top: 1rpx solid #f2f2f5;
}

.row:active {
	opacity: 0.75;
}

.row__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.row__top {
	display: flex;
	align-items: center;
	gap: 14rpx;
	flex-wrap: wrap;
}

.row__name {
	font-size: 30rpx;
	font-weight: 600;
	color: #2a2a2e;
}

.row__sub {
	font-size: 23rpx;
	color: #8a8a92;
	line-height: 1.45;
}

.row__side {
	flex: none;
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 6rpx;
}

.row__rate {
	font-size: 34rpx;
	font-weight: 700;
	color: #2a2a2e;

	&.is-none {
		font-size: 28rpx;
		font-weight: 400;
		color: #a5a5ad;
	}
}

.row__rate-label {
	font-size: 21rpx;
	color: #a5a5ad;
}
</style>

<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page guide-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ navTitle }}</text>
					<text class="lf-nav__sub">{{ navSub }}</text>
				</view>
			</view>

			<!-- 加载中 / 失败：保持页面骨架，不白屏 -->
			<view v-if="loading" class="lf-card state-card">
				<text class="state-card__text">加载中…</text>
			</view>

			<view v-else-if="error" class="lf-card state-card is-tap" @tap="load">
				<text class="state-card__text">{{ error }}</text>
				<text class="state-card__retry">点击重试</text>
			</view>

			<template v-else-if="detail">
				<!-- 美导信息卡 -->
				<view class="lf-card info-card">
					<view class="info-card__head">
						<text class="info-card__name">{{ detail.guide.name }}</text>
						<text
							class="lf-kind"
							:class="detail.guide.ownerType === 'HQ' ? 'is-lilac' : 'is-quiet'"
						>
							{{ ownerLabel(detail.guide.ownerType) }}
						</text>
					</view>
					<text v-if="guideMeta" class="info-card__meta">{{ guideMeta }}</text>

					<view class="stat-grid">
						<view class="stat-item">
							<text class="stat-item__v">{{ detail.guide.storeCount }}</text>
							<text class="stat-item__l">下辖门店</text>
						</view>
						<view class="stat-item">
							<text class="stat-item__v">{{ detail.guide.visitedStoreCount }}</text>
							<text class="stat-item__l">已到店门店</text>
						</view>
						<view class="stat-item">
							<text class="stat-item__v">{{ rateText(detail.guide.visitRate) }}</text>
							<text class="stat-item__l">到店率</text>
						</view>
						<view class="stat-item">
							<text class="stat-item__v stat-item__v--sm">{{ lastVisitText }}</text>
							<text class="stat-item__l">最近签到</text>
						</view>
					</view>
					<text class="info-card__foot">
						数据截至 {{ detail.dataDate || "—" }} · 近 {{ detail.days }} 天
					</text>
				</view>

				<view class="lf-sec">
					<text class="lf-sec__title">下辖门店</text>
					<view class="sec-right">
						<text class="lf-sec__meta">共 {{ detail.stores.length }} 家</text>
						<view class="sec-right__btn" @tap="toStores">
							<text class="sec-right__link">调整管辖门店</text>
						</view>
					</view>
				</view>
				<view v-if="!detail.stores.length" class="lf-card state-card">
					<text class="state-card__text">暂无下辖门店</text>
				</view>
				<view v-else class="lf-card list-card">
					<view
						v-for="s in detail.stores"
						:key="s.storeExternalId || s.storeName"
						class="row"
						@tap="openStore(s)"
					>
						<view class="row__main">
							<text class="row__name">{{ s.storeName }}</text>
							<text class="row__sub">{{ myVisitLine(s) }}</text>
						</view>
						<view class="row__side">
							<template v-if="s.health">
								<text class="row__score" :style="{ color: gradeMeta(s.health.grade).color }">
									{{ s.health.totalScore == null ? "—" : String(s.health.totalScore) }}
								</text>
								<text class="row__grade" :style="{ color: gradeMeta(s.health.grade).color }">
									{{ gradeMeta(s.health.grade).label }}
								</text>
							</template>
							<text v-else class="row__nohealth">暂无健康数据</text>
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
import { computed, ref } from "vue";
import { onLoad, onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import {
	mallStaffGuideDetail,
	type MallGuideDetail,
	type MallGuideOverviewStore,
} from "/@/cool/service/mall";
import { formatDateTime } from "/@/utils/datetime";

/**
 * 单美导详情（item 103）：
 * 数据走 mall.ts mallStaffGuideDetail → 商城 GET /api/staff/guide-overview/guides/:id。
 * 下辖门店行点进已有门店健康详情页（T+1 快照同源）。
 */

const guideId = ref(0);
const days = ref(30);
const loading = ref(true);
const error = ref("");
const detail = ref<MallGuideDetail | null>(null);
let requestSeq = 0;

const GRADE_META: Record<string, { label: string; color: string }> = {
	GREEN: { label: "优", color: "#16A34A" },
	YELLOW: { label: "中", color: "#D97706" },
	RED: { label: "待改善", color: "#DC2626" },
	UNKNOWN: { label: "暂无评级", color: "#8A8A92" },
};

function gradeMeta(grade?: string | null) {
	return GRADE_META[grade || ""] || GRADE_META.UNKNOWN;
}

function rateText(rate: number | null): string {
	if (rate == null) return "—";
	return Math.round(rate * 100) + "%";
}

function ownerLabel(ownerType: string): string {
	return ownerType === "HQ" ? "总部" : "经销商";
}

const navTitle = computed(() => detail.value?.guide.name || "美导详情");

const navSub = computed(() => {
	const g = detail.value?.guide;
	if (!g) return "归属 · 下辖门店";
	const owner = g.ownerType === "HQ" ? "总部" : g.dealerName || "经销商";
	return `${owner} · 近 ${detail.value?.days ?? days.value} 天`;
});

const guideMeta = computed(() => {
	const g = detail.value?.guide;
	if (!g) return "";
	const parts: string[] = [];
	if (g.guideCode) parts.push(`编号 ${g.guideCode}`);
	if (g.phoneTail) parts.push(`手机尾号 ${g.phoneTail}`);
	if (g.ownerType === "DEALER" && g.dealerName) parts.push(`归属 ${g.dealerName}`);
	if (g.ownerType === "HQ") parts.push("归属 总部");
	return parts.join(" · ");
});

const lastVisitText = computed(() => {
	const at = detail.value?.guide.lastVisitAt;
	return at ? formatDateTime(at) : "暂无";
});

/** 本人在该店的签到状态（managingGuides 匹配本美导），缺失时回落门店聚合值 */
function myVisitLine(s: MallGuideOverviewStore): string {
	const me = s.managingGuides.find((g) => g.guideExtId === guideId.value);
	const visited = me ? me.visited : s.visited;
	const last = me ? me.lastVisitAt : s.lastVisitAt;
	const parts: string[] = [visited ? "本人已签到" : "本人未签到"];
	if (s.visitCount > 0) parts.push(`签到 ${s.visitCount} 次`);
	if (last) parts.push(`最近 ${formatDateTime(last)}`);
	return parts.join(" · ");
}

async function load() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	if (!guideId.value) {
		detail.value = null;
		error.value = "缺少美导参数，请返回重试";
		loading.value = false;
		return;
	}
	const res = await mallStaffGuideDetail(guideId.value, days.value);
	if (seq !== requestSeq) return;
	if (!res) {
		detail.value = null;
		error.value = "美导详情暂不可用，请稍后再试";
		loading.value = false;
		return;
	}
	detail.value = res;
	loading.value = false;
}

function openStore(s: MallGuideOverviewStore) {
	if (!s.storeExternalId) return;
	const name = encodeURIComponent(s.storeName || "");
	uni.navigateTo({
		url: `/pages/store/health?store=${s.storeExternalId}&name=${name}`,
	});
}

function toStores() {
	if (!guideId.value) return;
	uni.navigateTo({
		url: `/pages/guide/stores?id=${guideId.value}&days=${days.value}`,
	});
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/index" }),
	});
}

// 首次 onShow 与 onLoad 同帧跳过，避免重复拉取；从「调整管辖门店」返回时刷新详情
let firstShow = true;

onShow(() => {
	if (firstShow) {
		firstShow = false;
		return;
	}
	void load();
});

onLoad((options: any) => {
	// uni H5 会对 query 再编一层，统一 decode 还原（照 health.vue 先例）
	const dec = (v: any) => {
		const s = String(v || "").trim();
		try {
			return s.includes("%") ? decodeURIComponent(s) : s;
		} catch (e) {
			return s;
		}
	};
	const id = Number(dec(options?.id));
	const d = Number(dec(options?.days));
	guideId.value = Number.isFinite(id) ? id : 0;
	days.value = Number.isFinite(d) && d > 0 ? d : 30;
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
	min-width: 0;
}

.lf-nav__title {
	font-size: 36rpx;
	font-weight: 700;
	color: #2a2a2e;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.lf-nav__sub {
	font-size: 24rpx;
	color: #8a8a92;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.lf-card {
	background: #ffffff;
	border-radius: 24rpx;
	padding: 32rpx;
	margin-bottom: 24rpx;
}

.lf-sec {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	margin: 10rpx 4rpx 18rpx;
}

.lf-sec__title {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.lf-sec__meta {
	font-size: 22rpx;
	color: #8a8a92;
}

.sec-right {
	display: flex;
	align-items: center;
	gap: 16rpx;
}

.sec-right__btn {
	padding: 8rpx 18rpx;
	border-radius: 999rpx;
	background: #f1eaf9;
}

.sec-right__btn:active {
	opacity: 0.75;
}

.sec-right__link {
	font-size: 22rpx;
	font-weight: 600;
	color: #6e47b0;
	line-height: 1.3;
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

/* 美导信息卡 */
.info-card {
	display: flex;
	flex-direction: column;
	gap: 12rpx;
}

.info-card__head {
	display: flex;
	align-items: center;
	gap: 14rpx;
	flex-wrap: wrap;
}

.info-card__name {
	font-size: 36rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.info-card__meta {
	font-size: 23rpx;
	color: #8a8a92;
	line-height: 1.5;
}

.stat-grid {
	display: grid;
	grid-template-columns: repeat(2, 1fr);
	gap: 22rpx 18rpx;
	margin-top: 10rpx;
	padding-top: 22rpx;
	border-top: 1rpx solid #f2f2f5;
}

.stat-item {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
	min-width: 0;
}

.stat-item__v {
	font-size: 38rpx;
	font-weight: 700;
	color: #2a2a2e;
	line-height: 1.15;
}

.stat-item__v--sm {
	font-size: 27rpx;
	font-weight: 600;
	line-height: 1.4;
}

.stat-item__l {
	font-size: 22rpx;
	color: #8a8a92;
}

.info-card__foot {
	font-size: 22rpx;
	color: #a5a5ad;
	margin-top: 4rpx;
}

/* 门店列表 */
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

.row__score {
	font-size: 34rpx;
	font-weight: 700;
}

.row__grade {
	font-size: 22rpx;
	font-weight: 600;
}

.row__nohealth {
	font-size: 22rpx;
	color: #a5a5ad;
}
</style>

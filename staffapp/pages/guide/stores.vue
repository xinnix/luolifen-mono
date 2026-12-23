<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page guide-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">调整管辖门店</text>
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

			<template v-else>
				<view class="pick-head">
					<text class="pick-head__title">下辖门店 · 共 {{ candidates.length }} 家</text>
					<text class="pick-head__meta">已选 {{ selectedIds.length }} 家</text>
				</view>

				<view v-if="!candidates.length" class="lf-card state-card">
					<text class="state-card__text">暂无门店可选</text>
					<text class="state-card__hint">当前辖区没有可分配的门店</text>
				</view>
				<view v-else class="lf-card list-card">
					<view
						v-for="s in candidates"
						:key="s.storeExternalId"
						class="row"
						@tap="toggle(s)"
					>
						<view class="check" :class="{ 'is-on': isSelected(s) }">
							<text v-if="isSelected(s)" class="check__mark">✓</text>
						</view>
						<view class="row__main">
							<text class="row__name">{{ s.storeName }}</text>
							<text class="row__sub">{{ storeSub(s) }}</text>
						</view>
						<view v-if="s.health" class="row__side">
							<text class="row__score" :style="{ color: gradeMeta(s.health.grade).color }">
								{{ s.health.totalScore == null ? "—" : String(s.health.totalScore) }}
							</text>
							<text class="row__grade" :style="{ color: gradeMeta(s.health.grade).color }">
								{{ gradeMeta(s.health.grade).label }}
							</text>
						</view>
						<text v-else class="row__nohealth">暂无健康数据</text>
					</view>
				</view>
			</template>

			<!-- 底部保存栏 -->
			<view v-if="!loading && !error" class="save-bar">
				<view
					class="lf-btn is-block save-bar__btn"
					:class="{ 'is-disabled': submitting || !candidates.length }"
					@tap="save"
				>
					{{ submitting ? "保存中…" : `保存（已选 ${selectedIds.length} 家）` }}
				</view>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import {
	mallStaffGuideDetail,
	mallStaffGuideStores,
	mallStaffSaveGuideStores,
	type MallGuideDetail,
	type MallGuideOverviewStore,
	type MallGuideStores,
} from "/@/cool/service/mall";
import { toast } from "/@/utils/feedback";

/**
 * 调整美导管辖门店（item 113）：
 * 候选 = mallStaffGuideStores(days).stores 的全量门店；
 * 已选 = mallStaffGuideDetail(id, days).stores 的 storeExternalId；
 * 保存走 mallStaffSaveGuideStores(guideExtId, storeExternalIds)（PUT）。
 */

const GRADE_META: Record<string, { label: string; color: string }> = {
	GREEN: { label: "优", color: "#16A34A" },
	YELLOW: { label: "中", color: "#D97706" },
	RED: { label: "待改善", color: "#DC2626" },
	UNKNOWN: { label: "暂无评级", color: "#8A8A92" },
};

function gradeMeta(grade?: string | null) {
	return GRADE_META[grade || ""] || GRADE_META.UNKNOWN;
}

const guideId = ref(0);
const days = ref(30);
const loading = ref(true);
const error = ref("");
const submitting = ref(false);
const detail = ref<MallGuideDetail | null>(null);
const guideStores = ref<MallGuideStores | null>(null);
const selectedIds = ref<number[]>([]);
let requestSeq = 0;

const candidates = computed<MallGuideOverviewStore[]>(() =>
	(guideStores.value?.stores || []).filter((s) => s.storeExternalId > 0)
);

const navSub = computed(() => {
	const name = detail.value?.guide.name;
	if (!name) return "选择该美导负责的门店";
	return `${name} · 近 ${detail.value?.days ?? days.value} 天`;
});

function storeSub(s: MallGuideOverviewStore): string {
	const parts: string[] = [];
	if (s.dealerName) parts.push(s.dealerName);
	if (!s.managingGuides.length) parts.push("未指定美导");
	else parts.push(s.managingGuides.map((g) => g.name).join("、"));
	return parts.join(" · ");
}

function isSelected(s: MallGuideOverviewStore): boolean {
	return selectedIds.value.includes(s.storeExternalId);
}

function toggle(s: MallGuideOverviewStore) {
	if (submitting.value) return;
	if (isSelected(s)) {
		selectedIds.value = selectedIds.value.filter((id) => id !== s.storeExternalId);
	} else {
		selectedIds.value = [...selectedIds.value, s.storeExternalId];
	}
}

async function load() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	if (!guideId.value) {
		detail.value = null;
		guideStores.value = null;
		error.value = "缺少美导参数，请返回重试";
		loading.value = false;
		return;
	}
	const [d, gs] = await Promise.all([
		mallStaffGuideDetail(guideId.value, days.value),
		mallStaffGuideStores(days.value),
	]);
	if (seq !== requestSeq) return;
	if (!d || !gs) {
		detail.value = null;
		guideStores.value = null;
		error.value = "门店数据暂不可用，请稍后再试";
		loading.value = false;
		return;
	}
	detail.value = d;
	guideStores.value = gs;
	const candidateIds = new Set(gs.stores.map((s) => s.storeExternalId).filter((id) => id > 0));
	selectedIds.value = Array.from(
		new Set(d.stores.map((s) => s.storeExternalId).filter((id) => candidateIds.has(id)))
	);
	loading.value = false;
}

async function save() {
	if (submitting.value || loading.value || error.value) return;
	if (!guideId.value) return;
	submitting.value = true;
	try {
		const updated = await mallStaffSaveGuideStores(guideId.value, selectedIds.value);
		detail.value = updated;
		writeToast("管辖门店已保存");
		uni.navigateBack({
			fail: () => uni.redirectTo({ url: `/pages/guide/detail?id=${guideId.value}&days=${days.value}` }),
		});
	} catch (err: any) {
		toast(String(err?.message || "保存失败，请稍后重试"));
	} finally {
		submitting.value = false;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/index" }),
	});
}

onLoad((options: any) => {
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
</script>

<style lang="scss" scoped>
.lf-page {
	min-height: 100vh;
	background-color: #f6f5f8;
	padding: 24rpx 32rpx 200rpx;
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
}

.lf-nav__sub {
	font-size: 24rpx;
	color: #8a8a92;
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

.state-card__hint {
	font-size: 22rpx;
	color: #a5a5ad;
	text-align: center;
	line-height: 1.6;
}

.pick-head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	margin: 10rpx 4rpx 18rpx;
}

.pick-head__title {
	font-size: 30rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.pick-head__meta {
	font-size: 22rpx;
	color: #8a8a92;
}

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

.check {
	flex: none;
	width: 40rpx;
	height: 40rpx;
	border-radius: 12rpx;
	border: 2rpx solid #d5d5de;
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;

	&.is-on {
		background: #6e47b0;
		border-color: #6e47b0;
	}
}

.check__mark {
	font-size: 24rpx;
	color: #ffffff;
	line-height: 1;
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
	flex: none;
	font-size: 22rpx;
	color: #a5a5ad;
}

.save-bar {
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	padding: 20rpx 32rpx calc(20rpx + env(safe-area-inset-bottom));
	background: rgba(255, 255, 255, 0.96);
	border-top: 1rpx solid #f0f0f4;
	z-index: 20;
	box-sizing: border-box;
}

.save-bar__btn {
	font-weight: 600;
}
</style>

<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page guide-page">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">巡店签到</text>
					<text class="lf-nav__sub">{{ navSub }}</text>
				</view>
			</view>

			<!-- 加载中 / 失败：保持页面骨架，不白屏 -->
			<view v-if="loading && !loaded" class="lf-card state-card">
				<text class="state-card__text">加载中…</text>
			</view>

			<view v-else-if="error" class="lf-card state-card is-tap" @tap="loadAll">
				<text class="state-card__text">{{ error }}</text>
				<text class="state-card__retry">点击重试</text>
			</view>

			<template v-else>
				<!-- 今日汇总条 -->
				<view class="lf-card summary-card">
					<text class="summary-card__title">今日已签 {{ checkedCount }} / 下辖 {{ stores.length }} 家</text>
					<text class="summary-card__sub">{{ summarySub }}</text>
				</view>

				<view class="lf-sec">
					<text class="lf-sec__title">下辖门店</text>
					<text class="lf-sec__meta">共 {{ stores.length }} 家</text>
				</view>
				<view v-if="!stores.length" class="lf-card state-card">
					<text class="state-card__text">暂无下辖门店</text>
					<text class="state-card__hint">请联系经销商或总部在管理端配置下辖门店</text>
				</view>
				<view v-else class="lf-card list-card">
					<view v-for="s in stores" :key="s.storeId" class="store-row">
						<view class="store-row__main">
							<view class="store-row__top">
								<text class="store-row__name">{{ s.name }}</text>
								<text class="store-row__status" :class="s.checkedToday ? 'is-done' : 'is-todo'">
									{{ s.checkedToday ? "今日已签到" : "未签到" }}
								</text>
							</view>
							<text v-if="s.address" class="store-row__addr">{{ s.address }}</text>
							<text class="store-row__meta">
								{{ s.lastVisitAt ? `最近签到 ${formatDateTime(s.lastVisitAt)}` : "暂无签到记录" }}
							</text>
						</view>
						<view
							v-if="!s.checkedToday"
							class="lf-btn is-sm store-row__btn"
							:class="{ 'is-disabled': busyStoreId != null }"
							@tap="checkin(s)"
						>
							{{ busyStoreId === s.storeId ? "签到中…" : "签到" }}
						</view>
					</view>
				</view>

				<view class="lf-sec">
					<text class="lf-sec__title">近 30 天签到记录</text>
					<text class="lf-sec__meta">{{ visits.length }} 条</text>
				</view>
				<view v-if="visitsLoading && !visitsLoaded" class="lf-card state-card">
					<text class="state-card__text">加载中…</text>
				</view>
				<view v-else-if="visitsError" class="lf-card state-card is-tap" @tap="loadVisits">
					<text class="state-card__text">{{ visitsError }}</text>
					<text class="state-card__retry">点击重试</text>
				</view>
				<view v-else-if="!visits.length" class="lf-card state-card">
					<text class="state-card__text">暂无签到记录</text>
				</view>
				<view v-else class="lf-card list-card">
					<view v-for="(v, i) in visits" :key="i" class="visit-row">
						<text class="visit-row__name">{{ v.storeName }}</text>
						<text class="visit-row__time">{{ formatDateTime(v.visitedAt) }}</text>
					</view>
				</view>
			</template>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onPullDownRefresh, onShow } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import {
	staffGuideCheckin,
	staffGuideErrorMessage,
	staffGuideStores,
	staffGuideVisits,
	type StaffGuideStore,
	type StaffGuideVisit,
} from "/@/cool/service/staff-guide";
import { formatDateTime } from "/@/utils/datetime";
import { toast } from "/@/utils/feedback";

/**
 * 美导巡店签到（item 103）：
 * 数据走 mono 员工端 /app/staff/guide/*，仅美导身份可调。
 * onShow 拉下辖门店 + 近 30 天签到；门店拉取失败进可重试空态，
 * 签到记录单独加载，失败只影响记录区，不整页白屏。
 */

const loading = ref(false);
const loaded = ref(false);
const error = ref("");
const stores = ref<StaffGuideStore[]>([]);
const guideName = ref("");
// 正在签到的门店 id（防重复提交）
const busyStoreId = ref<number | null>(null);

const visits = ref<StaffGuideVisit[]>([]);
const visitsLoading = ref(false);
const visitsLoaded = ref(false);
const visitsError = ref("");

const checkedCount = computed(() => stores.value.filter((s) => s.checkedToday).length);

const navSub = computed(() =>
	guideName.value ? `${guideName.value} · 到下辖门店定位签到` : "到下辖门店定位签到"
);

const summarySub = computed(() => {
	if (stores.value.length && checkedCount.value >= stores.value.length) {
		return "今日下辖门店已全部签到";
	}
	return "到店后点击签到，系统按定位记录到店";
});

async function loadStores() {
	loading.value = true;
	error.value = "";
	try {
		const res = await staffGuideStores();
		stores.value = res.stores;
		guideName.value = res.guide.name || "";
		loaded.value = true;
	} catch (err: any) {
		error.value = staffGuideErrorMessage(err);
	} finally {
		loading.value = false;
	}
}

async function loadVisits() {
	visitsLoading.value = true;
	visitsError.value = "";
	try {
		const res = await staffGuideVisits(30);
		visits.value = res.items;
		visitsLoaded.value = true;
	} catch (err: any) {
		visitsError.value = staffGuideErrorMessage(err);
	} finally {
		visitsLoading.value = false;
	}
}

async function loadAll() {
	await Promise.all([loadStores(), loadVisits()]);
}

/** 取定位（gcj02）；失败交给调用方提示开启权限 */
function getLocation(): Promise<{ latitude: number; longitude: number }> {
	// 体验模式：不申请定位权限，返回门店演示坐标
	if (isExperienceActive()) return Promise.resolve({ latitude: 30.259, longitude: 120.13 });
	return new Promise((resolve, reject) => {
		uni.getLocation({
			type: "gcj02",
			success: (res: any) => {
				if (typeof res?.latitude === "number" && typeof res?.longitude === "number") {
					resolve({ latitude: res.latitude, longitude: res.longitude });
				} else {
					reject({ loc: true });
				}
			},
			fail: () => reject({ loc: true }),
		});
	});
}

async function checkin(store: StaffGuideStore) {
	if (busyStoreId.value != null) return;
	busyStoreId.value = store.storeId;
	try {
		const loc = await getLocation();
		const res = await staffGuideCheckin({
			storeId: store.storeId,
			latitude: loc.latitude,
			longitude: loc.longitude,
		});
		writeToast(res.idempotent ? "今日已签到" : "签到成功");
		await loadAll();
	} catch (err: any) {
		if (err?.loc) {
			toast("请开启定位权限后重试");
		} else {
			// 服务端错误 message 为中文可读文案，直接展示
			toast(staffGuideErrorMessage(err));
		}
	} finally {
		busyStoreId.value = null;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/tools" }),
	});
}

onShow(() => {
	void loadAll();
});

onPullDownRefresh(async () => {
	await loadAll();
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

.summary-card {
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.summary-card__title {
	font-size: 32rpx;
	font-weight: 700;
	color: #2a2a2e;
}

.summary-card__sub {
	font-size: 23rpx;
	color: #8a8a92;
}

.list-card {
	padding: 8rpx 32rpx;
}

.store-row {
	display: flex;
	align-items: center;
	gap: 20rpx;
	padding: 26rpx 0;
}

.store-row + .store-row {
	border-top: 1rpx solid #f2f2f5;
}

.store-row__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 8rpx;
}

.store-row__top {
	display: flex;
	align-items: center;
	gap: 14rpx;
	flex-wrap: wrap;
}

.store-row__name {
	font-size: 29rpx;
	font-weight: 600;
	color: #2a2a2e;
}

.store-row__status {
	font-size: 21rpx;
	font-weight: 500;
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	line-height: 1.3;
}

.store-row__status.is-done {
	background: #ecfdf5;
	color: #059669;
}

.store-row__status.is-todo {
	background: #f4f4f6;
	color: #8a8a92;
}

.store-row__addr {
	font-size: 23rpx;
	color: #5a5a62;
	line-height: 1.45;
}

.store-row__meta {
	font-size: 22rpx;
	color: #a5a5ad;
}

.store-row__btn {
	flex: none;
}

.visit-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20rpx;
	padding: 24rpx 0;
}

.visit-row + .visit-row {
	border-top: 1rpx solid #f2f2f5;
}

.visit-row__name {
	font-size: 27rpx;
	color: #2a2a2e;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.visit-row__time {
	flex: none;
	font-size: 23rpx;
	color: #8a8a92;
}
</style>

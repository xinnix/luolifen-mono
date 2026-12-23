<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-page-head">
				<text class="lf-h1">营销</text>
				<text class="lf-page-head__desc">
					{{ MOCK && mock ? "总部做好内容，小芬一键帮你改成各平台的版本" : "总部派发的内容，一键成稿帮你发各平台" }}
				</text>
			</view>

			<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
			<template v-if="MOCK && mock">
				<view class="lf-body mkt-body">
					<view class="lf-metrics">
						<view class="lf-metric">
							<text class="lf-metric__v">{{ mockStats.base + publishedCount }}</text>
							<text class="lf-metric__l">{{ mockStats.bl }}</text>
						</view>
						<view v-for="(r, i) in mockStats.rest" :key="i" class="lf-metric">
							<text class="lf-metric__v">{{ r[0] }}</text>
							<text class="lf-metric__l">{{ r[1] }}</text>
						</view>
					</view>

					<view class="lf-filters mkt-filters">
						<view
							v-for="f in mockFilters"
							:key="f.k"
							class="lf-filters__item"
							:class="{ 'is-on': demo.mktFilter === f.k }"
							@tap="demo.mktFilter = f.k"
						>
							{{ f.label }}
						</view>
					</view>

					<view v-for="it in mockItems" :key="it.id" class="mkt-card">
						<view class="mkt-card__meta">
							<text class="mkt-card__tag">总部内容</text>
							<text class="mkt-card__pack">{{ it.pack }}</text>
						</view>
						<text class="mkt-card__title">{{ it.title }}</text>
						<text class="mkt-card__from">{{ it.from }} · {{ it.pub }} 人已发</text>
						<view v-if="it.fixed" class="mkt-card__fixed">
							<ui-icon name="spark" :size="24" color="#6E47B0" />
							<text>{{ it.fixed }}</text>
						</view>
						<view class="plat-row">
							<view
								v-for="p in mockPlatforms"
								:key="p"
								class="plat"
								:class="{ 'is-done': mockPublishedLabel(it, p) }"
								@tap="openDraft(it, p)"
							>
								<text v-if="mockPublishedLabel(it, p)">已发 · {{ mockPublishedLabel(it, p) }}</text>
								<text v-else>{{ PLATFORMS[p]?.btn }}</text>
							</view>
						</view>
					</view>
					<view v-if="!mockItems.length" class="lf-empty">这个筛选下还没有内容</view>
				</view>
			</template>

			<!-- 产线：GET /api/staff/content 接真（M5-M1）；接口未上线时保留骨架与空/错态 -->
			<template v-else>
				<view class="lf-body mkt-body">
					<view v-if="loading && !items.length" class="lf-empty">正在加载内容…</view>
					<view v-else-if="error && !items.length" class="lf-card lf-card--flat state-card">
						<text class="state-card__title">营销内容暂不可用</text>
						<text class="state-card__text">{{ error }}</text>
						<view class="lf-btn is-ghost is-sm retry" @tap="reloadList">重新加载</view>
					</view>
					<template v-else>
						<!-- 统计三指标（契约 meta：dispatched/pending/published） -->
						<view class="lf-metrics">
							<view class="lf-metric">
								<text class="lf-metric__v">{{ stats.dispatched }}</text>
								<text class="lf-metric__l">派发内容</text>
							</view>
							<view class="lf-metric">
								<text class="lf-metric__v">{{ stats.pending }}</text>
								<text class="lf-metric__l">待发布</text>
							</view>
							<view class="lf-metric">
								<text class="lf-metric__v">{{ stats.published }}</text>
								<text class="lf-metric__l">已发布</text>
							</view>
						</view>

						<view class="lf-filters mkt-filters">
							<view
								v-for="f in filters"
								:key="f.k"
								class="lf-filters__item"
								:class="{ 'is-on': activeFilter === f.k }"
								@tap="switchFilter(f.k)"
							>
								{{ f.label }}
							</view>
						</view>

						<view v-for="it in items" :key="it.id" class="mkt-card">
							<view class="mkt-card__meta">
								<view class="mkt-card__tags">
									<text class="mkt-card__tag">总部内容</text>
									<text
										v-if="receiptLabel(it)"
										class="mkt-card__state"
										:class="{ 'is-pub': it.receiptStatus === 'PUBLISHED' }"
									>
										{{ receiptLabel(it) }}
									</text>
								</view>
								<text class="mkt-card__pack">{{ dispatchLabel(it) }}</text>
							</view>
							<text class="mkt-card__title">{{ it.title }}</text>
							<text v-if="it.brief" class="mkt-card__from">{{ it.brief }}</text>
							<view class="plat-row">
								<view
									v-for="p in platforms"
									:key="p"
									class="plat"
									:class="{ 'is-done': publishedTime(it, p) }"
									@tap="openDraft(it, p)"
								>
									<text v-if="publishedTime(it, p)">已发 · {{ publishedTime(it, p) }}</text>
									<text v-else>{{ MALL_CONTENT_PLATFORM_ACTIONS[p] }}</text>
								</view>
							</view>
						</view>
						<view v-if="!items.length" class="lf-empty">
							{{ activeFilter === "all" ? "总部暂无派发内容" : "这个筛选下还没有内容" }}
						</view>
						<view v-else-if="loadingMore" class="load-more">加载中…</view>
						<view v-else-if="!hasMore" class="load-more is-end">— 到底了 —</view>
					</template>
				</view>
			</template>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="marketing" />
			<ai-sheet v-model="sheetVisible" />
			<view v-if="generating" class="lf-loading">
				<view class="lf-loading__box">{{ generatingText }}</view>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref, shallowRef } from "vue";
import { onReachBottom } from "@dcloudio/uni-app";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { toast } from "/@/utils/feedback";
import {
	mallStaffContentList,
	MALL_CONTENT_PLATFORM_ACTIONS,
	MALL_RECEIPT_STATUS_LABELS,
	type MallContentPlatform,
	type MallStaffContentItem,
	type MallStaffContentMeta,
} from "/@/cool/service/mall";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { formatNewsTime } from "/@/utils/datetime";

const sheetVisible = ref(false);
const generating = ref(false);
const generatingText = ref("");
const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
		})
		.catch(() => undefined);
}

const demo = computed<any>(() => mock.value?.demo || { mktFilter: "all", role: "guide", published: {} });
const MKT = computed<any[]>(() => mock.value?.MKT || []);
const MKT_STATS = computed<any>(() => mock.value?.MKT_STATS || {});
const PLATFORMS = computed<any>(() => mock.value?.PLATFORMS || {});
const DOCK = computed<any>(() => mock.value?.DOCK || {});
const mockPlatforms = ["fx", "xhs", "dy"];
const mockFilters: { k: "all" | "todo" | "done"; label: string }[] = [
	{ k: "all", label: "全部" },
	{ k: "todo", label: "待发布" },
	{ k: "done", label: "已发布" },
];
const mockStats = computed<any>(() => MKT_STATS.value[demo.value.role] || { base: 0, bl: "", rest: [] });
const publishedCount = computed(() => Object.keys(demo.value.published || {}).length);
const mockItems = computed<any[]>(() =>
	MKT.value.filter((it) => {
		if (demo.value.mktFilter === "all") return true;
		const done = mockPlatforms.some((p) =>
			mock.value ? mock.value.isPublished(it.id, p, it.pre) : false
		);
		return demo.value.mktFilter === "done" ? done : !done;
	})
);
const dockPlaceholder = computed(() =>
	MOCK && mock.value ? DOCK.value[demo.value.role]?.marketing : "问小芬：帮我写一条朋友圈"
);

// ============================================
// 产线数据：营销内容列表（M5-M1 契约，GET /api/staff/content）
// ============================================
const PAGE_SIZE = 20;
type ContentFilter = "all" | "pending" | "published";
const filters: { k: ContentFilter; label: string }[] = [
	{ k: "all", label: "全部" },
	{ k: "pending", label: "待发布" },
	{ k: "published", label: "已发布" },
];
const platforms: MallContentPlatform[] = ["fx", "xhs", "dy"];

const items = ref<MallStaffContentItem[]>([]);
const stats = ref<MallStaffContentMeta>({ dispatched: 0, pending: 0, published: 0 });
const loading = ref(false);
const error = ref("");
const activeFilter = ref<ContentFilter>("all");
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

async function loadList() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	try {
		if (MOCK) {
			// 演示模式用 1204 数据，不请求内容接口
			return;
		}
		const res = await mallStaffContentList(activeFilter.value, 1, PAGE_SIZE);
		if (seq !== requestSeq) return;
		items.value = res.items;
		stats.value = res.meta;
		total.value = res.total;
		lastPageCount.value = res.items.length;
		page.value = 1;
		moreLocked.value = false;
	} catch (err: any) {
		if (seq === requestSeq) {
			error.value = staffServiceErrorMessage(err);
			items.value = [];
			total.value = 0;
			stats.value = { dispatched: 0, pending: 0, published: 0 };
		}
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

function reloadList() {
	void loadList();
}

async function loadMoreList() {
	if (MOCK) return;
	if (!hasMore.value || loadingMore.value || loading.value || error.value) return;
	const filterAtStart = activeFilter.value;
	loadingMore.value = true;
	try {
		const next = page.value + 1;
		const res = await mallStaffContentList(filterAtStart, next, PAGE_SIZE);
		// 等待期间切了筛选：本次追加作废
		if (activeFilter.value !== filterAtStart) return;
		const known = new Set(items.value.map((i) => i.id));
		const fresh = res.items.filter((i) => !known.has(i.id));
		// 追加去重后一无所获：后端不识别分页，锁住加载更多
		if (!fresh.length && res.items.length) {
			moreLocked.value = true;
			return;
		}
		items.value = [...items.value, ...fresh];
		total.value = res.total || total.value;
		stats.value = res.meta;
		lastPageCount.value = res.items.length;
		page.value = next;
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		loadingMore.value = false;
	}
}

function switchFilter(f: ContentFilter) {
	if (activeFilter.value === f) return;
	activeFilter.value = f;
	void loadList();
}

onReachBottom(() => {
	void loadMoreList();
});

useStaffBadgeRefresh(loadList);

/** MOCK 分支：演示发布标记（1204 demo store） */
function mockPublishedLabel(it: any, p: string) {
	if (!mock.value) return "";
	const v = mock.value.isPublished(it.id, p, it.pre);
	if (!v) return "";
	return v === true ? "刚刚" : String(v);
}

/** 回执状态 pill：仅已成稿/已发布展示（已派达是默认态，不占版面） */
function receiptLabel(it: MallStaffContentItem) {
	if (it.receiptStatus === "REMIXED" || it.receiptStatus === "PUBLISHED") {
		return MALL_RECEIPT_STATUS_LABELS[it.receiptStatus] || "";
	}
	return "";
}

function dispatchLabel(it: MallStaffContentItem) {
	const t = formatNewsTime(it.dispatchedAt);
	return t ? t + " 派发" : "";
}

function publishedTime(it: MallStaffContentItem, p: MallContentPlatform) {
	if (!it.publishedPlatforms.includes(p)) return "";
	// 发布时间缺失就只标「已发」，不拿派发时间冒充发布时间
	return it.publishedAt ? formatNewsTime(it.publishedAt) || "已发" : "已发";
}

function openDraft(it: MallStaffContentItem, p: MallContentPlatform) {
	if (MOCK && mock.value) {
		const done = mock.value.isPublished(it.id, p, it.pre);
		if (!done) {
			generatingText.value = "小芬正在写" + (PLATFORMS.value[p]?.label || "内容") + "…";
			generating.value = true;
			setTimeout(() => {
				generating.value = false;
				uni.navigateTo({ url: "/pages/marketing/draft-demo?id=" + it.id + "&plat=" + p });
			}, 900);
			return;
		}
		uni.navigateTo({ url: "/pages/marketing/draft-demo?id=" + it.id + "&plat=" + p });
		return;
	}
	uni.navigateTo({
		url: `/pages/marketing/draft?id=${encodeURIComponent(it.id)}&plat=${p}`,
	});
}
</script>

<style lang="scss" scoped>
.mkt-body {
	padding-top: 8rpx;
}

.mkt-filters {
	margin-top: 26rpx;
}

.mkt-card {
	background: #fff;
	border-radius: 40rpx;
	padding: 32rpx;
	border: 1rpx solid #e6e6ec;
	margin-bottom: 23rpx;
}

.mkt-card__meta {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
	margin-bottom: 14rpx;
}

.mkt-card__tag {
	background: #efe8f7;
	color: #6e47b0;
	padding: 5rpx 14rpx;
	border-radius: 999rpx;
	font-size: 20rpx;
	font-weight: 500;
	line-height: 1.2;
}

.mkt-card__tags {
	display: flex;
	align-items: center;
	gap: 10rpx;
	min-width: 0;
}

.mkt-card__state {
	padding: 5rpx 14rpx;
	border-radius: 999rpx;
	font-size: 20rpx;
	font-weight: 500;
	line-height: 1.2;
	background: #f0f0f4;
	color: #5c5c64;
}

.mkt-card__state.is-pub {
	background: #e8edc8;
	color: #4a5530;
}

.mkt-card__pack {
	font-size: 21rpx;
	color: #8a8a92;
	white-space: nowrap;
	flex: none;
}

.mkt-card__title {
	display: block;
	font-size: 31rpx;
	font-weight: 500;
	line-height: 1.35;
}

.mkt-card__from {
	display: block;
	margin-top: 9rpx;
	font-size: 22rpx;
	color: #8a8a92;
}

.mkt-card__fixed {
	display: flex;
	align-items: flex-start;
	gap: 8rpx;
	margin-top: 16rpx;
	padding: 14rpx 18rpx;
	border-radius: 22rpx;
	background: #efe8f7;
	font-size: 21rpx;
	line-height: 1.45;
	color: #6e47b0;
}

.plat-row {
	display: flex;
	flex-wrap: wrap;
	gap: 14rpx;
	margin-top: 22rpx;
}

.plat {
	padding: 16rpx 24rpx;
	border-radius: 999rpx;
	border: 1rpx solid #e6e6ec;
	background: #fff;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
	color: #2a2a2e;
}

.plat.is-done {
	background: #e8edc8;
	border-color: transparent;
	color: #4a5530;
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

<template>
	<cl-page background-color="#F6F5F8" status-bar-background="#F6F5F8">
		<view class="lf-page">
			<experience-bar />
			<view class="lf-page-head">
				<view class="lf-page-head__row">
					<view>
						<text class="lf-h1">资讯</text>
						<text class="lf-page-head__desc">
							{{ MOCK && mock ? "总部精选的美业资讯，小芬先帮你读" : "总部资讯与经营参考" }}
						</text>
					</view>
					<text v-if="MOCK && mock" class="lf-page-head__action" @tap="readAll">全部已读</text>
					<text v-else-if="unread > 0" class="lf-page-head__action" @tap="readAllProd">全部已读</text>
				</view>
			</view>

			<!-- 1204 演示层：VITE_STAFF_MOCK=1 才动态加载 /@/mock/* -->
			<template v-if="MOCK && mock">
				<view class="lf-body news-body">
					<view class="brief">
						<view class="brief__head">
							<view class="brief__spark"><ui-icon name="spark" :size="28" color="#2A2A2E" /></view>
							<text class="brief__title">小芬简报</text>
							<text class="brief__unread">{{ unread }} 条还没看</text>
						</view>
						<text class="brief__text">最值得看的是《{{ top.title }}》。{{ top.ai }}</text>
						<view class="lf-btn is-sm" @tap="openNews(top.id)">看这一条</view>
					</view>

					<view class="cats">
						<view class="cat" :class="{ 'is-on': demo.newsCat === 'all' }" @tap="demo.newsCat = 'all'">全部</view>
						<view
							v-for="(name, key) in NEWS_CATS"
							:key="key"
							class="cat"
							:class="{ 'is-on': demo.newsCat === key }"
							@tap="demo.newsCat = key"
						>
							{{ name }}
						</view>
					</view>

					<view v-for="n in list" :key="n.id" class="news" @tap="openNews(n.id)">
						<view class="news__top">
							<view class="news__dot" :class="{ 'is-read': isRead(n.id, n.fresh) }"></view>
							<text class="news__lab">{{ NEWS_CATS[n.cat] }}{{ n.top ? " · 总部推荐" : "" }}</text>
						</view>
						<text class="news__title">{{ n.title }}</text>
						<view class="news__ai">
							<ui-icon name="spark" :size="24" color="#B7C85A" />
							<text>{{ n.ai }}</text>
						</view>
						<text class="news__foot">{{ n.from }} · {{ n.reads }} 人看过 · {{ n.comments.length }} 条留言</text>
					</view>
					<view v-if="!list.length" class="lf-empty">这个分类下还没有资讯</view>
				</view>
			</template>

			<!-- 产线：GET /api/staff/info 接真（M5-N1）；接口未上线时保留骨架与空/错态 -->
			<template v-else>
				<view class="lf-body news-body">
					<view v-if="loading && !items.length" class="lf-empty">正在加载资讯…</view>
					<view v-else-if="error && !items.length" class="lf-card lf-card--flat state-card">
						<text class="state-card__title">资讯暂不可用</text>
						<text class="state-card__text">{{ error }}</text>
						<view class="lf-btn is-ghost is-sm retry" @tap="reloadNews">重新加载</view>
					</view>
					<template v-else>
						<view v-if="catTop" class="brief">
							<view class="brief__head">
								<view class="brief__spark"><ui-icon name="spark" :size="28" color="#2A2A2E" /></view>
								<text class="brief__title">小芬简报</text>
								<text v-if="unread > 0" class="brief__unread">{{ unread }} 条还没看</text>
							</view>
							<text class="brief__text">{{ briefText }}</text>
							<view class="lf-btn is-sm" @tap="openNews(catTop.id)">看这一条</view>
						</view>

						<view v-if="catOptions.length" class="cats">
							<view class="cat" :class="{ 'is-on': activeCat === 'all' }" @tap="switchCat('all')">全部</view>
							<view
								v-for="c in catOptions"
								:key="c"
								class="cat"
								:class="{ 'is-on': activeCat === c }"
								@tap="switchCat(c)"
							>
								{{ c }}
							</view>
						</view>

						<view v-for="n in items" :key="n.id" class="news" @tap="openNews(n.id)">
							<view class="news__top">
								<view class="news__dot" :class="{ 'is-read': !n.unread }"></view>
								<text class="news__lab">{{ newsLabel(n) }}</text>
							</view>
							<text class="news__title">{{ n.title }}</text>
							<view v-if="n.aiOneLine || n.summary" class="news__ai">
								<ui-icon name="spark" :size="24" color="#B7C85A" />
								<text>{{ n.aiOneLine || n.summary }}</text>
							</view>
							<text class="news__foot">{{ newsFoot(n) }}</text>
						</view>

						<view v-if="!items.length" class="lf-empty">
							{{ activeCat === "all" ? "总部资讯即将发布" : "这个分类下还没有资讯" }}
						</view>
						<view v-else-if="loadingMore" class="load-more">加载中…</view>
						<view v-else-if="!hasMore" class="load-more is-end">— 到底了 —</view>
					</template>
				</view>
			</template>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="news" />
			<ai-sheet v-model="sheetVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref, shallowRef } from "vue";
import { onReachBottom } from "@dcloudio/uni-app";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { newsBadge, refreshNewsBadge } from "/@/state/news-badge";
import {
	mallStaffInfoList,
	mallStaffInfoReadAll,
	type MallStaffInfoItem,
} from "/@/cool/service/mall";
import { toast } from "/@/utils/feedback";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { formatNewsTime } from "/@/utils/datetime";

const sheetVisible = ref(false);
const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
		})
		.catch(() => undefined);
}

const demo = computed<any>(() => mock.value?.demo || { role: "guide", newsCat: "all", readNews: {} });
const NEWS = computed<any[]>(() => mock.value?.NEWS || []);
const NEWS_CATS = computed<any>(() => mock.value?.NEWS_CATS || {});
const DOCK = computed<any>(() => mock.value?.DOCK || {});
const top = computed<any>(() => NEWS.value[0] || { id: "", title: "", ai: "" });
const unread = computed(() => (MOCK && mock.value ? mock.value.unreadNewsCount() : newsBadge.value));
const list = computed<any[]>(() =>
	NEWS.value.filter((n) => demo.value.newsCat === "all" || n.cat === demo.value.newsCat)
);
const dockPlaceholder = computed(() =>
	MOCK && mock.value ? DOCK.value[demo.value.role]?.news : "问小芬：今天有什么新资讯？"
);

// ============================================
// 产线数据：资讯列表（M5-N1 契约替身）
// ============================================
const PAGE_SIZE = 20;
// 分类 chips 建议序（方案 §5.3 datalist），其余分类按出现顺序缀在后面
const CAT_ORDER = ["公司动态", "产品知识", "销售技巧", "行业动态", "平台规则"];

const items = ref<MallStaffInfoItem[]>([]);
const loading = ref(false);
const error = ref("");
const activeCat = ref("all");
const serverCategories = ref<string[]>([]);
const seenCategories = ref<string[]>([]);
const page = ref(1);
const total = ref(0);
const lastPageCount = ref(0);
const loadingMore = ref(false);
const readAllBusy = ref(false);
/** 后端不识别分页导致整页重复时的止损位。 */
const moreLocked = ref(false);
let requestSeq = 0;

const catTop = computed<MallStaffInfoItem | null>(
	() => items.value.find((n) => n.isPinned) || items.value[0] || null
);
const briefText = computed(() => {
	const t = catTop.value;
	if (!t) return "";
	const ai = t.aiOneLine || t.summary;
	return ai ? `最值得看的是《${t.title}》。${ai}` : `最值得看的是《${t.title}》`;
});
const catOptions = computed<string[]>(() => {
	const source = serverCategories.value.length ? serverCategories.value : seenCategories.value;
	const head = CAT_ORDER.filter((c) => source.includes(c));
	const rest = source.filter((c) => !CAT_ORDER.includes(c));
	return [...head, ...rest];
});
const hasMore = computed(() => {
	if (!items.value.length || moreLocked.value) return false;
	if (total.value > items.value.length) return true;
	// total 未知时按「整页拉满」启发式判断
	return lastPageCount.value >= PAGE_SIZE;
});

function catParam() {
	return activeCat.value === "all" ? "" : activeCat.value;
}

function mergeCategories(serverCats: string[], pageItems: MallStaffInfoItem[]) {
	if (serverCats.length) {
		serverCategories.value = serverCats;
	}
	const known = new Set([...serverCategories.value, ...seenCategories.value]);
	for (const it of pageItems) {
		if (it.category && !known.has(it.category)) {
			known.add(it.category);
			seenCategories.value = [...seenCategories.value, it.category];
		}
	}
}

async function loadNews() {
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	try {
		if (MOCK) {
			// 演示模式用 1204 数据，不请求资讯接口
			return;
		}
		const res = await mallStaffInfoList(catParam(), 1, PAGE_SIZE);
		if (seq !== requestSeq) return;
		items.value = res.items;
		total.value = res.total;
		lastPageCount.value = res.items.length;
		page.value = 1;
		moreLocked.value = false;
		mergeCategories(res.categories, res.items);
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

function reloadNews() {
	void loadNews();
}

async function loadMoreNews() {
	if (MOCK) return;
	if (!hasMore.value || loadingMore.value || loading.value || error.value) return;
	const catAtStart = catParam();
	loadingMore.value = true;
	try {
		const next = page.value + 1;
		const res = await mallStaffInfoList(catAtStart, next, PAGE_SIZE);
		// 等待期间切了分类：本次追加作废
		if (catParam() !== catAtStart) return;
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
		mergeCategories(res.categories, res.items);
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		loadingMore.value = false;
	}
}

function switchCat(cat: string) {
	if (activeCat.value === cat) return;
	activeCat.value = cat;
	void loadNews();
}

async function readAllProd() {
	if (readAllBusy.value) return;
	readAllBusy.value = true;
	try {
		await mallStaffInfoReadAll();
		writeToast("已全部标为已读");
		await Promise.all([loadNews(), refreshNewsBadge()]);
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		readAllBusy.value = false;
	}
}

function newsLabel(n: MallStaffInfoItem) {
	return [n.category, n.isPinned ? "总部推荐" : ""].filter(Boolean).join(" · ");
}

function newsFoot(n: MallStaffInfoItem) {
	return [
		formatNewsTime(n.publishedAt),
		`${n.viewCount} 人看过`,
		`${n.commentsCount} 条留言`,
	]
		.filter(Boolean)
		.join(" · ");
}

function openNews(id: string) {
	if (!id) return;
	if (MOCK && mock.value) {
		// 演示详情页独立路由
		uni.navigateTo({ url: "/pages/news/detail-demo?id=" + encodeURIComponent(id) });
		return;
	}
	uni.navigateTo({ url: "/pages/news/detail?id=" + encodeURIComponent(id) });
}

onReachBottom(() => {
	void loadMoreNews();
});

useStaffBadgeRefresh(loadNews);

function isRead(id: string, fresh?: boolean) {
	return mock.value ? mock.value.isRead(id, fresh) : true;
}

function readAll() {
	if (!mock.value) return;
	NEWS.value.forEach((n) => {
		demo.value.readNews[n.id] = true;
	});
	toast("已全部标为已读");
}
</script>

<style lang="scss" scoped>
.news-body {
	padding-top: 8rpx;
}

.brief {
	background: #fff;
	border-radius: 40rpx;
	padding: 32rpx;
	border: 1rpx solid #e6e6ec;
	margin-bottom: 24rpx;
}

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
	font-size: 27rpx;
	font-weight: 500;
}

.brief__unread {
	margin-left: auto;
	font-size: 21rpx;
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
	margin-bottom: 22rpx;
}

.cats {
	display: flex;
	flex-wrap: wrap;
	gap: 14rpx;
	margin: 4rpx 0 24rpx;
}

.cat {
	padding: 14rpx 23rpx;
	border-radius: 999rpx;
	border: 1rpx solid #e6e6ec;
	background: #fff;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
	color: #5c5c64;
}

.cat.is-on {
	background: #1c1c22;
	color: #fff;
	border-color: transparent;
}

.news {
	background: #fff;
	border-radius: 35rpx;
	padding: 27rpx;
	border: 1rpx solid #e6e6ec;
	margin-bottom: 20rpx;
}

.news__top {
	display: flex;
	align-items: center;
	gap: 12rpx;
	margin-bottom: 11rpx;
}

.news__dot {
	width: 13rpx;
	height: 13rpx;
	border-radius: 50%;
	background: #6e47b0;
	flex: none;
}

.news__dot.is-read {
	background: #d8d8de;
}

.news__lab {
	font-size: 21rpx;
	color: #8a8a92;
}

.news__title {
	display: block;
	font-size: 29rpx;
	font-weight: 500;
	line-height: 1.4;
}

.news__ai {
	display: flex;
	align-items: flex-start;
	gap: 9rpx;
	margin-top: 14rpx;
	font-size: 23rpx;
	line-height: 1.5;
	color: #5c5c64;
}

.news__foot {
	display: block;
	margin-top: 13rpx;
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

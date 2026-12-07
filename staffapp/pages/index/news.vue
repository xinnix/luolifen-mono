<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-page-head">
				<view class="lf-page-head__row">
					<view>
						<text class="lf-h1">资讯</text>
						<text class="lf-page-head__desc">
							{{ MOCK ? "总部精选的美业资讯，小芬先帮你读" : "总部精选资讯将在后续版本开放" }}
						</text>
					</view>
					<text v-if="MOCK && mock" class="lf-page-head__action" @tap="readAll">全部已读</text>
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

			<!-- 产线占位：M5 内容，不放演示数据 -->
			<template v-else>
				<view class="lf-body news-body">
					<Soon desc="总部资讯、AI 摘要与留言将在 M5 开放。" icon="news" />
				</view>
			</template>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="news" />
			<ai-sheet v-model="sheetVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref, shallowRef } from "vue";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import Soon from "/@/components/soon.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import { useStaffBadgeRefresh } from "/@/hooks/staff-badge";
import { toast } from "/@/utils/feedback";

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
const unread = computed(() => (mock.value ? mock.value.unreadNewsCount() : 0));
const list = computed<any[]>(() =>
	NEWS.value.filter((n) => demo.value.newsCat === "all" || n.cat === demo.value.newsCat)
);
const dockPlaceholder = computed(() =>
	MOCK && mock.value ? DOCK.value[demo.value.role]?.news : "问小芬：今天有什么新资讯？"
);

useStaffBadgeRefresh();

function isRead(id: string, fresh?: boolean) {
	return mock.value ? mock.value.isRead(id, fresh) : true;
}

function openNews(id: string) {
	// 演示详情页独立路由；产线的 /pages/news/detail 是「即将上线」占位。
	uni.navigateTo({ url: "/pages/news/detail-demo?id=" + encodeURIComponent(id) });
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
</style>

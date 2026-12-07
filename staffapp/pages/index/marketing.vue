<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-page-head">
				<text class="lf-h1">营销</text>
				<text class="lf-page-head__desc">总部做好内容，小芬一键帮你改成各平台的版本</text>
			</view>

			<view class="lf-body mkt-body">
				<!-- 数据 -->
				<view class="lf-metrics">
					<view class="lf-metric">
						<text class="lf-metric__v">{{ stats.base + publishedCount }}</text>
						<text class="lf-metric__l">{{ stats.bl }}</text>
					</view>
					<view v-for="(r, i) in stats.rest" :key="i" class="lf-metric">
						<text class="lf-metric__v">{{ r[0] }}</text>
						<text class="lf-metric__l">{{ r[1] }}</text>
					</view>
				</view>

				<!-- 筛选 -->
				<view class="lf-filters mkt-filters">
					<view
						v-for="f in filters"
						:key="f.k"
						class="lf-filters__item"
						:class="{ 'is-on': demo.mktFilter === f.k }"
						@tap="demo.mktFilter = f.k"
					>
						{{ f.label }}
					</view>
				</view>

				<!-- 内容列表 -->
				<view v-for="it in items" :key="it.id" class="mkt-card">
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
							v-for="p in platforms"
							:key="p"
							class="plat"
							:class="{ 'is-done': publishedLabel(it, p) }"
							@tap="onPlatform(it, p)"
						>
							<text v-if="publishedLabel(it, p)">
								已发 · {{ publishedLabel(it, p) }}
							</text>
							<text v-else>{{ PLATFORMS[p].btn }}</text>
						</view>
					</view>
				</view>

				<view v-if="items.length === 0" class="lf-empty">这个筛选下还没有内容</view>
			</view>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="marketing" />
			<ai-sheet v-model="sheetVisible" />

			<!-- 生成中 -->
			<view v-if="generating" class="lf-loading">
				<view class="lf-loading__box">{{ generatingText }}</view>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { DOCK, MKT, MKT_STATS, PLATFORMS } from "/@/mock/staff";
import { demo, isPublished, roleData } from "/@/mock/store";

const sheetVisible = ref(false);
const generating = ref(false);
const generatingText = ref("");

const platforms = ["fx", "xhs", "dy"];
const filters: { k: "all" | "todo" | "done"; label: string }[] = [
	{ k: "all", label: "全部" },
	{ k: "todo", label: "待发布" },
	{ k: "done", label: "已发布" },
];

const stats = computed(() => MKT_STATS[demo.role]);
const dockPlaceholder = computed(() => DOCK[demo.role].marketing);

const publishedCount = computed(() => Object.keys(demo.published).length);

const items = computed(() =>
	MKT.filter((it) => {
		if (demo.mktFilter === "all") return true;
		const done = platforms.some((p) => isPublished(it.id, p, it.pre));
		return demo.mktFilter === "done" ? done : !done;
	}),
);

function publishedLabel(it: (typeof MKT)[number], p: string) {
	const v = isPublished(it.id, p, it.pre);
	if (!v) return "";
	return v === true ? "刚刚" : String(v);
}

function onPlatform(it: (typeof MKT)[number], p: string) {
	const done = publishedLabel(it, p);
	if (done) {
		openDraft(it.id, p);
		return;
	}

	generatingText.value = "小芬正在写" + PLATFORMS[p].label + "…";
	generating.value = true;
	setTimeout(() => {
		generating.value = false;
		openDraft(it.id, p);
	}, 900);
}

function openDraft(id: string, plat: string) {
	uni.navigateTo({ url: "/pages/marketing/draft?id=" + id + "&plat=" + plat });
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

.mkt-card__pack {
	font-size: 21rpx;
	color: #8a8a92;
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
</style>

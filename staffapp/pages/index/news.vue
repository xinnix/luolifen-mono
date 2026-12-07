<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-page-head">
				<view class="lf-page-head__row">
					<view>
						<text class="lf-h1">资讯</text>
						<text class="lf-page-head__desc">总部精选的美业资讯，小芬先帮你读</text>
					</view>
					<text class="lf-page-head__action" @tap="readAll">全部已读</text>
				</view>
			</view>

			<view class="lf-body news-body">
				<!-- 小芬简报 -->
				<view class="brief">
					<view class="brief__head">
						<view class="brief__spark">
							<ui-icon name="spark" :size="28" color="#2A2A2E" />
						</view>
						<text class="brief__title">小芬简报</text>
						<text class="brief__unread">{{ unread }} 条还没看</text>
					</view>
					<text class="brief__text">
						最值得看的是《{{ top.title }}》。{{ top.ai }}
					</text>
					<view class="lf-btn is-sm" @tap="openNews(top.id)">看这一条</view>
				</view>

				<!-- 分类 -->
				<view class="cats">
					<view
						class="cat"
						:class="{ 'is-on': demo.newsCat === 'all' }"
						@tap="demo.newsCat = 'all'"
					>
						全部
					</view>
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

				<!-- 列表 -->
				<view v-for="n in list" :key="n.id" class="news" @tap="openNews(n.id)">
					<view class="news__top">
						<view class="news__dot" :class="{ 'is-read': isRead(n.id, n.fresh) }"></view>
						<text class="news__lab">
							{{ NEWS_CATS[n.cat] }}{{ n.top ? " · 总部推荐" : "" }}
						</text>
					</view>
					<text class="news__title">{{ n.title }}</text>
					<view class="news__ai">
						<ui-icon name="spark" :size="24" color="#B7C85A" />
						<text>{{ n.ai }}</text>
					</view>
					<text class="news__foot">
						{{ n.from }} · {{ n.reads }} 人看过 · {{ n.comments.length }} 条留言
					</text>
				</view>

				<view v-if="list.length === 0" class="lf-empty">这个分类下还没有资讯</view>
			</view>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="news" />
			<ai-sheet v-model="sheetVisible" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "./components/tabbar.vue";
import { DOCK, NEWS, NEWS_CATS } from "/@/mock/staff";
import { demo, isRead, toast, unreadNewsCount } from "/@/mock/store";

const sheetVisible = ref(false);

const top = NEWS[0];
const unread = computed(() => unreadNewsCount());
const dockPlaceholder = computed(() => DOCK[demo.role].news);
const list = computed(() =>
	NEWS.filter((n) => demo.newsCat === "all" || n.cat === demo.newsCat),
);

function openNews(id: string) {
	uni.navigateTo({ url: "/pages/news/detail?id=" + id });
}

function readAll() {
	NEWS.forEach((n) => {
		demo.readNews[n.id] = true;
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

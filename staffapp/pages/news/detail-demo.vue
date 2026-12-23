<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page" v-if="MOCK">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ NEWS_CATS[news.cat] || "资讯" }}</text>
					<text class="lf-nav__sub">
						{{ news.source }} · {{ news.from }} · {{ news.reads }} 人看过
					</text>
				</view>
			</view>

			<view class="lf-body news-detail">
				<text class="title">{{ news.title }}</text>

				<!-- 小芬总结 -->
				<view class="hl">
					<view class="hl__head">
						<view class="hl__spark">
							<ui-icon name="spark" :size="26" color="#2A2A2E" />
						</view>
						<text class="hl__title">小芬总结的 3 个要点</text>
					</view>
					<view class="hl__list">
						<view v-for="(p, i) in news.points" :key="i" class="hl__item">
							<view class="hl__n">{{ i + 1 }}</view>
							<text class="hl__text">{{ p }}</text>
						</view>
					</view>
				</view>

				<!-- 和你有关 -->
				<view class="related">
					<text class="related__lab">和你有关</text>
					<text class="related__text">{{ news.takeaway }}</text>
				</view>

				<!-- 原文摘要 -->
				<view class="lf-sec">
					<text class="lf-sec__title sec-title">原文摘要</text>
				</view>
				<view class="lf-card">
					<text class="summary-text">{{ news.body[0] }}</text>
				</view>

				<!-- 留言 -->
				<view class="lf-sec">
					<text class="lf-sec__title sec-title">留言</text>
				</view>
				<view v-for="(c, i) in news.comments" :key="i" class="comment">
					<view
						class="lf-ava comment__ava"
						:style="{
							background: c.hq ? '#E8EDC8' : i ? '#F7F2FB' : '#F0F0F4',
							color: c.hq ? '#4A5530' : '#6E47B0',
						}"
					>
						{{ c.name.slice(0, 1) }}
					</view>
					<view class="comment__main">
						<view class="comment__head">
							<text class="comment__name">{{ c.name }}</text>
							<text class="comment__who">
								{{ (c.role || "") + (c.store ? " · " + c.store : "") + " · " + c.time }}
							</text>
						</view>
						<text class="comment__text">{{ c.text }}</text>
						<text class="comment__like">有帮助 {{ c.likes }}</text>
					</view>
				</view>

				<view class="cmt-box">
					<input
						v-model="comment"
						class="cmt-input"
						placeholder="看完也可以留言"
						placeholder-class="cmt-input__ph"
						confirm-type="send"
						@confirm="sendComment"
					/>
					<view class="lf-btn is-sm" @tap="sendComment">发送</view>
				</view>

				<text class="disclaimer">小芬的总结由 AI 生成，仅供参考，以原文为准</text>
			</view>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="news" />
			<ai-sheet v-model="sheetVisible" />
		</view>

		<view v-else class="lf-page">
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack"><ui-icon name="back" :size="40" color="#2A2A2E" /></view>
				<view class="lf-nav__main"><text class="lf-nav__title">资讯详情</text></view>
			</view>
			<view class="lf-body">
				<Soon desc="总部资讯、AI 摘要与留言将在 M5 开放。" icon="news" />
			</view>
			<tabbar current="news" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import AiDock from "/@/components/ai-dock.vue";
import AiSheet from "/@/components/ai-sheet.vue";
import Soon from "/@/components/soon.vue";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";
import { MOCK } from "/@/config/mock";
import { DOCK, NEWS, NEWS_CATS } from "/@/mock/staff";
import { demo, toast } from "/@/mock/store";

const newsId = ref("n1");
const sheetVisible = ref(false);
const comment = ref("");

const news = computed(() => NEWS.find((n) => n.id === newsId.value) || NEWS[0]);

const dockPlaceholder = computed(() => {
	if (demo.role === "guide") return "问小芬：帮我总结一下检测报告那条";
	return DOCK[demo.role].news;
});

function onLoad(options: any) {
	if (options?.id) {
		newsId.value = options.id;
	}
	demo.readNews[newsId.value] = true;
}

function goBack() {
	uni.navigateBack({
		fail: () => {
			uni.reLaunch({ url: "/pages/index/news" });
		},
	});
}

function sendComment() {
	if (!comment.value.trim()) {
		toast("写点什么再发送");
		return;
	}
	comment.value = "";
	toast("演示：留言已记录");
}
</script>

<style lang="scss" scoped>
.news-detail {
	padding-top: 8rpx;
}

.title {
	display: block;
	font-family: $lf-serif;
	font-size: 44rpx;
	line-height: 1.4;
	margin: 8rpx 0 28rpx;
}

.hl {
	background: #fff;
	border-radius: 35rpx;
	padding: 28rpx;
	border: 1rpx solid #e6e6ec;
}

.hl__head {
	display: flex;
	align-items: center;
	gap: 14rpx;
}

.hl__spark {
	width: 42rpx;
	height: 42rpx;
	border-radius: 50%;
	background: #e8edc8;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.hl__title {
	font-size: 26rpx;
	font-weight: 500;
}

.hl__list {
	display: flex;
	flex-direction: column;
	gap: 18rpx;
	margin-top: 22rpx;
}

.hl__item {
	display: flex;
	align-items: flex-start;
	gap: 15rpx;
}

.hl__n {
	width: 34rpx;
	height: 34rpx;
	border-radius: 50%;
	background: #efe8f7;
	color: #6e47b0;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 20rpx;
	font-weight: 500;
	flex: none;
	margin-top: 3rpx;
}

.hl__text {
	flex: 1;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.55;
}

.related {
	margin-top: 22rpx;
	padding: 28rpx;
	border-radius: 35rpx;
	background: #fff;
	border: 1rpx solid #d2c2e8;
}

.related__lab {
	display: block;
	font-size: 23rpx;
	font-weight: 500;
	color: #6e47b0;
	margin-bottom: 10rpx;
}

.related__text {
	display: block;
	font-size: 26rpx;
	line-height: 1.6;
}

.sec-title {
	font-size: 30rpx;
}

.summary-text {
	display: block;
	font-size: 25rpx;
	line-height: 1.65;
	color: #5c5c64;
}

.comment {
	display: flex;
	gap: 18rpx;
	padding: 24rpx 0;
	border-bottom: 1rpx solid #e6e6ec;
}

.comment__ava {
	width: 68rpx;
	height: 68rpx;
	font-size: 26rpx;
	font-weight: 500;
}

.comment__main {
	flex: 1;
	min-width: 0;
}

.comment__head {
	display: flex;
	align-items: baseline;
	gap: 10rpx;
	flex-wrap: wrap;
}

.comment__name {
	font-size: 25rpx;
	font-weight: 500;
}

.comment__who {
	font-size: 20rpx;
	color: #8a8a92;
}

.comment__text {
	display: block;
	margin-top: 9rpx;
	font-size: 25rpx;
	line-height: 1.5;
}

.comment__like {
	display: block;
	margin-top: 10rpx;
	font-size: 20rpx;
	color: #8a8a92;
}

.cmt-box {
	display: flex;
	align-items: center;
	gap: 14rpx;
	margin-top: 24rpx;
}

.cmt-input {
	flex: 1;
	height: 80rpx;
	padding: 0 28rpx;
	border-radius: 999rpx;
	background: #fff;
	border: 1rpx solid #e6e6ec;
	font-size: 25rpx;
	box-sizing: border-box;
}

.cmt-input__ph {
	color: #a8a8b0;
}

.disclaimer {
	display: block;
	text-align: center;
	font-size: 20rpx;
	color: #8a8a92;
	margin-top: 26rpx;
}
</style>

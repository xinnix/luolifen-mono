<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ navTitle }}</text>
					<text class="lf-nav__sub">{{ navSub }}</text>
				</view>
			</view>

			<view class="lf-body news-detail">
				<view v-if="loading && !detail" class="lf-empty">正在加载资讯…</view>
				<view v-else-if="error" class="lf-card lf-card--flat state-card">
					<text class="state-card__title">资讯详情暂不可用</text>
					<text class="state-card__text">{{ error }}</text>
					<view class="lf-btn is-ghost is-sm retry" @tap="loadDetail">重新加载</view>
				</view>

				<template v-else-if="detail">
					<image
						v-if="detail.coverImage"
						class="cover"
						:src="detail.coverImage"
						mode="widthFix"
					/>
					<text class="title">{{ detail.title }}</text>
					<text v-if="detail.summary" class="summary">{{ detail.summary }}</text>

					<!-- 正文：Quill 富文本 HTML，mp-html 做标签解析与图片自适应 -->
					<view class="lf-card body-card">
						<mp-html
							v-if="detail.content"
							:content="detail.content"
							img-mode="widthFix"
						/>
						<text v-else class="body-fallback">{{ detail.summary || "正文暂未提供" }}</text>
					</view>

					<!-- 留言（N2 开放互动；N1 阶段为空数组，渲染空态占位） -->
					<view class="lf-sec"><text class="lf-sec__title sec-title">留言</text></view>
					<template v-if="detail.comments.length">
						<view v-for="(c, i) in detail.comments" :key="c.id || i" class="comment">
							<view
								class="lf-ava comment__ava"
								:style="{
									background: c.official ? '#E8EDC8' : '#F7F2FB',
									color: c.official ? '#4A5530' : '#6E47B0',
								}"
							>
								{{ c.name.slice(0, 1) }}
							</view>
							<view class="comment__main">
								<view class="comment__head">
									<text class="comment__name">{{ c.name }}</text>
									<text class="comment__who">
										{{ (c.role || "") + (c.store ? " · " + c.store : "") + (c.time ? " · " + c.time : "") }}
									</text>
								</view>
								<text class="comment__text">{{ c.text }}</text>
								<text class="comment__like">有帮助 {{ c.likes }}</text>
							</view>
						</view>
					</template>
					<view v-else class="lf-card lf-card--flat comment-empty">
						<text class="comment-empty__text">留言即将开放</text>
						<text class="comment-empty__sub">看完有想法？留言互动将在后续版本开放</text>
					</view>

					<!-- 免责条样式位：N2 上线 AI 总结（hasAiSummary）后显示 -->
					<text v-if="detail.hasAiSummary" class="disclaimer">
						小芬的总结由 AI 生成，仅供参考，以原文为准
					</text>
				</template>
			</view>

			<tabbar current="news" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";
import MpHtml from "/@/uni_modules/mp-html/components/mp-html/mp-html.vue";
import {
	mallStaffInfoDetail,
	mallStaffInfoRead,
	type MallStaffInfoDetail,
} from "/@/cool/service/mall";
import { refreshNewsBadge } from "/@/state/news-badge";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { formatNewsTime } from "/@/utils/datetime";

const newsId = ref("");
const detail = ref<MallStaffInfoDetail | null>(null);
const loading = ref(false);
const error = ref("");
let requestSeq = 0;

const navTitle = computed(() => detail.value?.category || "资讯详情");
const navSub = computed(() => {
	if (!detail.value) return "";
	return [
		detail.value.source,
		formatNewsTime(detail.value.publishedAt),
		`${detail.value.viewCount} 人看过`,
	]
		.filter(Boolean)
		.join(" · ");
});

onLoad((options: any) => {
	if (options?.id) {
		newsId.value = String(options.id);
	}
	void loadDetail();
});

async function loadDetail() {
	if (!newsId.value) {
		error.value = "缺少资讯编号，请从资讯页重新进入。";
		return;
	}
	const seq = ++requestSeq;
	loading.value = true;
	error.value = "";
	try {
		const data = await mallStaffInfoDetail(newsId.value);
		if (seq !== requestSeq) return;
		detail.value = data;
		// 进页标已读 + 刷新角标；失败不打扰阅读，返回列表角标由 onShow 兜底刷新
		mallStaffInfoRead(newsId.value)
			.then(() => refreshNewsBadge())
			.catch(() => undefined);
	} catch (err: any) {
		if (seq === requestSeq) {
			error.value = staffServiceErrorMessage(err);
			detail.value = null;
		}
	} finally {
		if (seq === requestSeq) loading.value = false;
	}
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/news" }),
	});
}
</script>

<style lang="scss" scoped>
.news-detail {
	padding-top: 8rpx;
}

.cover {
	width: 100%;
	border-radius: 35rpx;
	margin-bottom: 24rpx;
}

.title {
	display: block;
	font-family: $lf-serif;
	font-size: 44rpx;
	line-height: 1.4;
	margin: 8rpx 0 20rpx;
}

.summary {
	display: block;
	font-size: 25rpx;
	line-height: 1.6;
	color: #5c5c64;
	margin-bottom: 24rpx;
}

.body-card {
	padding: 30rpx;
	// mp-html 内容根节点（组件内部类 _root）：给富文本统一正文字号
	:deep(._root) {
		font-size: 27rpx;
		line-height: 1.7;
		color: #2a2a2e;
	}
}

.body-fallback {
	display: block;
	font-size: 25rpx;
	line-height: 1.65;
	color: #5c5c64;
}

.sec-title {
	font-size: 30rpx;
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

.comment-empty {
	padding: 44rpx 32rpx;
	text-align: center;
}

.comment-empty__text {
	display: block;
	font-size: 27rpx;
	font-weight: 500;
	margin-bottom: 10rpx;
}

.comment-empty__sub {
	display: block;
	font-size: 22rpx;
	color: #8a8a92;
}

.disclaimer {
	display: block;
	text-align: center;
	font-size: 20rpx;
	color: #8a8a92;
	margin-top: 26rpx;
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
</style>

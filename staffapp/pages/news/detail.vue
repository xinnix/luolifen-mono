<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page">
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

					<!-- AI 总结（M5-N2）：详情带缓存直出；否则自动调 summary 端点；
					     503/场景关闭降级「总结暂不可用，以原文为准」 -->
					<view class="lf-sec"><text class="lf-sec__title sec-title">小芬总结</text></view>
					<view v-if="summaryState === 'ready' && aiSummary" class="lf-card summary-card">
						<view v-for="(p, i) in aiSummary.points" :key="i" class="summary-point">
							<text class="summary-point__no">{{ i + 1 }}</text>
							<text class="summary-point__text">{{ p }}</text>
						</view>
						<view v-if="aiSummary.takeaway" class="summary-takeaway">
							<text class="summary-takeaway__tag">和你有关</text>
							<text class="summary-takeaway__text">{{ aiSummary.takeaway }}</text>
						</view>
						<text class="summary-card__disclaimer">
							小芬的总结由 AI 生成，仅供参考，以原文为准
						</text>
					</view>
					<view v-else-if="summaryState === 'loading'" class="lf-card summary-card summary-card--pending">
						<view class="summary-pending">
							<view class="summary-pending__spark">
								<ui-icon name="spark" :size="28" color="#6E47B0" />
							</view>
							<text class="summary-pending__text">小芬正在总结…</text>
						</view>
					</view>
					<view v-else-if="summaryState === 'unavailable'" class="lf-card summary-card summary-card--off">
						<text class="summary-off">总结暂不可用，以原文为准</text>
					</view>

					<!-- 留言（M5-N2）：详情 comments 渲染 + 发留言 + 点赞开关 -->
					<view class="lf-sec">
						<text class="lf-sec__title sec-title">
							留言{{ detail.comments.length ? `（${detail.comments.length}）` : "" }}
						</text>
					</view>
					<template v-if="detail.comments.length">
						<view v-for="(c, i) in detail.comments" :key="c.id || i" class="comment">
							<view
								class="lf-ava comment__ava"
								:class="{ 'is-official': c.official }"
							>
								{{ displayName(c).slice(0, 1) }}
							</view>
							<view class="comment__main">
								<view class="comment__head">
									<text class="comment__name">{{ displayName(c) }}</text>
									<text v-if="c.official" class="comment__badge">官方</text>
									<text class="comment__who">{{ commentWho(c) }}</text>
								</view>
								<text class="comment__text">{{ c.text }}</text>
								<view
									class="comment__like"
									:class="{ 'is-on': c.myLiked }"
									@tap="toggleLike(c)"
								>
									<text class="comment__like-icon">{{ c.myLiked ? "♥" : "♡" }}</text>
									<text class="comment__like-label">有帮助{{ c.likes ? ` ${c.likes}` : "" }}</text>
								</view>
							</view>
						</view>
					</template>
					<view v-else class="lf-card lf-card--flat comment-empty">
						<text class="comment-empty__text">还没有留言</text>
						<text class="comment-empty__sub">看完有想法？来抢第一条留言</text>
					</view>

					<!-- 发留言：422 违禁词后端 message 直显 -->
					<view class="lf-card comment-post">
						<input
							v-model="commentText"
							class="comment-post__input"
							placeholder="看完有想法？说两句…"
							placeholder-class="comment-post__ph"
							:maxlength="500"
							confirm-type="send"
							:disabled="commentBusy"
							@input="commentError = ''"
							@confirm="submitComment"
						/>
						<view
							class="comment-post__btn"
							:class="{ 'is-busy': commentBusy }"
							@tap="submitComment"
						>
							{{ commentBusy ? "发送中…" : "发送" }}
						</view>
						<text v-if="commentError" class="comment-post__err">{{ commentError }}</text>
					</view>
				</template>
			</view>

			<tabbar current="news" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
import { computed, ref } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";
import MpHtml from "/@/uni_modules/mp-html/components/mp-html/mp-html.vue";
import {
	mallStaffInfoComment,
	mallStaffInfoDetail,
	mallStaffInfoRead,
	mallStaffInfoSummary,
	mallStaffCommentLike,
	type MallStaffInfoAiSummary,
	type MallStaffInfoComment,
	type MallStaffInfoDetail,
} from "/@/cool/service/mall";
import { refreshNewsBadge } from "/@/state/news-badge";
import { toast } from "/@/utils/feedback";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";
import { formatNewsTime } from "/@/utils/datetime";

const newsId = ref("");
const detail = ref<MallStaffInfoDetail | null>(null);
const loading = ref(false);
const error = ref("");
let requestSeq = 0;

// ============================================
// AI 总结（M5-N2）：aiSummary 为 null 时自动调 summary 端点
// ============================================
type SummaryState = "idle" | "loading" | "ready" | "unavailable";
const aiSummary = ref<MallStaffInfoAiSummary | null>(null);
const summaryState = ref<SummaryState>("idle");
let summarySeq = 0;

async function loadSummary() {
	const seq = ++summarySeq;
	summaryState.value = "loading";
	try {
		const s = await mallStaffInfoSummary(newsId.value);
		if (seq !== summarySeq) return;
		if (s) {
			aiSummary.value = s;
			summaryState.value = "ready";
		} else {
			// 回包结构为空（场景关闭）：同降级
			summaryState.value = "unavailable";
		}
	} catch {
		// 503 = 无 LLM key / 场景关闭；其余错误同样降级，不打断阅读
		if (seq === summarySeq) summaryState.value = "unavailable";
	}
}

// ============================================
// 留言区（M5-N2）
// ============================================
const commentText = ref("");
const commentBusy = ref(false);
const commentError = ref("");
const likeBusy = ref<Record<string, boolean>>({});

function displayName(c: MallStaffInfoComment): string {
	return c.official ? "罗丽芬总部" : c.name || "员工";
}

function commentWho(c: MallStaffInfoComment): string {
	const parts = c.official
		? [formatNewsTime(c.time)]
		: [c.role, c.store, formatNewsTime(c.time)];
	return parts.filter(Boolean).join(" · ");
}

async function submitComment() {
	const content = commentText.value.trim();
	if (!content || commentBusy.value || !newsId.value || !detail.value) return;
	commentBusy.value = true;
	commentError.value = "";
	try {
		const row = await mallStaffInfoComment(newsId.value, content);
		detail.value.comments.push(row);
		commentText.value = "";
		writeToast("留言已发布");
	} catch (err: any) {
		// 422 违禁词：后端 message 带命中词提示，直接展示
		commentError.value = staffServiceErrorMessage(err);
	} finally {
		commentBusy.value = false;
	}
}

async function toggleLike(c: MallStaffInfoComment) {
	if (!c.id || likeBusy.value[c.id]) return;
	likeBusy.value = { ...likeBusy.value, [c.id]: true };
	try {
		const r = await mallStaffCommentLike(c.id);
		c.myLiked = r.liked;
		c.likes = r.likesCount;
		writeToast(r.liked ? "已点赞" : "已取消点赞");
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		likeBusy.value = { ...likeBusy.value, [c.id]: false };
	}
}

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
		// AI 总结：详情带缓存直出；null 则自动调 summary 端点（懒生成）
		aiSummary.value = data.aiSummary;
		summaryState.value = data.aiSummary ? "ready" : "idle";
		if (!data.aiSummary) void loadSummary();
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

// ---- AI 总结卡 ----
.summary-card {
	padding: 28rpx;
}

.summary-card--pending {
	padding: 40rpx 28rpx;
}

.summary-point {
	display: flex;
	gap: 16rpx;
	align-items: flex-start;

	& + .summary-point {
		margin-top: 20rpx;
	}
}

.summary-point__no {
	flex: none;
	width: 40rpx;
	height: 40rpx;
	border-radius: 50%;
	background: #efe8f7;
	color: #6e47b0;
	font-size: 22rpx;
	font-weight: 500;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-top: 2rpx;
}

.summary-point__text {
	flex: 1;
	font-size: 25rpx;
	line-height: 1.55;
	color: #2a2a2e;
}

.summary-takeaway {
	display: flex;
	align-items: flex-start;
	gap: 14rpx;
	margin-top: 24rpx;
	padding: 20rpx;
	border-radius: 22rpx;
	background: #e8edc8;
}

.summary-takeaway__tag {
	flex: none;
	font-size: 21rpx;
	font-weight: 500;
	color: #4a5530;
	margin-top: 2rpx;
}

.summary-takeaway__text {
	flex: 1;
	font-size: 23rpx;
	line-height: 1.5;
	color: #4a5530;
}

.summary-card__disclaimer {
	display: block;
	margin-top: 22rpx;
	font-size: 20rpx;
	color: #8a8a92;
	line-height: 1.45;
}

.summary-pending {
	display: flex;
	align-items: center;
	gap: 16rpx;
}

.summary-pending__spark {
	width: 64rpx;
	height: 64rpx;
	border-radius: 50%;
	background: #efe8f7;
	display: flex;
	align-items: center;
	justify-content: center;
	animation: summary-pulse 1.2s ease-in-out infinite;
}

@keyframes summary-pulse {
	0%,
	100% {
		transform: scale(1);
		opacity: 1;
	}
	50% {
		transform: scale(1.08);
		opacity: 0.72;
	}
}

.summary-pending__text {
	font-size: 25rpx;
	color: #6e47b0;
}

.summary-card--off {
	padding: 30rpx 28rpx;
}

.summary-off {
	font-size: 24rpx;
	color: #8a8a92;
	line-height: 1.5;
}

// ---- 留言 ----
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

	// 官方金标头像
	&.is-official {
		background: linear-gradient(135deg, #e8edc8, #d9e2a6);
		color: #4a5530;
		border: 1rpx solid #c9d48d;
	}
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

.comment__badge {
	padding: 3rpx 12rpx;
	border-radius: 999rpx;
	background: #e8edc8;
	color: #4a5530;
	font-size: 18rpx;
	font-weight: 500;
	line-height: 1.4;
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
	display: inline-flex;
	align-items: center;
	gap: 8rpx;
	margin-top: 12rpx;
	font-size: 20rpx;
	color: #8a8a92;
}

.comment__like-icon {
	font-size: 24rpx;
	line-height: 1;
}

.comment__like.is-on {
	color: #6e47b0;

	.comment__like-label {
		color: #6e47b0;
		font-weight: 500;
	}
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

// ---- 发留言 ----
.comment-post {
	margin-top: 24rpx;
	padding: 20rpx;
	display: flex;
	align-items: center;
	flex-wrap: wrap;
}

.comment-post__input {
	flex: 1;
	min-height: 72rpx;
	padding: 0 24rpx;
	border-radius: 999rpx;
	background: #f6f5f8;
	font-size: 25rpx;
}

.comment-post__ph {
	color: #a8a8b0;
}

.comment-post__btn {
	flex: none;
	margin-left: 16rpx;
	padding: 18rpx 36rpx;
	border-radius: 999rpx;
	background: #6e47b0;
	color: #fff;
	font-size: 24rpx;
	font-weight: 500;
	line-height: 1.2;

	&.is-busy {
		opacity: 0.6;
	}
}

.comment-post__err {
	display: block;
	width: 100%;
	margin-top: 14rpx;
	font-size: 22rpx;
	line-height: 1.5;
	color: #c04a3a;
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

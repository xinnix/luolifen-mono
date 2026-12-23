<template>
	<cl-page background-color="#F6F5F8">
		<view class="lf-page" v-if="MOCK">
			<experience-bar />
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack">
					<ui-icon name="back" :size="40" color="#2A2A2E" />
				</view>
				<view class="lf-nav__main">
					<text class="lf-nav__title">{{ platform.out }}</text>
					<text class="lf-nav__sub">{{ item.title }}</text>
				</view>
				<view class="lf-nav__close" @tap="goBack">
					<ui-icon name="close" :size="36" color="#8A8A92" />
				</view>
			</view>

			<view class="lf-body draft-body">
				<view v-if="item.fixed" class="fixed-tip">
					<ui-icon name="spark" :size="24" color="#6E47B0" />
					<text>{{ item.fixed }}</text>
				</view>

				<!-- 小红书 -->
				<template v-if="plat === 'xhs'">
					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">标题 · 选 1 条</text>
					</view>
					<view class="titles">
						<view
							v-for="(t, i) in item.xhs.titles"
							:key="i"
							class="title-opt"
							:class="{ 'is-on': pickIndex === i }"
							@tap="demo.titlePick[item.id] = i"
						>
							{{ t }}
						</view>
					</view>

					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">正文</text>
					</view>
					<view class="draft-text">
						<text>{{ item.xhs.body }}</text>
					</view>

					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">标签</text>
					</view>
					<view class="tags">
						<text v-for="t in item.xhs.tags" :key="t" class="tag">#{{ t }}</text>
					</view>
				</template>

				<!-- 朋友圈 -->
				<template v-else-if="plat === 'fx'">
					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">文案</text>
					</view>
					<view class="draft-text">
						<text>{{ item.fx.text }}</text>
					</view>
				</template>

				<!-- 抖音 -->
				<template v-else>
					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">前 3 秒钩子</text>
					</view>
					<view class="draft-text">
						<text>{{ item.dy.hook }}</text>
					</view>

					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">分镜</text>
					</view>
					<view class="shots">
						<view v-for="(s, i) in item.dy.shots" :key="i" class="shot">
							<view class="shot__left">
								<text class="shot__time">{{ s[0] }}</text>
								<text class="shot__scene">{{ s[1] }}</text>
							</view>
							<text class="shot__line">{{ s[2] }}</text>
						</view>
					</view>

					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">拍摄提示</text>
					</view>
					<text class="lf-tip">{{ item.dy.tip }}</text>
					<view class="tags" style="margin-top: 16rpx">
						<text v-for="t in item.dy.tags" :key="t" class="tag is-lime">#{{ t }}</text>
					</view>
				</template>

				<!-- 视频成稿 -->
				<template v-if="plat === 'dy'">
					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">视频成稿</text>
					</view>
					<view class="video">
						<image class="video__poster" :src="poster.src" mode="aspectFill" />
						<view class="video__play" @tap="onPlayVideo">
							<ui-icon name="play" :size="42" color="#FFFFFF" />
						</view>
					</view>
					<view class="video__meta">
						<text class="lf-pill">成片建议</text>
						<text class="video__dur">{{ poster.dur }} · 竖屏 9:16</text>
					</view>
					<text class="lf-tip">文案见上方分镜；正式版成片会按口播节奏配好字幕。</text>
				</template>

				<!-- 配图建议 -->
				<template v-else>
					<view class="lf-sec draft-sec">
						<text class="lf-sec__title draft-sec__title">配图建议</text>
					</view>
					<scroll-view class="imgs" scroll-x>
						<view class="imgs__inner">
							<view v-for="(s, i) in slots" :key="i" class="img">
								<image
									v-if="s.src"
									class="img__pic"
									:src="'/static/demo/products/' + s.src"
									mode="aspectFill"
								/>
								<view v-else class="img__ph">
									<ui-icon name="image" :size="40" color="#6E47B0" />
								</view>
								<text class="img__cap" :class="{ 'is-photo': s.src }">{{ s.l }}</text>
							</view>
						</view>
					</scroll-view>
					<text class="lf-tip">{{ hint }}</text>
				</template>

				<!-- 底部操作 -->
				<view class="footer-actions">
					<view class="lf-btn is-ghost" @tap="copyDraft">复制文案</view>
					<view class="lf-btn is-ghost" @tap="saveMedia">
						{{ plat === "dy" ? "保存视频" : "保存图片" }}
					</view>
					<view class="lf-btn" @tap="markPublished">我已发布</view>
				</view>
				<text class="disclaimer">内容由 AI 生成，请确认后再发布 · 系统不代发</text>
			</view>

			<ai-dock :placeholder="dockPlaceholder" @open="sheetVisible = true" />
			<tabbar current="marketing" />
			<ai-sheet v-model="sheetVisible" />
		</view>

		<view v-else class="lf-page">
			<view class="lf-nav">
				<view class="lf-nav__back" @tap="goBack"><ui-icon name="back" :size="40" color="#2A2A2E" /></view>
				<view class="lf-nav__main"><text class="lf-nav__title">营销成稿</text></view>
			</view>
			<view class="lf-body">
				<Soon desc="总部派发、一键成稿与发布回填将在 M5 开放。" icon="image" />
			</view>
			<tabbar current="marketing" />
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
import {
	DOCK,
	DRAFT_POSTERS,
	DRAFT_SLOTS,
	MKT,
	PLATFORMS,
} from "/@/mock/staff";
import { copyText, demo, toast } from "/@/mock/store";

const itemId = ref("c1");
const plat = ref("xhs");
const sheetVisible = ref(false);

const item = computed(() => MKT.find((x) => x.id === itemId.value) || MKT[0]);
const platform = computed(() => PLATFORMS[plat.value] || PLATFORMS.xhs);
const pickIndex = computed(() => demo.titlePick[item.value.id] || 0);

const slots = computed(
	() => DRAFT_SLOTS[item.value.id + ":" + plat.value] || [{ l: "配图 1" }, { l: "配图 2" }],
);

const poster = computed(
	() => DRAFT_POSTERS[item.value.id] || DRAFT_POSTERS.c1,
);

const hint = computed(() => {
	if (plat.value === "xhs") return item.value.xhs.hint;
	return item.value.fx.hint;
});

const dockPlaceholder = computed(() => {
	if (demo.role === "guide") return "问小芬：帮我改短一点";
	return DOCK[demo.role].marketing;
});

function onLoad(options: any) {
	if (options?.id) itemId.value = options.id;
	if (options?.plat) plat.value = options.plat;
}

function goBack() {
	uni.navigateBack({
		fail: () => {
			uni.reLaunch({ url: "/pages/index/marketing" });
		},
	});
}

function copyDraft() {
	let text = "";
	if (plat.value === "xhs") {
		const title = item.value.xhs.titles[pickIndex.value] || item.value.xhs.titles[0];
		text =
			title +
			"\n\n" +
			item.value.xhs.body +
			"\n\n" +
			item.value.xhs.tags.map((t) => "#" + t).join(" ");
	} else if (plat.value === "fx") {
		text = item.value.fx.text;
	} else {
		text =
			"【钩子】" +
			item.value.dy.hook +
			"\n\n" +
			item.value.dy.shots.map((s) => s[0] + " · " + s[1] + "\n" + s[2]).join("\n\n") +
			"\n\n" +
			item.value.dy.tags.map((t) => "#" + t).join(" ");
	}
	copyText(text, "文案已复制");
}

function saveMedia() {
	toast(plat.value === "dy" ? "演示离线：视频已记入待保存" : "演示离线：图片已记入待保存");
}

function onPlayVideo() {
	toast("演示：正式版中可直接播放成片");
}

function markPublished() {
	demo.published[item.value.id + ":" + plat.value] = "刚刚";
	toast("已记为发布");
	setTimeout(() => {
		goBack();
	}, 400);
}
</script>

<style lang="scss" scoped>
.draft-body {
	padding-top: 4rpx;
}

.draft-sec {
	margin: 30rpx 0 16rpx;
}

.draft-sec__title {
	font-size: 29rpx;
}

.fixed-tip {
	display: flex;
	align-items: flex-start;
	gap: 10rpx;
	padding: 16rpx 20rpx;
	border-radius: 22rpx;
	background: #efe8f7;
	color: #6e47b0;
	font-size: 21rpx;
	line-height: 1.45;
	margin-bottom: 10rpx;
}

.titles {
	display: flex;
	flex-direction: column;
	gap: 15rpx;
}

.title-opt {
	padding: 23rpx;
	border-radius: 26rpx;
	border: 1rpx solid #e6e6ec;
	background: #fff;
	font-size: 25rpx;
	line-height: 1.45;
}

.title-opt.is-on {
	border-color: #6e47b0;
	background: #efe8f7;
}

.draft-text {
	background: #fff;
	border-radius: 32rpx;
	padding: 26rpx;
	border: 1rpx solid #e6e6ec;
	font-family: $lf-serif;
	font-size: 27rpx;
	line-height: 1.65;
	white-space: pre-wrap;
	word-break: break-word;
}

.tags {
	display: flex;
	flex-wrap: wrap;
	gap: 13rpx;
}

.tag {
	padding: 11rpx 20rpx;
	border-radius: 999rpx;
	background: #e8edc8;
	color: #4a5530;
	font-size: 22rpx;
	line-height: 1;
}

.tag.is-lime {
	background: #e8edc8;
}

.shots {
	display: flex;
	flex-direction: column;
	gap: 17rpx;
}

.shot {
	display: flex;
	gap: 20rpx;
	padding: 20rpx;
	border-radius: 28rpx;
	background: #fff;
	border: 1rpx solid #e6e6ec;
}

.shot__left {
	width: 130rpx;
	flex: none;
}

.shot__time {
	display: block;
	font-size: 21rpx;
	font-weight: 500;
	color: #6e47b0;
}

.shot__scene {
	display: block;
	margin-top: 5rpx;
	font-size: 21rpx;
	color: #8a8a92;
	line-height: 1.4;
}

.shot__line {
	flex: 1;
	font-size: 25rpx;
	line-height: 1.5;
}

.imgs {
	white-space: nowrap;
}

.imgs__inner {
	display: flex;
	gap: 18rpx;
	padding: 2rpx 0 8rpx;
}

.img {
	position: relative;
	width: 200rpx;
	height: 200rpx;
	border-radius: 30rpx;
	background: #efe8f7;
	border: 1rpx solid #d2c2e8;
	overflow: hidden;
	flex: none;
	display: flex;
	align-items: center;
	justify-content: center;
}

.img__pic {
	position: absolute;
	left: 0;
	top: 0;
	width: 100%;
	height: 100%;
}

.img__ph {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 100%;
	height: 100%;
}

.img__cap {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	padding: 9rpx 8rpx;
	text-align: center;
	font-size: 20rpx;
	font-weight: 500;
	color: #2a2a2e;
	background: linear-gradient(180deg, rgba(239, 232, 247, 0), rgba(239, 232, 247, 0.95) 40%);
	z-index: 2;
}

.img__cap.is-photo {
	color: #fff;
	background: linear-gradient(180deg, rgba(28, 28, 34, 0), rgba(28, 28, 34, 0.72));
}

.video {
	position: relative;
	width: 380rpx;
	margin: 0 auto;
	border-radius: 36rpx;
	overflow: hidden;
	background: #1c1c22;
	box-shadow: 0 20rpx 56rpx rgba(42, 42, 46, 0.08);
}

.video__poster {
	display: block;
	width: 380rpx;
	height: 676rpx;
}

.video__play {
	position: absolute;
	left: 50%;
	top: 50%;
	width: 108rpx;
	height: 108rpx;
	border-radius: 50%;
	background: rgba(28, 28, 34, 0.72);
	display: flex;
	align-items: center;
	justify-content: center;
	transform: translate(-50%, -50%);
	backdrop-filter: blur(8px);
	-webkit-backdrop-filter: blur(8px);
}

.video__meta {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 14rpx;
	margin-top: 16rpx;
}

.video__dur {
	font-size: 21rpx;
	color: #8a8a92;
}

.footer-actions {
	display: flex;
	gap: 14rpx;
	margin-top: 32rpx;
}

.footer-actions .lf-btn {
	flex: 1;
	padding: 24rpx 10rpx;
	font-size: 24rpx;
}

.disclaimer {
	display: block;
	text-align: center;
	font-size: 20rpx;
	color: #8a8a92;
	margin-top: 22rpx;
	line-height: 1.45;
}
</style>

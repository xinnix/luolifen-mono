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
				<view class="lf-nav__close" @tap="goBack">
					<ui-icon name="close" :size="36" color="#8A8A92" />
				</view>
			</view>

			<view class="lf-body draft-body">
				<!-- 生成中：详情加载 + 一键成稿请求 -->
				<view v-if="stage === 'loading' || stage === 'writing'" class="writing">
					<view class="writing__spark">
						<ui-icon name="spark" :size="40" color="#6E47B0" />
					</view>
					<text class="writing__text">小芬正在写{{ platformLabel }}…</text>
					<text class="writing__sub">按总部内容和门店货品改写，约需十几秒</text>
				</view>

				<!-- 成稿服务不可用（501/503）：降级态 -->
				<view v-else-if="stage === 'unavailable'" class="lf-card lf-card--flat state-card">
					<text class="state-card__title">成稿即将上线</text>
					<text class="state-card__text">
						一键成稿服务还在准备中。可以先照总部简介发，或者过两天再来。
					</text>
					<view class="lf-btn is-ghost is-sm retry" @tap="retryRemix">再试一次</view>
				</view>

				<!-- 违禁词未过（422）：提示人工修改 -->
				<view v-else-if="stage === 'banned'" class="lf-card lf-card--flat state-card">
					<text class="state-card__title">文案没过合规检查</text>
					<text class="state-card__text">
						{{ errText || "内容可能包含平台违禁词，小芬改了一轮仍没过，建议自己改写后再发布。" }}
					</text>
					<view class="lf-btn is-ghost is-sm retry" @tap="retryRemix">重新生成</view>
				</view>

				<!-- 其他错误 -->
				<view v-else-if="stage === 'error'" class="lf-card lf-card--flat state-card">
					<text class="state-card__title">成稿暂不可用</text>
					<text class="state-card__text">{{ errText }}</text>
					<view class="lf-btn is-ghost is-sm retry" @tap="retryRemix">重新加载</view>
				</view>

				<!-- 成稿渲染（三平台） -->
				<template v-else-if="stage === 'ready' && remix">
					<view v-if="remix.fixed" class="fixed-tip">
						<ui-icon name="spark" :size="24" color="#6E47B0" />
						<text>{{ remix.fixed }}</text>
					</view>

					<!-- 小红书 -->
					<template v-if="plat === 'xhs' && remix.xhs">
						<view class="lf-sec draft-sec">
							<text class="lf-sec__title draft-sec__title">标题 · 选 1 条</text>
						</view>
						<view class="titles">
							<view
								v-for="(t, i) in remix.xhs.titles"
								:key="i"
								class="title-opt"
								:class="{ 'is-on': pickIndex === i }"
								@tap="pickIndex = i"
							>
								{{ t }}
							</view>
						</view>

						<view class="lf-sec draft-sec">
							<text class="lf-sec__title draft-sec__title">正文</text>
						</view>
						<view class="draft-text">
							<text>{{ remix.xhs.body }}</text>
						</view>

						<view v-if="remix.xhs.tags.length" class="lf-sec draft-sec">
							<text class="lf-sec__title draft-sec__title">标签</text>
						</view>
						<view v-if="remix.xhs.tags.length" class="tags">
							<text v-for="t in remix.xhs.tags" :key="t" class="tag">#{{ t }}</text>
						</view>
						<image-slots :images="remix.xhs.images" :hint="remix.xhs.hint" />
					</template>

					<!-- 朋友圈 -->
					<template v-else-if="plat === 'fx' && remix.fx">
						<view class="lf-sec draft-sec">
							<text class="lf-sec__title draft-sec__title">文案</text>
						</view>
						<view class="draft-text">
							<text>{{ remix.fx.text }}</text>
						</view>
						<image-slots :images="remix.fx.images" :hint="remix.fx.hint" />
					</template>

					<!-- 抖音 -->
					<template v-else-if="remix.dy">
						<view class="lf-sec draft-sec">
							<text class="lf-sec__title draft-sec__title">前 3 秒钩子</text>
						</view>
						<view class="draft-text">
							<text>{{ remix.dy.hook }}</text>
						</view>

						<view v-if="remix.dy.shots.length" class="lf-sec draft-sec">
							<text class="lf-sec__title draft-sec__title">分镜</text>
						</view>
						<view v-if="remix.dy.shots.length" class="shots">
							<view v-for="(s, i) in remix.dy.shots" :key="i" class="shot">
								<view class="shot__left">
									<text class="shot__time">{{ s[0] }}</text>
									<text class="shot__scene">{{ s[1] }}</text>
								</view>
								<text class="shot__line">{{ s[2] }}</text>
							</view>
						</view>

						<view v-if="remix.dy.tip" class="lf-sec draft-sec">
							<text class="lf-sec__title draft-sec__title">拍摄提示</text>
						</view>
						<text v-if="remix.dy.tip" class="lf-tip">{{ remix.dy.tip }}</text>
						<view v-if="remix.dy.tags.length" class="tags" style="margin-top: 16rpx">
							<text v-for="t in remix.dy.tags" :key="t" class="tag">#{{ t }}</text>
						</view>
					</template>

					<!-- 平台内容缺失：成稿结构不完整 -->
					<view v-else class="lf-card lf-card--flat state-card">
						<text class="state-card__title">成稿内容为空</text>
						<text class="state-card__text">这次生成的成稿没有内容，点下面重新生成试试。</text>
						<view class="lf-btn is-ghost is-sm retry" @tap="retryRemix">重新生成</view>
					</view>

					<!-- 底部操作 -->
					<view class="footer-actions">
						<view class="lf-btn is-ghost" @tap="retryRemix">重新生成</view>
						<view class="lf-btn is-ghost" @tap="copyDraft">复制文案</view>
						<view class="lf-btn" :class="{ 'is-disabled': publishDone }" @tap="markPublished">
							{{ publishDone ? "已回填发布" : "我已发布" }}
						</view>
					</view>
					<text class="disclaimer">内容由 AI 生成，请确认后再发布 · 系统不代发</text>
				</template>
			</view>
			<tabbar current="marketing" />
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import { expCallToast, isExperienceActive, writeToast } from "/@/utils/experience-feedback";
import ExperienceBar from "/@/components/experience-bar.vue";
// 成稿页（M5-M2 契约替身）：GET /api/staff/content/:id + POST …/remix + POST …/publish。
// 单模板双数据源：产线走真接口；VITE_STAFF_MOCK=1 时用 1204 演示数据走同一渲染路径
// （动态 import，产线包不加载 mock 模块）。
import { computed, ref, shallowRef } from "vue";
import { onLoad } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import Tabbar from "/@/pages/index/components/tabbar.vue";
import ImageSlots from "./components/image-slots.vue";
import { MOCK } from "/@/config/mock";
import {
	mallStaffContentDetail,
	mallStaffContentPublish,
	mallStaffContentRemix,
	MALL_CONTENT_PLATFORM_LABELS,
	MallApiError,
	type MallContentPlatform,
	type MallStaffContentDetail,
	type MallStaffContentRemix,
} from "/@/cool/service/mall";
import { toast, copyText } from "/@/utils/feedback";
import { staffServiceErrorMessage } from "/@/utils/staff-errors";

type DraftStage = "loading" | "writing" | "ready" | "unavailable" | "banned" | "error";

const PLATFORM_OUT: Record<MallContentPlatform, string> = {
	fx: "朋友圈成稿",
	xhs: "小红书笔记",
	dy: "抖音口播脚本",
};

const contentId = ref("");
const plat = ref<MallContentPlatform>("fx");
const stage = ref<DraftStage>("loading");
const detail = ref<MallStaffContentDetail | null>(null);
const remix = ref<MallStaffContentRemix | null>(null);
const errText = ref("");
const pickIndex = ref(0);
const publishBusy = ref(false);
/** 本次进入页面里已回填（进页时按回执判定 + 回填成功后置位） */
const publishDone = ref(false);

const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
			// mock 数据就绪晚于 onLoad 时（动态 import 竞速），补一次演示渲染
			if (MOCK && !remix.value && stage.value !== "ready") {
				buildMockDraft();
			}
		})
		.catch(() => undefined);
}

const platformLabel = computed(() => MALL_CONTENT_PLATFORM_LABELS[plat.value] || "内容");
const navTitle = computed(() => PLATFORM_OUT[plat.value] || "营销成稿");
const navSub = computed(() => detail.value?.title || "总部派发内容");

onLoad((options: any) => {
	if (options?.id) contentId.value = String(options.id);
	if (options?.plat && ["fx", "xhs", "dy"].includes(String(options.plat))) {
		plat.value = String(options.plat) as MallContentPlatform;
	}
	void init();
});

async function init() {
	if (MOCK) {
		// 演示模式：1204 数据走同一渲染路径，不请求内容接口
		buildMockDraft();
		return;
	}
	stage.value = "loading";
	errText.value = "";
	try {
		detail.value = await mallStaffContentDetail(contentId.value);
		publishDone.value = detail.value.receipt.publishedPlatforms.includes(plat.value);
	} catch (err: any) {
		// 详情失败不拦成稿流程：标题退回平台名，回执状态按未回填处理
		console.log("内容详情接口不可用:", err);
	}
	await doRemix(false);
}

/** 一键成稿；refresh=true 强制重写（重试入口统一带 refresh） */
async function doRemix(refresh: boolean) {
	if (!contentId.value) {
		stage.value = "error";
		errText.value = "缺少内容编号，请从营销页重新进入。";
		return;
	}
	stage.value = "writing";
	errText.value = "";
	try {
		const r = await mallStaffContentRemix(contentId.value, plat.value, refresh);
		remix.value = r;
		pickIndex.value = 0;
		stage.value = "ready";
	} catch (err: any) {
		const status = err instanceof MallApiError ? err.statusCode : Number(err?.statusCode) || 0;
		if (status === 501 || status === 503) {
			// 端点未上线（M5-M2 合并前 501）或成稿服务不可用：同一降级态
			stage.value = "unavailable";
		} else if (status === 422) {
			stage.value = "banned";
			errText.value = err?.message || "";
		} else {
			stage.value = "error";
			errText.value = staffServiceErrorMessage(err);
		}
	}
}

function retryRemix() {
	void doRemix(true);
}

function goBack() {
	uni.navigateBack({
		fail: () => uni.reLaunch({ url: "/pages/index/marketing" }),
	});
}

/** 按平台拼装复制文案 */
function copyDraft() {
	const r = remix.value;
	if (!r) return;
	let text = "";
	if (plat.value === "fx" && r.fx) {
		text = r.fx.text;
	} else if (plat.value === "xhs" && r.xhs) {
		const title = r.xhs.titles[pickIndex.value] || r.xhs.titles[0] || "";
		text = [title, r.xhs.body, r.xhs.tags.map((t) => "#" + t).join(" ")]
			.filter(Boolean)
			.join("\n\n");
	} else if (r.dy) {
		text = [
			"【钩子】" + r.dy.hook,
			r.dy.shots.map((s) => s[0] + " · " + s[1] + "\n" + s[2]).join("\n\n"),
			r.dy.tags.map((t) => "#" + t).join(" "),
		]
			.filter(Boolean)
			.join("\n\n");
	}
	copyText(text, "文案已复制");
}

async function markPublished() {
	if (publishDone.value) {
		toast("这个平台已经回填过发布");
		return;
	}
	if (MOCK && mock.value) {
		const demoStore = mock.value.demo as any;
		if (demoStore?.published) {
			demoStore.published[contentId.value + ":" + plat.value] = "刚刚";
		}
		publishDone.value = true;
		writeToast("已记为发布");
		setTimeout(() => goBack(), 400);
		return;
	}
	if (publishBusy.value) return;
	publishBusy.value = true;
	try {
		await mallStaffContentPublish(contentId.value, plat.value);
		publishDone.value = true;
		writeToast("已记为发布");
		setTimeout(() => goBack(), 400);
	} catch (err: any) {
		toast(staffServiceErrorMessage(err));
	} finally {
		publishBusy.value = false;
	}
}

// ============================================
// 演示数据：1204 mock 形态映射成产线结构（仅 VITE_STAFF_MOCK=1 加载）
// ============================================
function buildMockDraft() {
	const m = mock.value;
	if (!m) return;
	const item = m.MKT.find((x: any) => x.id === contentId.value) || m.MKT[0];
	if (!item) return;
	const slots = (key: string): string[] =>
		(m.DRAFT_SLOTS[key] || []).map((s: any) => (s.src ? "/static/demo/products/" + s.src : s.l));
	detail.value = {
		id: item.id,
		title: item.title,
		brief: "",
		channel: "",
		contentType: "",
		status: "",
		compliance: "",
		assets: [],
		dispatchedAt: "",
		receipt: {
			status: m.isPublished(item.id, plat.value, item.pre) ? "PUBLISHED" : "ALLOCATED",
			publishedPlatforms: [],
			publishedAt: "",
		},
	};
	publishDone.value = !!m.isPublished(item.id, plat.value, item.pre);
	remix.value = {
		platform: plat.value,
		cached: false,
		fixed: item.fixed || "",
		fx: {
			text: item.fx.text,
			images: slots(item.id + ":fx"),
			hint: item.fx.hint,
		},
		xhs: {
			titles: item.xhs.titles,
			body: item.xhs.body,
			tags: item.xhs.tags,
			images: slots(item.id + ":xhs"),
			hint: item.xhs.hint,
		},
		dy: {
			hook: item.dy.hook,
			shots: item.dy.shots,
			tags: item.dy.tags,
			tip: item.dy.tip,
		},
	};
	pickIndex.value = 0;
	stage.value = "ready";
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

.writing {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	padding: 160rpx 40rpx;
	text-align: center;
}

.writing__spark {
	width: 96rpx;
	height: 96rpx;
	border-radius: 50%;
	background: #efe8f7;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 28rpx;
	animation: writing-pulse 1.2s ease-in-out infinite;
}

@keyframes writing-pulse {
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

.writing__text {
	font-size: 29rpx;
	font-weight: 500;
}

.writing__sub {
	margin-top: 12rpx;
	font-size: 22rpx;
	color: #8a8a92;
	line-height: 1.5;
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
	padding-bottom: 40rpx;
}
</style>

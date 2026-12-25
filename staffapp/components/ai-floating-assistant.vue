<template>
	<view v-if="!hidden" class="aifab-shell">
		<!-- 悬浮球：可拖动、松手吸附左右边缘、记忆位置、闲置轻微收边 -->
		<view
			v-if="!panelOpen"
			class="aifab"
			:class="{
				'is-left': side === 'left',
				'is-right': side === 'right',
				'is-idle': idle && !dragging && !fabVoiceActive,
				'is-dragging': dragging,
				'is-voice': fabVoiceActive,
			}"
			:style="fabStyle"
			@click="onFabClick"
			@touchstart="onFabTouchStart"
			@touchmove.stop.prevent="onFabTouchMove"
			@touchend="onFabTouchEnd"
			@touchcancel="onFabTouchEnd"
		>
			<view class="aifab__spark">
				<ui-icon name="spark" :size="28" color="#FFFFFF" />
			</view>
			<text class="aifab__label">小芬</text>
		</view>

		<!-- 长按悬浮球触发的全屏语音录音浮层 -->
		<view
			v-if="fabVoiceActive || voice.transcribing.value"
			class="aifab-voice-overlay"
			@touchmove.stop.prevent="onFabTouchMove"
			@touchend="onFabTouchEnd"
			@touchcancel="onFabTouchEnd"
		>
			<view class="aifab-voice-card" :class="`is-${voice.gesture.value}`">
				<view class="aifab-voice-card__icon">
					<ui-icon name="mic" :size="48" color="#FFFFFF" />
				</view>
				<text class="aifab-voice-card__title">
					{{ voice.transcribing.value ? "正在识别语音…" : voice.voiceButtonLabel.value }}
				</text>
				<text v-if="voice.recording.value" class="aifab-voice-card__time">
					{{ voice.elapsedLabel.value }}
				</text>
				<view v-if="voice.recording.value" class="aifab-voice-card__zones">
					<view
						class="aifab-zone"
						:class="{ 'is-cancel-on': voice.gesture.value === 'cancel' }"
					>
						<text class="aifab-zone__t">↑ 上滑取消</text>
					</view>
					<view
						class="aifab-zone"
						:class="{ 'is-send-on': voice.gesture.value === 'send' }"
					>
						<text class="aifab-zone__t">松手直发</text>
					</view>
					<view
						class="aifab-zone"
						:class="{ 'is-text-on': voice.gesture.value === 'to_text' }"
					>
						<text class="aifab-zone__t">→ 右滑转文字</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 统一对话弹层（产线 & 体验模式走豆包风面板；__MOCK__=1 保持 1204 演示不报错） -->
		<ai-chat-panel v-if="!MOCK" />
		<ai-sheet-demo v-else v-model="demoVisible" />
	</view>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { storeToRefs } from "pinia";
import UiIcon from "/@/components/ui-icon.vue";
import AiChatPanel from "/@/components/ai-chat-panel.vue";
import AiSheetDemo from "/@/components/ai-sheet-demo.vue";
import { MOCK } from "/@/config/mock";
import { router } from "/@/cool";
import { useAiChatStore } from "/@/stores/ai-chat";
import { useAiVoice } from "/@/hooks/useAiVoice";
import { isAiFabHiddenRoute } from "/@/utils/ai-chat-helpers";

/**
 * 全 App 可拖拽贴边「✦ 小芬」悬浮球 + 统一对话弹层壳组件。
 * 挂在 cl-page 内部，自动覆盖全部使用 cl-page 的主包/分包页面，
 * 并自动排除登录页、体验角色选择页、独立对话页。
 */

const props = defineProps({
	disabled: { type: Boolean, default: false },
});

const store = useAiChatStore();
const { visible, sending, input, inputFocus } = storeToRefs(store);
const demoVisible = ref(false);

const panelOpen = computed(() => (MOCK ? demoVisible.value : visible.value));

// 当前页面路径判定（登录页 / 体验角色选择页 / 独立对话页自动隐藏）
const currentPath = ref("");
function syncCurrentPath() {
	try {
		const pages = getCurrentPages();
		const last: any = pages[pages.length - 1];
		currentPath.value = last?.route ? `/${last.route}` : router.path || "";
	} catch {
		currentPath.value = router.path || "";
	}
}
syncCurrentPath();

const hidden = computed(() => props.disabled || isAiFabHiddenRoute(currentPath.value));

// ── 视口尺寸与安全停靠边界 ──
const FAB_W = 78;
const FAB_H = 42;
const EDGE_MARGIN = 10;
const LONG_PRESS_MS = 350;
const DRAG_THRESHOLD_PX = 8;

const viewport = (() => {
	let w = 390;
	let h = 844;
	let topSafe = 64;
	let bottomSafe = 0;
	try {
		const sys = uni.getSystemInfoSync();
		w = sys.windowWidth || 390;
		h = sys.windowHeight || 844;
		topSafe = (sys.statusBarHeight || 20) + 52;
		bottomSafe = sys.safeAreaInsets?.bottom || 0;
	} catch {
		// ignore
	}
	return { w, h, topSafe, bottomSafe };
})();

const minTop = viewport.topSafe;
// 避让底部 tabbar（~60px）与页面底部固定操作栏
const maxTop = Math.max(minTop + 40, viewport.h - viewport.bottomSafe - 136);
const defaultTop = Math.max(minTop, Math.min(maxTop, viewport.h - viewport.bottomSafe - 148));

function clampTop(val: number): number {
	return Math.max(minTop, Math.min(maxTop, Math.round(val)));
}

const side = ref<"left" | "right">(store.fabPos?.side || "right");
const topPx = ref<number>(store.fabPos ? clampTop(store.fabPos.topPx) : defaultTop);
const dragLeftPx = ref<number>(0);
const dragging = ref(false);
const idle = ref(false);
const fabVoiceActive = ref(false);

let idleTimer: ReturnType<typeof setTimeout> | null = null;
let longPressTimer: ReturnType<typeof setTimeout> | null = null;
let startX = 0;
let startY = 0;
let startLeft = 0;
let startTop = 0;
let moved = false;
let handledByTouch = false;

function resetIdleTimer() {
	idle.value = false;
	if (idleTimer) clearTimeout(idleTimer);
	idleTimer = setTimeout(() => {
		if (!dragging.value && !fabVoiceActive.value) {
			idle.value = true;
		}
	}, 3200);
}

const fabStyle = computed(() => {
	if (dragging.value) {
		return `left: ${dragLeftPx.value}px; top: ${topPx.value}px;`;
	}
	if (side.value === "left") {
		return `left: ${EDGE_MARGIN}px; top: ${topPx.value}px;`;
	}
	return `right: ${EDGE_MARGIN}px; top: ${topPx.value}px;`;
});

// ── 长按悬浮球语音状态机（松手直发自动开半屏 / 右滑转文字回填输入框并聚焦） ──
const voice = useAiVoice({
	input,
	inputFocus,
	sending,
	send: (text) => {
		if (!MOCK) {
			store.open("half");
			void store.send(text);
		}
	},
	onToText: (text) => {
		if (!MOCK) {
			store.input = text;
			store.open("half");
			setTimeout(() => {
				store.inputFocus = true;
			}, 120);
		}
	},
});

function openChatHalf() {
	if (MOCK) {
		demoVisible.value = true;
		return;
	}
	store.open("half");
}

function clearLongPressTimer() {
	if (longPressTimer) {
		clearTimeout(longPressTimer);
		longPressTimer = null;
	}
}

function getTouchXY(e: any) {
	const pt = e?.touches?.[0] || e?.changedTouches?.[0];
	return {
		x: typeof pt?.clientX === "number" ? pt.clientX : 0,
		y: typeof pt?.clientY === "number" ? pt.clientY : 0,
	};
}

function onFabTouchStart(e: any) {
	resetIdleTimer();
	handledByTouch = true;
	moved = false;
	dragging.value = false;
	fabVoiceActive.value = false;

	const pt = getTouchXY(e);
	startX = pt.x;
	startY = pt.y;
	startTop = topPx.value;
	startLeft =
		side.value === "left" ? EDGE_MARGIN : Math.max(EDGE_MARGIN, viewport.w - FAB_W - EDGE_MARGIN);
	dragLeftPx.value = startLeft;

	clearLongPressTimer();
	longPressTimer = setTimeout(() => {
		if (moved || dragging.value) return;
		if (!MOCK && voice.supported.value && !sending.value) {
			const ok = voice.onVoicePressStart(e);
			if (ok) {
				fabVoiceActive.value = true;
			}
		}
	}, LONG_PRESS_MS);
}

function onFabTouchMove(e: any) {
	if (fabVoiceActive.value) {
		voice.onVoicePressMove(e);
		return;
	}
	const pt = getTouchXY(e);
	const dx = pt.x - startX;
	const dy = pt.y - startY;
	if (!moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
		moved = true;
		dragging.value = true;
		clearLongPressTimer();
	}
	if (dragging.value) {
		dragLeftPx.value = Math.max(4, Math.min(viewport.w - FAB_W - 4, startLeft + dx));
		topPx.value = clampTop(startTop + dy);
	}
}

function onFabTouchEnd(e: any) {
	clearLongPressTimer();

	if (fabVoiceActive.value) {
		fabVoiceActive.value = false;
		voice.onVoicePressEnd(e);
		resetIdleTimer();
		return;
	}

	if (dragging.value) {
		dragging.value = false;
		const center = dragLeftPx.value + FAB_W / 2;
		side.value = center < viewport.w / 2 ? "left" : "right";
		topPx.value = clampTop(topPx.value);
		store.saveFabPos({ side: side.value, topPx: topPx.value });
		resetIdleTimer();
		return;
	}

	if (!moved) {
		openChatHalf();
	}
	resetIdleTimer();
}

/** 桌面浏览器 / H5 鼠标点击兜底（避免与移动端 touch 重复触发） */
function onFabClick() {
	if (handledByTouch) {
		handledByTouch = false;
		return;
	}
	openChatHalf();
}

onMounted(() => {
	syncCurrentPath();
	resetIdleTimer();
});

onUnmounted(() => {
	clearLongPressTimer();
	if (idleTimer) clearTimeout(idleTimer);
	voice.dispose();
});
</script>

<style lang="scss" scoped>
.aifab-shell {
	position: relative;
}

.aifab {
	position: fixed;
	z-index: 420;
	height: 82rpx;
	padding: 0 24rpx 0 14rpx;
	border-radius: 999rpx;
	background: rgba(255, 255, 255, 0.96);
	border: 1.5rpx solid #e3daf8;
	box-shadow: 0 12rpx 32rpx rgba(110, 75, 196, 0.18), 0 2rpx 8rpx rgba(17, 24, 39, 0.06);
	backdrop-filter: blur(14px);
	-webkit-backdrop-filter: blur(14px);
	display: inline-flex;
	align-items: center;
	gap: 10rpx;
	box-sizing: border-box;
	transition: transform 0.28s ease, opacity 0.28s ease;
	user-select: none;

	&.is-idle.is-right {
		transform: translateX(18rpx);
		opacity: 0.84;
	}

	&.is-idle.is-left {
		transform: translateX(-18rpx);
		opacity: 0.84;
	}

	&.is-dragging {
		transition: none;
		transform: scale(1.04);
		box-shadow: 0 18rpx 40rpx rgba(110, 75, 196, 0.28);
	}

	&.is-voice {
		transform: scale(1.06);
		border-color: #6e4bc4;
	}
}

.aifab__spark {
	width: 54rpx;
	height: 54rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #7c5ce0, #6e4bc4);
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.aifab__label {
	font-size: 25rpx;
	font-weight: 600;
	color: #1f2329;
	letter-spacing: 0.5rpx;
	line-height: 1;
}

// ── 长按悬浮球全屏语音浮层 ──
.aifab-voice-overlay {
	position: fixed;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	z-index: 960;
	background: rgba(17, 24, 39, 0.48);
	backdrop-filter: blur(6px);
	-webkit-backdrop-filter: blur(6px);
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 40rpx;
	box-sizing: border-box;
}

.aifab-voice-card {
	width: 100%;
	max-width: 580rpx;
	padding: 44rpx 32rpx 34rpx;
	border-radius: 36rpx;
	background: #ffffff;
	display: flex;
	flex-direction: column;
	align-items: center;
	box-shadow: 0 24rpx 64rpx rgba(17, 24, 39, 0.24);

	&.is-cancel {
		background: #fff5f5;
	}

	&.is-to_text {
		background: #f6f3fd;
	}
}

.aifab-voice-card__icon {
	width: 112rpx;
	height: 112rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #7c5ce0, #6e4bc4);
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 22rpx;
	box-shadow: 0 12rpx 28rpx rgba(110, 75, 196, 0.3);
}

.aifab-voice-card__title {
	font-size: 32rpx;
	font-weight: 600;
	color: #161823;
}

.aifab-voice-card__time {
	margin-top: 8rpx;
	font-size: 25rpx;
	color: #6e4bc4;
}

.aifab-voice-card__zones {
	margin-top: 32rpx;
	width: 100%;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12rpx;
}

.aifab-zone {
	flex: 1;
	padding: 16rpx 10rpx;
	border-radius: 18rpx;
	background: #f5f6fa;
	text-align: center;

	&.is-send-on {
		background: #f4f0fc;
		border: 1.5rpx solid #6e4bc4;
	}

	&.is-cancel-on {
		background: #fee2e2;
		border: 1.5rpx solid #dc2626;
	}

	&.is-text-on {
		background: #ebe3fa;
		border: 1.5rpx solid #6e4bc4;
	}
}

.aifab-zone__t {
	font-size: 22rpx;
	color: #4b5563;
	font-weight: 500;
}
</style>

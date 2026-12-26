<template>
	<view v-if="!hidden" class="aifab-shell">
		<!-- 体验模式首次进入轻引导气泡（3.6s 自动淡出，点击/触摸立即收起，不打扰） -->
		<view
			v-if="showVoiceHint && !panelOpen && !fabVoiceActive"
			class="aifab-hint"
			:class="side === 'left' ? 'is-left' : 'is-right'"
			:style="hintStyle"
			@tap="dismissHintAndOpen"
		>
			<text class="aifab-hint__text">点我聊天 · 长按说话</text>
		</view>

		<!-- 悬浮球：可拖动、松手吸附左右边缘、记忆位置、闲置轻微收边 -->
		<view
			v-if="!panelOpen"
			ref="fabElRef"
			class="aifab"
			:class="{
				'is-left': side === 'left',
				'is-right': side === 'right',
				'is-idle': idle && !dragging && !fabVoiceActive && !showVoiceHint,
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
				<view class="aifab-voice-card__orb" :class="`is-${voice.gesture.value}`">
					<view v-if="voice.recording.value" class="aifab-wave">
						<view v-for="i in 5" :key="i" class="aifab-wave__bar" :class="`w${i}`"></view>
					</view>
					<ui-icon v-else name="mic" :size="44" color="#FFFFFF" />
				</view>

				<text class="aifab-voice-card__title">
					{{ voice.transcribing.value ? "正在识别语音…" : voice.voiceButtonLabel.value }}
				</text>
				<text v-if="voice.recording.value" class="aifab-voice-card__time">
					{{ voice.elapsedLabel.value }}
				</text>
				<text v-else class="aifab-voice-card__sub">请稍候，马上为你整理回复</text>

				<view v-if="voice.recording.value" class="aifab-voice-card__zones">
					<view
						class="aifab-zone"
						:class="{ 'is-cancel-on': voice.gesture.value === 'cancel' }"
					>
						<text class="aifab-zone__t">↑ 松手取消发送</text>
					</view>
					<view
						class="aifab-zone"
						:class="{ 'is-send-on': voice.gesture.value === 'send' }"
					>
						<text class="aifab-zone__t">松手直接发送</text>
					</view>
					<view
						class="aifab-zone"
						:class="{ 'is-text-on': voice.gesture.value === 'to_text' }"
					>
						<text class="aifab-zone__t">→ 松手转文字编辑</text>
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
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from "vue";
import { storeToRefs } from "pinia";
import UiIcon from "/@/components/ui-icon.vue";
import AiChatPanel from "/@/components/ai-chat-panel.vue";
import AiSheetDemo from "/@/components/ai-sheet-demo.vue";
import { MOCK } from "/@/config/mock";
import { router } from "/@/cool";
import { useAiChatStore } from "/@/stores/ai-chat";
import { useAiVoice } from "/@/hooks/useAiVoice";
import { isAiFabHiddenRoute } from "/@/utils/ai-chat-helpers";
import { experience } from "/@/mock/experience/state";
import { demo as expDemo } from "/@/mock/experience/store";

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
const FAB_W = 82;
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
const showVoiceHint = ref(false);
const fabElRef = ref<any>(null);

let idleTimer: ReturnType<typeof setTimeout> | null = null;
let hintTimer: ReturnType<typeof setTimeout> | null = null;
let longPressTimer: ReturnType<typeof setTimeout> | null = null;
let startX = 0;
let startY = 0;
let startLeft = 0;
let startTop = 0;
let moved = false;
let lastTouchAt = 0;
let mousePressed = false;
let suppressNextClick = false;

function dismissVoiceHint() {
	showVoiceHint.value = false;
	if (hintTimer) {
		clearTimeout(hintTimer);
		hintTimer = null;
	}
}

function maybeShowExperienceHint() {
	if (MOCK || hidden.value || !experience.active || expDemo.fabVoiceHintShown) return;
	expDemo.fabVoiceHintShown = true;
	showVoiceHint.value = true;
	if (hintTimer) clearTimeout(hintTimer);
	hintTimer = setTimeout(() => {
		showVoiceHint.value = false;
		hintTimer = null;
	}, 3800);
}

function dismissHintAndOpen() {
	dismissVoiceHint();
	openChatHalf();
}

function resetIdleTimer() {
	idle.value = false;
	if (idleTimer) clearTimeout(idleTimer);
	idleTimer = setTimeout(() => {
		if (!dragging.value && !fabVoiceActive.value && !showVoiceHint.value) {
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

const hintStyle = computed(() => {
	const top = Math.max(minTop, topPx.value + 4);
	if (side.value === "left") {
		return `left: ${EDGE_MARGIN + FAB_W + 10}px; top: ${top}px;`;
	}
	return `right: ${EDGE_MARGIN + FAB_W + 10}px; top: ${top}px;`;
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
	dismissVoiceHint();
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

function getPointerXY(e: any) {
	const pt = e?.touches?.[0] || e?.changedTouches?.[0] || e;
	return {
		x: typeof pt?.clientX === "number" ? pt.clientX : 0,
		y: typeof pt?.clientY === "number" ? pt.clientY : 0,
	};
}

function beginFabPress(e: any) {
	dismissVoiceHint();
	resetIdleTimer();
	moved = false;
	dragging.value = false;
	fabVoiceActive.value = false;

	const pt = getPointerXY(e);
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
			const ok = voice.onVoicePressStart({ clientX: startX, clientY: startY });
			if (ok) {
				fabVoiceActive.value = true;
			}
		}
	}, LONG_PRESS_MS);
}

function moveFabPress(e: any) {
	if (fabVoiceActive.value) {
		voice.onVoicePressMove(e);
		return;
	}
	const pt = getPointerXY(e);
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

function finishFabPress(e: any, openOnTap: boolean) {
	clearLongPressTimer();

	if (fabVoiceActive.value) {
		fabVoiceActive.value = false;
		suppressNextClick = true;
		voice.onVoicePressEnd(e);
		resetIdleTimer();
		return;
	}

	if (dragging.value) {
		dragging.value = false;
		suppressNextClick = true;
		const center = dragLeftPx.value + FAB_W / 2;
		side.value = center < viewport.w / 2 ? "left" : "right";
		topPx.value = clampTop(topPx.value);
		store.saveFabPos({ side: side.value, topPx: topPx.value });
		resetIdleTimer();
		return;
	}

	if (!moved && openOnTap) {
		suppressNextClick = true;
		openChatHalf();
	}
	resetIdleTimer();
}

function onFabTouchStart(e: any) {
	lastTouchAt = Date.now();
	beginFabPress(e);
}

function onFabTouchMove(e: any) {
	moveFabPress(e);
}

function onFabTouchEnd(e: any) {
	lastTouchAt = Date.now();
	finishFabPress(e, true);
}

// ── H5 桌面/浏览器鼠标按住兜底（支持单击、拖动及长按 ≥350ms 体验语音浮层） ──
function onWindowMouseMove(e: MouseEvent) {
	if (!mousePressed) return;
	moveFabPress(e);
}

function onWindowMouseUp(e: MouseEvent) {
	if (!mousePressed) return;
	mousePressed = false;
	detachWindowMouse();
	finishFabPress(e, true);
}

function detachWindowMouse() {
	// #ifdef H5
	if (typeof window !== "undefined") {
		window.removeEventListener("mousemove", onWindowMouseMove);
		window.removeEventListener("mouseup", onWindowMouseUp);
	}
	// #endif
}

function onFabMouseDown(e: MouseEvent) {
	// #ifdef H5
	if (Date.now() - lastTouchAt < 500) return;
	if (e.button !== 0) return;
	mousePressed = true;
	beginFabPress(e);
	if (typeof window !== "undefined") {
		window.addEventListener("mousemove", onWindowMouseMove);
		window.addEventListener("mouseup", onWindowMouseUp);
	}
	// #endif
}

// #ifdef H5
// uni-app H5 的 <uni-view> 不会透传 Vue 层的 @mousedown，改为直接绑定原生 DOM mousedown
watchEffect((onCleanup) => {
	const raw = fabElRef.value;
	const el: HTMLElement | null = raw?.$el || (raw instanceof HTMLElement ? raw : null);
	if (!el || typeof el.addEventListener !== "function") return;
	el.addEventListener("mousedown", onFabMouseDown);
	onCleanup(() => {
		el.removeEventListener("mousedown", onFabMouseDown);
	});
});
// #endif

function onFabClick() {
	if (suppressNextClick) {
		suppressNextClick = false;
		return;
	}
	if (Date.now() - lastTouchAt < 500) return;
	openChatHalf();
}

watch(
	() => [experience.active, experience.role],
	() => {
		maybeShowExperienceHint();
	}
);

onMounted(() => {
	syncCurrentPath();
	maybeShowExperienceHint();
	resetIdleTimer();
});

onUnmounted(() => {
	clearLongPressTimer();
	detachWindowMouse();
	dismissVoiceHint();
	if (idleTimer) clearTimeout(idleTimer);
	voice.dispose();
});
</script>

<style lang="scss" scoped>
.aifab-shell {
	position: relative;
}

.aifab-hint {
	position: fixed;
	z-index: 419;
	padding: 12rpx 20rpx;
	border-radius: 999rpx;
	background: #1f2329;
	box-shadow: 0 10rpx 28rpx rgba(17, 24, 39, 0.22);
	animation: aifabHintIn 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.aifab-hint__text {
	font-size: 22rpx;
	font-weight: 500;
	color: #ffffff;
	white-space: nowrap;
	line-height: 1;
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
	cursor: pointer;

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
	background: rgba(17, 24, 39, 0.52);
	backdrop-filter: blur(8px);
	-webkit-backdrop-filter: blur(8px);
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 40rpx;
	box-sizing: border-box;
}

.aifab-voice-card {
	width: 100%;
	max-width: 600rpx;
	padding: 48rpx 30rpx 34rpx;
	border-radius: 36rpx;
	background: #ffffff;
	display: flex;
	flex-direction: column;
	align-items: center;
	box-shadow: 0 24rpx 64rpx rgba(17, 24, 39, 0.24);
	transition: background 0.18s ease;

	&.is-cancel {
		background: #fff5f5;
	}

	&.is-to_text {
		background: #f6f3fd;
	}
}

.aifab-voice-card__orb {
	width: 124rpx;
	height: 124rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #7c5ce0, #6e4bc4);
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 24rpx;
	box-shadow: 0 12rpx 32rpx rgba(110, 75, 196, 0.34);
	animation: aifabPulse 1.3s ease-in-out infinite;

	&.is-cancel {
		background: linear-gradient(135deg, #ef4444, #dc2626);
		box-shadow: 0 12rpx 32rpx rgba(220, 38, 38, 0.34);
	}

	&.is-to_text {
		background: linear-gradient(135deg, #6366f1, #6e4bc4);
	}
}

.aifab-wave {
	height: 44rpx;
	display: flex;
	align-items: center;
	gap: 8rpx;
}

.aifab-wave__bar {
	width: 6rpx;
	border-radius: 999rpx;
	background: #ffffff;
	animation: aifabWave 0.72s ease-in-out infinite;

	&.w1 {
		height: 16rpx;
	}
	&.w2 {
		height: 36rpx;
		animation-delay: 0.1s;
	}
	&.w3 {
		height: 44rpx;
		animation-delay: 0.2s;
	}
	&.w4 {
		height: 32rpx;
		animation-delay: 0.3s;
	}
	&.w5 {
		height: 18rpx;
		animation-delay: 0.4s;
	}
}

.aifab-voice-card__title {
	font-size: 32rpx;
	font-weight: 600;
	color: #161823;
}

.aifab-voice-card__time {
	margin-top: 8rpx;
	font-size: 26rpx;
	font-weight: 600;
	color: #6e4bc4;
	font-variant-numeric: tabular-nums;
}

.aifab-voice-card__sub {
	margin-top: 8rpx;
	font-size: 23rpx;
	color: #6b7280;
}

.aifab-voice-card__zones {
	margin-top: 32rpx;
	width: 100%;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10rpx;
}

.aifab-zone {
	flex: 1;
	padding: 16rpx 8rpx;
	border-radius: 18rpx;
	background: #f5f6fa;
	border: 1.5rpx solid transparent;
	text-align: center;
	transition: all 0.16s ease;

	&.is-send-on {
		background: #f4f0fc;
		border-color: #6e4bc4;
	}

	&.is-cancel-on {
		background: #fee2e2;
		border-color: #dc2626;
	}

	&.is-text-on {
		background: #ebe3fa;
		border-color: #6e4bc4;
	}
}

.aifab-zone__t {
	font-size: 21rpx;
	color: #4b5563;
	font-weight: 500;
}

.is-send-on .aifab-zone__t,
.is-text-on .aifab-zone__t {
	color: #5b38b2;
	font-weight: 600;
}

.is-cancel-on .aifab-zone__t {
	color: #dc2626;
	font-weight: 600;
}

@keyframes aifabHintIn {
	from {
		opacity: 0;
		transform: translateY(6rpx);
	}
	to {
		opacity: 1;
		transform: translateY(0);
	}
}

@keyframes aifabPulse {
	0%,
	100% {
		transform: scale(1);
	}
	50% {
		transform: scale(1.06);
	}
}

@keyframes aifabWave {
	0%,
	100% {
		transform: scaleY(0.45);
	}
	50% {
		transform: scaleY(1);
	}
}
</style>

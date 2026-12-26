<template>
	<view
		v-if="panelVisible"
		class="db-root"
		:class="{ 'is-full': isFull, 'is-standalone': standalone }"
		@touchmove="onGlobalTouchMove"
		@touchend="onGlobalTouchEnd"
		@touchcancel="onGlobalTouchEnd"
	>
		<!-- 半屏轻遮罩 -->
		<view v-if="!isFull && !standalone" class="db-scrim" @tap="onClose"></view>

		<!-- 主对话面板（75% 半屏 ⇄ 全屏深聊无缝切换） -->
		<view class="db-panel" :class="{ 'is-full': isFull }" :style="panelStyle">
			<!-- 全屏态安全顶部：状态栏 + 体验模式条（与体验条不重叠） -->
			<view v-if="isFull" class="db-status-pad" :style="statusPadStyle"></view>
			<experience-bar v-if="isFull && !standalone" />

			<!-- 半屏顶部轻拖拽条 -->
			<view v-if="!isFull" class="db-handle-wrap" @tap="toggleFullMode">
				<view class="db-handle"></view>
			</view>

			<!-- 极简顶栏 -->
			<view class="db-header" :class="{ 'is-full': isFull }" :style="headerStyle">
				<view class="db-header__left">
					<!-- 全屏态：左上角打开历史会话抽屉 -->
					<view
						v-if="isFull"
						class="db-icon-btn"
						@tap="store.toggleDrawer(true)"
					>
						<ui-icon name="menu" :size="36" color="#1F2329" />
					</view>

					<view class="db-brand">
						<view class="db-avatar">
							<ui-icon name="spark" :size="28" color="#FFFFFF" />
						</view>
						<text class="db-name">小芬</text>
						<view class="db-role-pill">
							<text class="db-role-pill__text">{{ roleConfig.roleBadge }}</text>
						</view>
					</view>
				</view>

				<view class="db-header__right">
					<view class="db-icon-btn" @tap="onNewChat">
						<ui-icon name="plus" :size="34" color="#3B3E4A" />
					</view>
					<view v-if="!standalone" class="db-icon-btn" @tap="toggleFullMode">
						<ui-icon :name="isFull ? 'collapse' : 'expand'" :size="32" color="#3B3E4A" />
					</view>
					<view class="db-icon-btn" @tap="onClose">
						<ui-icon name="close" :size="34" color="#6B7280" />
					</view>
				</view>
			</view>

			<!-- 消息画布 -->
			<scroll-view
				class="db-canvas"
				scroll-y
				:scroll-into-view="store.anchorId"
				:scroll-with-animation="true"
			>
				<view class="db-canvas__inner">
					<!-- 空态：角色问候语 + 3 条可点击提问卡（发出首条消息立即收起） -->
					<view v-if="messages.length === 0" class="db-empty">
						<view class="db-empty__emblem">
							<ui-icon name="spark" :size="48" color="#6E4BC4" />
						</view>
						<text class="db-empty__title">你好，我是小芬</text>
						<text class="db-empty__sub">{{ roleConfig.greeting }}</text>

						<view class="db-suggests">
							<view
								v-for="(q, qi) in roleConfig.suggestions"
								:key="qi"
								class="db-suggest"
								@tap="onTapSuggestion(q)"
							>
								<text class="db-suggest__text">{{ q }}</text>
								<ui-icon name="chev" :size="26" color="#9CA3AF" />
							</view>
						</view>

						<!-- 语音轻引导（微信小程序与体验模式 H5 均支持语音对话） -->
						<view
							v-if="voice.supported.value"
							class="db-empty__voice-hint"
							@tap="onQuickEnterVoice"
						>
							<ui-icon name="mic" :size="26" color="#6E4BC4" />
							<text class="db-empty__voice-text">试试点左下角话筒，按住直接开口问我</text>
						</view>
					</view>

					<!-- 对话流 -->
					<view
						v-for="m in messages"
						:id="'db-msg-' + m.id"
						:key="m.id"
						class="db-msg"
						:class="m.role === 'user' ? 'is-user' : 'is-bot'"
					>
						<!-- 用户气泡 -->
						<view v-if="m.role === 'user'" class="db-bubble-user">
							<text class="db-bubble-user__text" user-select>{{ m.content }}</text>
						</view>

						<!-- 小芬回复块 -->
						<view v-else class="db-bot-block">
							<!-- 豆包式折叠工具进度胶囊 -->
							<view
								v-if="hasToolProgress(m)"
								class="db-progress"
								:class="{ 'is-running': isToolRunning(m) }"
								@tap="onToggleTools(m)"
							>
								<view class="db-progress__head">
									<view
										class="db-progress__dot"
										:class="{ 'is-pulse': isToolRunning(m) }"
									></view>
									<text class="db-progress__summary">{{ toolSummaryText(m) }}</text>
									<ui-icon
										v-if="m.tools && m.tools.length"
										:name="m.toolsExpanded ? 'down' : 'chev'"
										:size="22"
										color="#6E4BC4"
									/>
								</view>
								<view
									v-if="m.toolsExpanded && m.tools && m.tools.length"
									class="db-progress__list"
								>
									<view
										v-for="(t, ti) in m.tools"
										:key="ti"
										class="db-progress__item"
									>
										<text class="db-progress__label">{{ t.label }}</text>
										<text class="db-progress__ms">
											{{
												t.ms != null
													? `${(t.ms / 1000).toFixed(1)}s`
													: t.done
														? "完成"
														: "查询中…"
											}}
										</text>
									</view>
								</view>
							</view>

							<!-- 思考中三点动画 -->
							<view v-if="m.typing && !m.content" class="db-bubble-bot is-thinking">
								<view class="db-dots">
									<view class="db-dots__item d1"></view>
									<view class="db-dots__item d2"></view>
									<view class="db-dots__item d3"></view>
								</view>
								<text class="db-thinking-text">小芬正在思考…</text>
							</view>

							<!-- 正文气泡（轻量 Markdown） -->
							<view
								v-else-if="m.content || m.stopped"
								class="db-bubble-bot"
								:class="{ 'is-error': m.isError }"
							>
								<ai-markdown v-if="m.content" :content="m.content" />
								<text v-if="m.stopped" class="db-stopped-tag">已停止生成</text>
							</view>

							<!-- 数据卡：metrics / list / detail -->
							<view
								v-for="(c, ci) in m.cards || []"
								:key="'c' + ci"
								class="db-card"
							>
								<text v-if="c.title" class="db-card__title">{{ c.title }}</text>
								<view v-if="c.type === 'metrics'" class="db-metrics">
									<view
										v-for="(it, ii) in c.items || []"
										:key="ii"
										class="db-metric"
									>
										<text class="db-metric__v">{{ it.value }}</text>
										<text class="db-metric__l">{{ it.label }}</text>
										<text v-if="it.delta" class="db-metric__d">{{ it.delta }}</text>
									</view>
								</view>
								<view v-else class="db-rows">
									<view
										v-for="(r, ri) in c.rows || []"
										:key="ri"
										class="db-row"
									>
										<text class="db-row__k">{{ r[0] }}</text>
										<text class="db-row__v">{{ r[1] }}</text>
									</view>
								</view>
							</view>

							<!-- 业务跳转动作按钮（点击自动收起弹层再跳转） -->
							<view v-if="m.actions && m.actions.length" class="db-actions">
								<view
									v-for="(a, ai) in m.actions"
									:key="ai"
									class="db-act-btn"
									@tap="store.goAction(a)"
								>
									<text class="db-act-btn__text">{{ a.label }}</text>
									<ui-icon name="chev" :size="22" color="#6E4BC4" />
								</view>
							</view>

							<!-- AI 回复底部极简操作条：复制 / 重新生成（或一键重试） -->
							<view v-if="!m.typing && !m.streaming" class="db-msg-ops">
								<view
									v-if="m.content"
									class="db-op-btn"
									@tap="onCopy(m.content)"
								>
									<ui-icon name="copy" :size="24" color="#86909C" />
									<text class="db-op-btn__text">复制</text>
								</view>
								<view
									class="db-op-btn"
									:class="{ 'is-disabled': sending }"
									@tap="onRetry(m.id)"
								>
									<ui-icon name="refresh" :size="24" color="#86909C" />
									<text class="db-op-btn__text">{{ m.isError ? "重试" : "重新生成" }}</text>
								</view>
							</view>
						</view>
					</view>

					<view id="chat-bottom" class="db-bottom-anchor"></view>
				</view>
			</scroll-view>

			<!-- 右滑转文字轻提示条（用户微调后发送或清空即收起） -->
			<view v-if="toTextBanner && !voice.voiceMode.value" class="db-totext-bar">
				<text class="db-totext-bar__text">已转为文字，可微调后发送</text>
				<view class="db-totext-bar__close" @tap="toTextBanner = false">
					<ui-icon name="close" :size="22" color="#6E4BC4" />
				</view>
			</view>

			<!-- 底部输入区（文字默认 / 话筒切按住直发 / 生成中切换为 ■ 停止生成） -->
			<view class="db-composer-wrap" :style="composerWrapStyle">
				<view class="db-composer" :class="{ 'is-voice': voice.voiceMode.value }">
					<!-- 话筒切语音模式（微信小程序录音可用或体验模式全端展示） -->
					<view
						v-if="voice.supported.value && !voice.voiceMode.value"
						class="db-composer__tool"
						@tap="voice.toggleVoiceMode()"
					>
						<ui-icon name="mic" :size="34" color="#4E5969" />
					</view>

					<!-- 语音模式：按住说话 · 松手直发（同时支持移动端触摸与 H5 鼠标按住体验） -->
					<template v-if="voice.voiceMode.value">
						<view class="db-composer__tool" @tap="voice.exitVoiceMode(true)">
							<ui-icon name="keyboard" :size="34" color="#4E5969" />
						</view>
						<view
							ref="holdBtnRef"
							class="db-voice-hold"
							:class="{
								'is-recording': voice.recording.value,
								'is-cancel': voice.recording.value && voice.cancelPending.value,
								'is-totext': voice.recording.value && voice.toTextPending.value,
								'is-busy': voice.voiceBusy.value,
							}"
							@touchstart.stop.prevent="onHoldTouchStart"
							@touchmove.stop.prevent="voice.onVoicePressMove"
							@touchend.stop="voice.onVoicePressEnd"
							@touchcancel.stop="voice.onVoicePressEnd"
						>
							<text class="db-voice-hold__text">{{ voice.voiceButtonLabel.value }}</text>
						</view>
					</template>

					<!-- 文字模式：输入框 -->
					<template v-else>
						<input
							v-model="store.input"
							class="db-input"
							placeholder="问小芬任何业务问题…"
							placeholder-class="db-input__ph"
							confirm-type="send"
							:focus="store.inputFocus"
							:disabled="sending || voice.transcribing.value"
							:adjust-position="false"
							@keyboardheightchange="onKb"
							@blur="onInputBlur"
							@confirm="onSend()"
						/>
					</template>

					<!-- 右侧主按钮：生成中切换为「■ 停止生成」，否则为发送键 -->
					<view
						v-if="sending"
						class="db-stop-btn"
						@tap="store.stopGeneration()"
					>
						<ui-icon name="stop" :size="24" color="#FFFFFF" fill />
						<text class="db-stop-btn__text">停止</text>
					</view>
					<view
						v-else-if="!voice.voiceMode.value"
						class="db-send-btn"
						:class="{ 'is-disabled': voice.transcribing.value || !store.input.trim() }"
						@tap="onSend()"
					>
						<ui-icon name="send" :size="28" color="#FFFFFF" />
					</view>
				</view>

				<text class="db-ai-foot">内容由 AI 生成，仅供参考</text>
			</view>

			<!-- 全屏左侧历史会话抽屉（今天 / 近 7 天 / 更早） -->
			<view v-if="isFull && store.drawerOpen" class="db-drawer-mask" @tap="store.toggleDrawer(false)">
				<view class="db-drawer" :style="drawerStyle" @tap.stop>
					<view class="db-drawer__head">
						<text class="db-drawer__title">历史对话</text>
						<view class="db-drawer__close" @tap="store.toggleDrawer(false)">
							<ui-icon name="close" :size="32" color="#6B7280" />
						</view>
					</view>

					<view class="db-drawer__new" @tap="onNewChat">
						<ui-icon name="plus" :size="28" color="#FFFFFF" />
						<text class="db-drawer__new-text">开启新对话</text>
					</view>

					<scroll-view class="db-drawer__list" scroll-y>
						<view v-if="groupedSessions.length === 0" class="db-drawer__empty">
							<text class="db-drawer__empty-text">暂无历史对话</text>
						</view>
						<view
							v-for="group in groupedSessions"
							:key="group.label"
							class="db-drawer__group"
						>
							<text class="db-drawer__group-label">{{ group.label }}</text>
							<view
								v-for="s in group.items"
								:key="s.id"
								class="db-drawer__item"
								:class="{ 'is-active': s.id === store.activeSessionId }"
								@tap="store.switchSession(s.id)"
							>
								<view class="db-drawer__item-main">
									<text class="db-drawer__item-title">{{ s.title }}</text>
									<text class="db-drawer__item-meta">{{ s.messages.length }} 条消息</text>
								</view>
								<view
									class="db-drawer__item-del"
									@tap.stop="store.deleteSession(s.id)"
								>
									<ui-icon name="trash" :size="26" color="#9CA3AF" />
								</view>
							</view>
						</view>
					</scroll-view>
				</view>
			</view>
		</view>

		<!-- 按住说话：全屏沉浸式聆听浮层（动态声波/涟漪 + 计时 + 手势提示；松手/取消/转写完成平滑淡出回到面板） -->
		<view
			v-if="voiceOverlayVisible"
			class="db-voice-full"
			:class="[
				`is-${voice.gesture.value}`,
				{
					'is-leaving': voiceOverlayLeaving,
					'is-transcribing': voice.transcribing.value,
				},
			]"
			:style="voiceOverlayStyle"
		>
			<view class="db-voice-full__glow"></view>

			<view class="db-voice-full__head">
				<view class="db-voice-full__badge">
					<ui-icon name="spark" :size="24" color="#FFFFFF" />
					<text class="db-voice-full__brand">小芬 · 语音输入</text>
				</view>
			</view>

			<view class="db-voice-full__stage">
				<view class="db-voice-full__ripple-wrap">
					<view v-if="voice.recording.value" class="db-voice-full__ripple r1"></view>
					<view v-if="voice.recording.value" class="db-voice-full__ripple r2"></view>
					<view v-if="voice.recording.value" class="db-voice-full__ripple r3"></view>
					<view class="db-voice-full__orb" :class="`is-${voice.gesture.value}`">
						<view
							v-if="voice.recording.value"
							class="db-voice-full__wave"
							:class="`is-${voice.gesture.value}`"
						>
							<view
								v-for="i in 7"
								:key="i"
								class="db-voice-full__wave-bar"
								:class="`b${i}`"
							></view>
						</view>
						<ui-icon v-else name="mic" :size="52" color="#FFFFFF" />
					</view>
				</view>

				<text v-if="voice.recording.value" class="db-voice-full__time">
					{{ voice.elapsedLabel.value }}
				</text>
				<text v-else class="db-voice-full__time is-transcribing">识别中</text>

				<text class="db-voice-full__status">
					{{
						voice.transcribing.value
							? "正在识别语音…"
							: voice.voiceButtonLabel.value
					}}
				</text>
			</view>

			<view class="db-voice-full__foot">
				<view v-if="voice.recording.value" class="db-voice-full__hints">
					<view
						class="db-voice-full__hint"
						:class="{ 'is-cancel-on': voice.gesture.value === 'cancel' }"
					>
						<text class="db-voice-full__hint-icon">↑</text>
						<text class="db-voice-full__hint-text">上滑取消</text>
					</view>
					<view
						class="db-voice-full__hint"
						:class="{ 'is-send-on': voice.gesture.value === 'send' }"
					>
						<text class="db-voice-full__hint-icon">●</text>
						<text class="db-voice-full__hint-text">松手直接发送</text>
					</view>
					<view
						class="db-voice-full__hint"
						:class="{ 'is-text-on': voice.gesture.value === 'to_text' }"
					>
						<text class="db-voice-full__hint-icon">→</text>
						<text class="db-voice-full__hint-text">右滑转文字</text>
					</view>
				</view>
				<text v-else class="db-voice-full__sub">请稍候，马上为你整理并回到对话</text>
			</view>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed, onUnmounted, ref, watch, watchEffect } from "vue";
import { storeToRefs } from "pinia";
import UiIcon from "/@/components/ui-icon.vue";
import AiMarkdown from "/@/components/ai-markdown.vue";
import ExperienceBar from "/@/components/experience-bar.vue";
import { useAiChatStore, type AiChatMessage } from "/@/stores/ai-chat";
import { useAiVoice } from "/@/hooks/useAiVoice";
import { router } from "/@/cool";
import { copyText } from "/@/utils/feedback";

const props = defineProps({
	/** 独立页（pages/ai/chat.vue）模式：常驻全屏、无遮罩、关闭执行返回 */
	standalone: { type: Boolean, default: false },
});

const store = useAiChatStore();
const { visible, mode, messages, sending, roleConfig, groupedSessions, input, inputFocus } =
	storeToRefs(store);

const panelVisible = computed(() => (props.standalone ? true : visible.value));
const isFull = computed(() => (props.standalone ? true : mode.value === "full"));

// ── 顶部安全区 & 微信胶囊按钮适配 ──
const safeMetrics = (() => {
	let statusBarHeight = 0;
	let capsuleRightReserve = 0;
	let navBarHeight = 44;
	try {
		const sys = uni.getSystemInfoSync();
		statusBarHeight = sys.statusBarHeight || 0;
		// #ifdef MP-WEIXIN
		const rect = (uni as any).getMenuButtonBoundingClientRect?.();
		if (rect && rect.height > 0 && sys.windowWidth > 0) {
			capsuleRightReserve = Math.ceil(sys.windowWidth - rect.left + 8);
			const gap = Math.max(0, rect.top - statusBarHeight);
			navBarHeight = Math.max(44, rect.height + gap * 2);
		}
		// #endif
	} catch {
		// ignore
	}
	return { statusBarHeight, capsuleRightReserve, navBarHeight };
})();

const statusPadStyle = computed(() =>
	safeMetrics.statusBarHeight ? `height: ${safeMetrics.statusBarHeight}px;` : ""
);

const headerStyle = computed(() => {
	if (!isFull.value) return "";
	const parts: string[] = [`min-height: ${safeMetrics.navBarHeight}px`];
	// 仅微信小程序全屏且未由 experience-bar 独立占行时，右侧避让胶囊
	if (safeMetrics.capsuleRightReserve > 0) {
		parts.push(`padding-right: ${safeMetrics.capsuleRightReserve}px`);
	}
	return parts.join("; ");
});

const drawerStyle = computed(() => {
	if (!safeMetrics.statusBarHeight) return "";
	return `padding-top: ${safeMetrics.statusBarHeight + 12}px;`;
});

// ── 键盘弹起动态顶起（adjust-position=false + keyboardheightchange） ──
const kbHeight = ref(0);

function onKb(e: any) {
	kbHeight.value = Number(e?.detail?.height || 0);
}

function onInputBlur() {
	kbHeight.value = 0;
	inputFocus.value = false;
}

const panelStyle = computed(() => {
	if (!isFull.value && kbHeight.value > 0) {
		// 半屏态改 bottom 平移整个弹层（不用 transform 以免与动画冲突）
		return `bottom: ${kbHeight.value}px;`;
	}
	return "";
});

const composerWrapStyle = computed(() => {
	if (isFull.value && kbHeight.value > 0) {
		return `padding-bottom: ${kbHeight.value + 8}px;`;
	}
	return "";
});

// ── 语音交互（瘦身版：松手直发 / 上滑取消 / 右滑转文字微调） ──
const toTextBanner = ref(false);
const holdBtnRef = ref<any>(null);
let holdTouchAt = 0;
let holdMouseActive = false;

const voice = useAiVoice({
	input,
	inputFocus,
	sending,
	send: (txt) => {
		toTextBanner.value = false;
		void store.send(txt);
	},
	onToText: (txt) => {
		store.input = txt;
		toTextBanner.value = true;
		voice.exitVoiceMode(true);
	},
	onEnterVoice: () => {
		kbHeight.value = 0;
		toTextBanner.value = false;
	},
});

// ── 全屏聆听浮层：起录/转写时覆盖全屏，松手/取消/转写完成后平滑淡出回到半屏面板 ──
const VOICE_OVERLAY_LEAVE_MS = 220;
const voiceOverlayVisible = ref(false);
const voiceOverlayLeaving = ref(false);
let voiceOverlayLeaveTimer: ReturnType<typeof setTimeout> | null = null;

function clearVoiceOverlayLeaveTimer() {
	if (voiceOverlayLeaveTimer) {
		clearTimeout(voiceOverlayLeaveTimer);
		voiceOverlayLeaveTimer = null;
	}
}

const voiceOverlayActive = computed(() => voice.recording.value || voice.transcribing.value);

const voiceOverlayStyle = computed(() => {
	const top = safeMetrics.statusBarHeight;
	return top ? `padding-top: ${top + 20}px;` : "";
});

watch(
	voiceOverlayActive,
	(active) => {
		if (active) {
			clearVoiceOverlayLeaveTimer();
			voiceOverlayLeaving.value = false;
			voiceOverlayVisible.value = true;
			return;
		}
		if (!voiceOverlayVisible.value) return;
		clearVoiceOverlayLeaveTimer();
		voiceOverlayLeaving.value = true;
		voiceOverlayLeaveTimer = setTimeout(() => {
			voiceOverlayVisible.value = false;
			voiceOverlayLeaving.value = false;
			voiceOverlayLeaveTimer = null;
		}, VOICE_OVERLAY_LEAVE_MS);
	},
	{ immediate: true }
);

function onHoldTouchStart(e: any) {
	holdTouchAt = Date.now();
	voice.onVoicePressStart(e);
}

function onHoldWindowMouseMove(e: MouseEvent) {
	if (!holdMouseActive) return;
	voice.onVoicePressMove(e);
}

function onHoldWindowMouseUp(e: MouseEvent) {
	if (!holdMouseActive) return;
	holdMouseActive = false;
	detachHoldMouse();
	voice.onVoicePressEnd(e);
}

function detachHoldMouse() {
	// #ifdef H5
	if (typeof window !== "undefined") {
		window.removeEventListener("mousemove", onHoldWindowMouseMove);
		window.removeEventListener("mouseup", onHoldWindowMouseUp);
	}
	// #endif
}

function onHoldMouseDown(e: MouseEvent) {
	// #ifdef H5
	if (Date.now() - holdTouchAt < 500) return;
	if (e.button !== 0) return;
	e.preventDefault();
	holdMouseActive = true;
	voice.onVoicePressStart(e);
	if (typeof window !== "undefined") {
		window.addEventListener("mousemove", onHoldWindowMouseMove);
		window.addEventListener("mouseup", onHoldWindowMouseUp);
	}
	// #endif
}

// #ifdef H5
// uni-app H5 的 <uni-view> 不会透传 Vue 层的 @mousedown，直接绑定原生 DOM mousedown
watchEffect((onCleanup) => {
	const raw = holdBtnRef.value;
	const el: HTMLElement | null = raw?.$el || (raw instanceof HTMLElement ? raw : null);
	if (!el || typeof el.addEventListener !== "function") return;
	el.addEventListener("mousedown", onHoldMouseDown);
	onCleanup(() => {
		el.removeEventListener("mousedown", onHoldMouseDown);
	});
});
// #endif

function onQuickEnterVoice() {
	voice.enterVoiceMode();
}

watch(panelVisible, (v) => {
	if (!v) {
		detachHoldMouse();
		holdMouseActive = false;
		voice.cancelOnClose();
		toTextBanner.value = false;
		kbHeight.value = 0;
		clearVoiceOverlayLeaveTimer();
		voiceOverlayVisible.value = false;
		voiceOverlayLeaving.value = false;
	} else {
		store.scrollToBottom();
	}
});

watch(
	() => store.input,
	(val) => {
		if (!val) toTextBanner.value = false;
	}
);

onUnmounted(() => {
	detachHoldMouse();
	clearVoiceOverlayLeaveTimer();
	voice.dispose();
});

function onGlobalTouchMove(e: any) {
	if (voice.recording.value) voice.onVoicePressMove(e);
}

function onGlobalTouchEnd(e: any) {
	if (voice.recording.value) voice.onVoicePressEnd(e);
}

function onSend() {
	if (sending.value || voice.transcribing.value) return;
	const val = store.input.trim();
	if (!val) return;
	toTextBanner.value = false;
	void store.send();
}

function onTapSuggestion(q: string) {
	void store.send(q);
}

function onNewChat() {
	store.createSession();
}

function toggleFullMode() {
	store.setMode(isFull.value ? "half" : "full");
}

function onClose() {
	voice.cancelOnClose();
	kbHeight.value = 0;
	if (props.standalone) {
		router.back();
		return;
	}
	store.close();
}

function onCopy(text: string) {
	copyText(text, "已复制");
}

function onRetry(msgId: number) {
	if (sending.value) return;
	store.retryMessage(msgId);
}

// ── 工具调用折叠进度条 helpers ──
function hasToolProgress(m: AiChatMessage): boolean {
	return Boolean(m.stage || (m.tools && m.tools.length > 0));
}

function isToolRunning(m: AiChatMessage): boolean {
	if (m.stage) return true;
	if (m.tools && m.tools.some((t) => !t.done)) return true;
	return false;
}

function toolSummaryText(m: AiChatMessage): string {
	if (m.stage) return m.stage;
	const tools = m.tools || [];
	const running = tools.find((t) => !t.done);
	if (running) return `正在${running.label}…`;
	const totalMs = tools.reduce((sum, t) => sum + (t.ms || 0), 0);
	const secText = totalMs > 0 ? ` · ${(totalMs / 1000).toFixed(1)}s` : "";
	return `已查询 ${tools.length} 项业务数据${secText}`;
}

function onToggleTools(m: AiChatMessage) {
	if (!m.tools || !m.tools.length) return;
	store.toggleMessageTools(m.id);
}
</script>

<style lang="scss" scoped>
.db-root {
	position: fixed;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	z-index: 950;
	font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif;

	&.is-standalone {
		position: relative;
		width: 100%;
		height: 100vh;
		z-index: 1;
	}
}

.db-scrim {
	position: absolute;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	background: rgba(17, 24, 39, 0.34);
	backdrop-filter: blur(4px);
	-webkit-backdrop-filter: blur(4px);
}

.db-panel {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	height: 76vh;
	max-height: 88vh;
	display: flex;
	flex-direction: column;
	background: #ffffff;
	border-radius: 36rpx 36rpx 0 0;
	box-shadow: 0 -16rpx 56rpx rgba(17, 24, 39, 0.12);
	overflow: hidden;
	transition: height 0.24s cubic-bezier(0.2, 0.8, 0.2, 1),
		border-radius 0.24s ease,
		bottom 0.22s ease-out;

	&.is-full {
		top: 0;
		height: 100vh;
		max-height: 100vh;
		border-radius: 0;
		box-shadow: none;
	}
}

.db-status-pad {
	flex: none;
	background: #ffffff;
}

.db-handle-wrap {
	flex: none;
	padding: 16rpx 0 6rpx;
	display: flex;
	justify-content: center;
}

.db-handle {
	width: 68rpx;
	height: 8rpx;
	border-radius: 999rpx;
	background: #e2e4ec;
}

.db-header {
	flex: none;
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 10rpx 24rpx 18rpx;
	background: #ffffff;
	border-bottom: 1rpx solid #f0f1f6;
	box-sizing: border-box;

	&.is-full {
		padding-top: 8rpx;
		padding-bottom: 12rpx;
	}
}

.db-header__left {
	display: flex;
	align-items: center;
	gap: 10rpx;
	min-width: 0;
	flex: 1;
}

.db-brand {
	display: flex;
	align-items: center;
	gap: 12rpx;
	min-width: 0;
}

.db-avatar {
	width: 52rpx;
	height: 52rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #7c5ce0, #6e4bc4);
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
	box-shadow: 0 4rpx 14rpx rgba(110, 75, 196, 0.28);
}

.db-name {
	font-size: 30rpx;
	font-weight: 600;
	color: #161823;
	flex: none;
}

.db-role-pill {
	padding: 4rpx 14rpx;
	border-radius: 999rpx;
	background: #f4f0fc;
	border: 1rpx solid #e4dbf9;
	max-width: 240rpx;
	overflow: hidden;
}

.db-role-pill__text {
	font-size: 20rpx;
	font-weight: 500;
	color: #6e4bc4;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	display: block;
}

.db-header__right {
	display: flex;
	align-items: center;
	gap: 6rpx;
	flex: none;
}

.db-icon-btn {
	width: 64rpx;
	height: 64rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;

	&:active {
		background: #f3f4f8;
	}
}

// ── 消息画布 ──
.db-canvas {
	flex: 1;
	min-height: 0;
	background: #fafbfd;
}

.db-canvas__inner {
	padding: 24rpx 28rpx 16rpx;
	box-sizing: border-box;
}

.db-bottom-anchor {
	height: 24rpx;
}

// ── 空态欢迎与 3 条推荐提问卡 ──
.db-empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 42rpx 12rpx 20rpx;
}

.db-empty__emblem {
	width: 96rpx;
	height: 96rpx;
	border-radius: 30rpx;
	background: #f4f0fc;
	border: 1rpx solid #e6defa;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 20rpx;
}

.db-empty__title {
	font-size: 36rpx;
	font-weight: 600;
	color: #161823;
}

.db-empty__sub {
	margin-top: 12rpx;
	font-size: 25rpx;
	line-height: 1.55;
	color: #6b7280;
	text-align: center;
	max-width: 560rpx;
}

.db-suggests {
	width: 100%;
	margin-top: 34rpx;
	display: flex;
	flex-direction: column;
	gap: 16rpx;
}

.db-suggest {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16rpx;
	padding: 24rpx 28rpx;
	background: #ffffff;
	border: 1rpx solid #eceef4;
	border-radius: 24rpx;
	box-shadow: 0 4rpx 16rpx rgba(17, 24, 39, 0.03);

	&:active {
		background: #f6f3fd;
		border-color: #dfd6f6;
	}
}

.db-suggest__text {
	flex: 1;
	font-size: 26rpx;
	color: #1f2329;
	font-weight: 500;
	line-height: 1.4;
}

.db-empty__voice-hint {
	margin-top: 26rpx;
	padding: 12rpx 22rpx;
	border-radius: 999rpx;
	background: #f4f0fc;
	border: 1rpx solid #e4dbf9;
	display: inline-flex;
	align-items: center;
	gap: 8rpx;

	&:active {
		background: #ebe3fa;
	}
}

.db-empty__voice-text {
	font-size: 22rpx;
	color: #5b38b2;
	font-weight: 500;
}

// ── 消息气泡 ──
.db-msg {
	display: flex;
	flex-direction: column;
	margin-bottom: 24rpx;

	&.is-user {
		align-items: flex-end;
	}

	&.is-bot {
		align-items: flex-start;
	}
}

.db-bubble-user {
	max-width: 82%;
	padding: 20rpx 26rpx;
	border-radius: 28rpx 28rpx 8rpx 28rpx;
	background: #6e4bc4;
	color: #ffffff;
	box-shadow: 0 6rpx 18rpx rgba(110, 75, 196, 0.2);
}

.db-bubble-user__text {
	font-size: 27rpx;
	line-height: 1.55;
	white-space: pre-wrap;
	word-break: break-word;
}

.db-bot-block {
	width: 100%;
	max-width: 96%;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
}

// ── 豆包式折叠工具进度条 ──
.db-progress {
	margin-bottom: 12rpx;
	padding: 10rpx 18rpx;
	border-radius: 20rpx;
	background: #f4f0fc;
	border: 1rpx solid #e6defa;
	max-width: 100%;
	box-sizing: border-box;
}

.db-progress__head {
	display: flex;
	align-items: center;
	gap: 10rpx;
}

.db-progress__dot {
	width: 12rpx;
	height: 12rpx;
	border-radius: 50%;
	background: #6e4bc4;
	flex: none;

	&.is-pulse {
		animation: dbPulse 1.1s ease-in-out infinite;
	}
}

.db-progress__summary {
	font-size: 22rpx;
	color: #5b38b2;
	font-weight: 500;
}

.db-progress__list {
	margin-top: 10rpx;
	padding-top: 10rpx;
	border-top: 1rpx solid #e6defa;
	display: flex;
	flex-direction: column;
	gap: 6rpx;
}

.db-progress__item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 24rpx;
	font-size: 21rpx;
}

.db-progress__label {
	color: #4b5563;
}

.db-progress__ms {
	color: #6e4bc4;
	flex: none;
}

// ── 助手正文气泡 ──
.db-bubble-bot {
	width: 100%;
	padding: 22rpx 26rpx;
	border-radius: 8rpx 28rpx 28rpx 28rpx;
	background: #ffffff;
	border: 1rpx solid #eceef4;
	box-shadow: 0 4rpx 14rpx rgba(17, 24, 39, 0.03);
	box-sizing: border-box;

	&.is-thinking {
		width: auto;
		display: inline-flex;
		align-items: center;
		gap: 14rpx;
		padding: 18rpx 24rpx;
	}

	&.is-error {
		background: #fff5f5;
		border-color: #fecaca;
	}
}

.db-dots {
	display: flex;
	align-items: center;
	gap: 8rpx;
}

.db-dots__item {
	width: 10rpx;
	height: 10rpx;
	border-radius: 50%;
	background: #6e4bc4;
	animation: dbBounce 1.1s ease-in-out infinite;

	&.d2 {
		animation-delay: 0.16s;
	}

	&.d3 {
		animation-delay: 0.32s;
	}
}

.db-thinking-text {
	font-size: 24rpx;
	color: #6b7280;
}

.db-stopped-tag {
	display: inline-block;
	margin-top: 10rpx;
	padding: 4rpx 12rpx;
	border-radius: 8rpx;
	background: #f3f4f6;
	font-size: 21rpx;
	color: #86909c;
}

// ── 数据卡 ──
.db-card {
	margin-top: 12rpx;
	width: 100%;
	padding: 20rpx 24rpx;
	border-radius: 24rpx;
	background: #ffffff;
	border: 1rpx solid #e7e1f7;
	box-sizing: border-box;
}

.db-card__title {
	display: block;
	margin-bottom: 12rpx;
	font-size: 23rpx;
	font-weight: 600;
	color: #4b5563;
}

.db-metrics {
	display: flex;
	flex-wrap: wrap;
	gap: 16rpx 0;
}

.db-metric {
	width: 33.33%;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	padding-right: 8rpx;
}

.db-metric__v {
	font-size: 32rpx;
	font-weight: 600;
	color: #6e4bc4;
	line-height: 1.2;
}

.db-metric__l {
	margin-top: 4rpx;
	font-size: 21rpx;
	color: #6b7280;
}

.db-metric__d {
	margin-top: 2rpx;
	font-size: 20rpx;
	color: #059669;
}

.db-rows {
	display: flex;
	flex-direction: column;
}

.db-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 20rpx;
	padding: 10rpx 0;
	font-size: 24rpx;

	& + .db-row {
		border-top: 1rpx solid #f3f4f8;
	}
}

.db-row__k {
	color: #1f2329;
	font-weight: 500;
}

.db-row__v {
	color: #6b7280;
	text-align: right;
}

// ── 业务跳转动作按钮 ──
.db-actions {
	display: flex;
	flex-wrap: wrap;
	gap: 12rpx;
	margin-top: 14rpx;
}

.db-act-btn {
	display: inline-flex;
	align-items: center;
	gap: 6rpx;
	padding: 14rpx 24rpx;
	border-radius: 999rpx;
	background: #f4f0fc;
	border: 1rpx solid #ddd3f8;

	&:active {
		background: #ebe3fa;
	}
}

.db-act-btn__text {
	font-size: 24rpx;
	font-weight: 500;
	color: #6e4bc4;
	line-height: 1;
}

// ── AI 回复极简操作条 ──
.db-msg-ops {
	display: flex;
	align-items: center;
	gap: 22rpx;
	margin-top: 10rpx;
	padding-left: 6rpx;
}

.db-op-btn {
	display: inline-flex;
	align-items: center;
	gap: 6rpx;
	padding: 6rpx 10rpx;
	border-radius: 12rpx;

	&:active {
		background: #eef0f6;
	}

	&.is-disabled {
		opacity: 0.45;
	}
}

.db-op-btn__text {
	font-size: 22rpx;
	color: #86909c;
}

// ── 全屏沉浸式聆听浮层（覆盖全屏，松手/取消/转写完成平滑淡出） ──
.db-voice-full {
	position: fixed;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	z-index: 1100;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: space-between;
	padding: 96rpx 48rpx calc(84rpx + constant(safe-area-inset-bottom));
	padding: 96rpx 48rpx calc(84rpx + env(safe-area-inset-bottom));
	box-sizing: border-box;
	overflow: hidden;
	background-color: #1a1435;
	color: #ffffff;
	transition: background-color 0.22s ease;
	animation: dbVoiceOverlayIn 0.26s cubic-bezier(0.2, 0.8, 0.2, 1) both;

	&.is-leaving {
		pointer-events: none;
		animation: dbVoiceOverlayOut 0.22s ease-in both;
	}

	&.is-cancel {
		background-color: #3a121d;
	}

	&.is-to_text {
		background-color: #191a45;
	}
}

.db-voice-full__glow {
	position: absolute;
	left: 50%;
	top: 40%;
	width: 760rpx;
	height: 760rpx;
	margin: -380rpx 0 0 -380rpx;
	border-radius: 50%;
	background: radial-gradient(circle, rgba(124, 92, 224, 0.42) 0%, rgba(124, 92, 224, 0) 70%);
	pointer-events: none;
	transition: background 0.22s ease;
}

.db-voice-full.is-cancel .db-voice-full__glow {
	background: radial-gradient(circle, rgba(239, 68, 68, 0.4) 0%, rgba(239, 68, 68, 0) 70%);
}

.db-voice-full.is-to_text .db-voice-full__glow {
	background: radial-gradient(circle, rgba(99, 102, 241, 0.42) 0%, rgba(99, 102, 241, 0) 70%);
}

.db-voice-full__head {
	position: relative;
	z-index: 1;
	display: flex;
	justify-content: center;
}

.db-voice-full__badge {
	display: inline-flex;
	align-items: center;
	gap: 10rpx;
	padding: 12rpx 26rpx;
	border-radius: 999rpx;
	background: rgba(255, 255, 255, 0.12);
	border: 1rpx solid rgba(255, 255, 255, 0.16);
}

.db-voice-full__brand {
	font-size: 24rpx;
	font-weight: 500;
	color: rgba(255, 255, 255, 0.9);
	letter-spacing: 1rpx;
}

.db-voice-full__stage {
	position: relative;
	z-index: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
}

.db-voice-full__ripple-wrap {
	position: relative;
	width: 360rpx;
	height: 360rpx;
	display: flex;
	align-items: center;
	justify-content: center;
}

.db-voice-full__ripple {
	position: absolute;
	left: 50%;
	top: 50%;
	width: 220rpx;
	height: 220rpx;
	margin: -110rpx 0 0 -110rpx;
	border-radius: 50%;
	border: 2rpx solid rgba(190, 170, 255, 0.6);
	animation: dbVoiceRipple 2.1s ease-out infinite;

	&.r2 {
		animation-delay: 0.7s;
	}

	&.r3 {
		animation-delay: 1.4s;
	}
}

.db-voice-full.is-cancel .db-voice-full__ripple {
	border-color: rgba(248, 113, 113, 0.62);
}

.db-voice-full__orb {
	position: relative;
	z-index: 1;
	width: 220rpx;
	height: 220rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #8b6cf0, #5b38b2);
	display: flex;
	align-items: center;
	justify-content: center;
	box-shadow: 0 0 70rpx rgba(124, 92, 224, 0.62);
	transition: background 0.2s ease, box-shadow 0.2s ease;
	animation: dbVoiceOrbPulse 1.8s ease-in-out infinite;

	&.is-cancel {
		background: linear-gradient(135deg, #f87171, #dc2626);
		box-shadow: 0 0 70rpx rgba(220, 38, 38, 0.62);
	}

	&.is-to_text {
		background: linear-gradient(135deg, #818cf8, #4338ca);
		box-shadow: 0 0 70rpx rgba(67, 56, 202, 0.62);
	}
}

.db-voice-full__wave {
	height: 110rpx;
	display: flex;
	align-items: center;
	gap: 12rpx;
}

.db-voice-full__wave-bar {
	width: 10rpx;
	height: 90rpx;
	border-radius: 999rpx;
	background: #ffffff;
	transform-origin: center;
	animation: dbVoiceBar 0.86s ease-in-out infinite;

	&.b1 {
		height: 42rpx;
		animation-delay: 0s;
	}
	&.b2 {
		height: 66rpx;
		animation-delay: 0.12s;
	}
	&.b3 {
		height: 86rpx;
		animation-delay: 0.24s;
	}
	&.b4 {
		height: 104rpx;
		animation-delay: 0.36s;
	}
	&.b5 {
		height: 82rpx;
		animation-delay: 0.48s;
	}
	&.b6 {
		height: 60rpx;
		animation-delay: 0.6s;
	}
	&.b7 {
		height: 40rpx;
		animation-delay: 0.72s;
	}
}

.db-voice-full__time {
	margin-top: 32rpx;
	font-size: 68rpx;
	line-height: 1;
	font-weight: 600;
	color: #ffffff;
	font-variant-numeric: tabular-nums;
	letter-spacing: 3rpx;

	&.is-transcribing {
		font-size: 44rpx;
		letter-spacing: 6rpx;
		color: rgba(255, 255, 255, 0.85);
	}
}

.db-voice-full__status {
	margin-top: 22rpx;
	font-size: 30rpx;
	font-weight: 500;
	color: rgba(255, 255, 255, 0.86);
	text-align: center;
}

.db-voice-full__foot {
	position: relative;
	z-index: 1;
	width: 100%;
	display: flex;
	flex-direction: column;
	align-items: center;
}

.db-voice-full__hints {
	width: 100%;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 14rpx;
}

.db-voice-full__hint {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8rpx;
	padding: 20rpx 8rpx;
	border-radius: 28rpx;
	background: rgba(255, 255, 255, 0.08);
	border: 1rpx solid rgba(255, 255, 255, 0.12);
	transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;

	&.is-send-on {
		background: rgba(255, 255, 255, 0.2);
		border-color: rgba(255, 255, 255, 0.46);
		transform: translateY(-6rpx);
	}

	&.is-cancel-on {
		background: rgba(220, 38, 38, 0.3);
		border-color: rgba(248, 113, 113, 0.9);
		transform: translateY(-6rpx);
	}

	&.is-text-on {
		background: rgba(99, 102, 241, 0.36);
		border-color: rgba(165, 180, 252, 0.9);
		transform: translateY(-6rpx);
	}
}

.db-voice-full__hint-icon {
	font-size: 32rpx;
	line-height: 1;
	color: #ffffff;
}

.db-voice-full__hint-text {
	font-size: 22rpx;
	font-weight: 500;
	color: rgba(255, 255, 255, 0.82);
	white-space: nowrap;
}

.db-voice-full__sub {
	font-size: 25rpx;
	color: rgba(255, 255, 255, 0.62);
	text-align: center;
}

@keyframes dbVoiceOverlayIn {
	from {
		opacity: 0;
		transform: scale(1.04);
	}
	to {
		opacity: 1;
		transform: scale(1);
	}
}

@keyframes dbVoiceOverlayOut {
	from {
		opacity: 1;
		transform: scale(1);
	}
	to {
		opacity: 0;
		transform: scale(0.96);
	}
}

@keyframes dbVoiceRipple {
	0% {
		transform: scale(1);
		opacity: 0.75;
	}
	100% {
		transform: scale(1.85);
		opacity: 0;
	}
}

@keyframes dbVoiceOrbPulse {
	0%,
	100% {
		transform: scale(1);
	}
	50% {
		transform: scale(1.05);
	}
}

@keyframes dbVoiceBar {
	0%,
	100% {
		transform: scaleY(0.42);
	}
	50% {
		transform: scaleY(1);
	}
}

.db-totext-bar {
	flex: none;
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 10rpx 28rpx;
	background: #f4f0fc;
	border-top: 1rpx solid #e6defa;
}

.db-totext-bar__text {
	font-size: 22rpx;
	color: #5b38b2;
	font-weight: 500;
}

.db-totext-bar__close {
	width: 40rpx;
	height: 40rpx;
	display: flex;
	align-items: center;
	justify-content: center;
}

// ── 输入栏 ──
.db-composer-wrap {
	flex: none;
	padding: 14rpx 24rpx calc(12rpx + constant(safe-area-inset-bottom));
	padding: 14rpx 24rpx calc(12rpx + env(safe-area-inset-bottom));
	background: #ffffff;
	border-top: 1rpx solid #f0f1f6;
}

.db-composer {
	display: flex;
	align-items: center;
	gap: 12rpx;
	padding: 10rpx 12rpx;
	border-radius: 999rpx;
	background: #f5f6fa;
	border: 1rpx solid #e8eaf2;
}

.db-composer__tool {
	width: 60rpx;
	height: 60rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;

	&:active {
		background: #e9ebf2;
	}
}

.db-input {
	flex: 1;
	min-width: 0;
	height: 60rpx;
	line-height: 60rpx;
	padding: 0 10rpx;
	font-size: 27rpx;
	color: #1f2329;
}

.db-input__ph {
	color: #9ca3af;
}

.db-voice-hold {
	flex: 1;
	min-width: 0;
	height: 64rpx;
	border-radius: 999rpx;
	background: #6e4bc4;
	display: flex;
	align-items: center;
	justify-content: center;

	&.is-recording {
		background: #5b38b2;
	}

	&.is-cancel {
		background: #dc2626;
	}

	&.is-totext {
		background: #4338ca;
	}

	&.is-busy {
		opacity: 0.55;
	}
}

.db-voice-hold__text {
	font-size: 26rpx;
	font-weight: 500;
	color: #ffffff;
}

.db-send-btn {
	width: 64rpx;
	height: 64rpx;
	border-radius: 50%;
	background: #6e4bc4;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;

	&.is-disabled {
		opacity: 0.4;
	}
}

.db-stop-btn {
	height: 64rpx;
	padding: 0 22rpx;
	border-radius: 999rpx;
	background: #1f2329;
	display: inline-flex;
	align-items: center;
	gap: 8rpx;
	flex: none;
}

.db-stop-btn__text {
	font-size: 24rpx;
	font-weight: 500;
	color: #ffffff;
}

.db-ai-foot {
	display: block;
	margin-top: 10rpx;
	text-align: center;
	font-size: 19rpx;
	color: #b5bcc7;
}

// ── 历史会话抽屉 ──
.db-drawer-mask {
	position: absolute;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	z-index: 120;
	background: rgba(17, 24, 39, 0.36);
	display: flex;
}

.db-drawer {
	width: 76vw;
	max-width: 580rpx;
	height: 100%;
	background: #ffffff;
	display: flex;
	flex-direction: column;
	padding: 28rpx 24rpx calc(24rpx + env(safe-area-inset-bottom));
	box-sizing: border-box;
	box-shadow: 16rpx 0 48rpx rgba(17, 24, 39, 0.14);
}

.db-drawer__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 20rpx;
}

.db-drawer__title {
	font-size: 32rpx;
	font-weight: 600;
	color: #161823;
}

.db-drawer__close {
	width: 56rpx;
	height: 56rpx;
	display: flex;
	align-items: center;
	justify-content: center;
}

.db-drawer__new {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 10rpx;
	height: 76rpx;
	border-radius: 22rpx;
	background: #6e4bc4;
	margin-bottom: 24rpx;

	&:active {
		opacity: 0.9;
	}
}

.db-drawer__new-text {
	font-size: 26rpx;
	font-weight: 500;
	color: #ffffff;
}

.db-drawer__list {
	flex: 1;
	min-height: 0;
}

.db-drawer__empty {
	padding: 64rpx 0;
	text-align: center;
}

.db-drawer__empty-text {
	font-size: 24rpx;
	color: #9ca3af;
}

.db-drawer__group {
	margin-bottom: 22rpx;
}

.db-drawer__group-label {
	display: block;
	padding: 8rpx 12rpx;
	font-size: 22rpx;
	color: #86909c;
	font-weight: 500;
}

.db-drawer__item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12rpx;
	padding: 18rpx 16rpx;
	border-radius: 18rpx;
	margin-top: 6rpx;

	&.is-active {
		background: #f4f0fc;
	}

	&:active {
		background: #f3f4f8;
	}
}

.db-drawer__item-main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 4rpx;
}

.db-drawer__item-title {
	font-size: 26rpx;
	color: #1f2329;
	font-weight: 500;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.db-drawer__item-meta {
	font-size: 21rpx;
	color: #9ca3af;
}

.db-drawer__item-del {
	width: 52rpx;
	height: 52rpx;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;

	&:active {
		background: #fee2e2;
	}
}

@keyframes dbPulse {
	0%,
	100% {
		opacity: 1;
		transform: scale(1);
	}
	50% {
		opacity: 0.35;
		transform: scale(0.8);
	}
}

@keyframes dbBounce {
	0%,
	80%,
	100% {
		transform: scale(0.65);
		opacity: 0.45;
	}
	40% {
		transform: scale(1);
		opacity: 1;
	}
}

@keyframes dbWave {
	0%,
	100% {
		transform: scaleY(0.5);
	}
	50% {
		transform: scaleY(1);
	}
}
</style>

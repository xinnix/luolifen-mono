<template>
	<view v-if="visible" class="xf-overlay">
		<view class="xf-scrim" @tap="close"></view>
		<!-- 长按说话中央浮层:挂 xf-overlay(scrim 与面板之间,z-index 内部最高) -->
		<VoiceHoldOverlay :recording="recording" :cancel="cancelPending" />
		<view class="xf-sheet" :style="kbStyle">
			<view class="xf-handle"></view>

			<view class="xf-head">
				<view class="xf-mark">
					<ui-icon name="spark" :size="36" color="#2A2A2E" />
				</view>
				<view class="xf-head__main">
					<text class="xf-head__name">小芬</text>
					<text class="xf-head__sub">{{ subtitle }}</text>
				</view>
				<view class="xf-close" @tap="close">
					<ui-icon name="close" :size="36" color="#8A8A92" />
				</view>
			</view>

			<scroll-view
				class="xf-msgs"
				scroll-y
				:scroll-into-view="anchorId"
				:scroll-with-animation="true"
			>
				<view
					v-for="m in messages"
					:id="'msg' + m.id"
					:key="m.id"
					class="xf-msg"
					:class="m.role === 'user' ? 'is-user' : 'is-bot'"
				>
					<!-- 用户气泡 -->
					<view v-if="m.role === 'user'" class="xf-bubble">
						<text user-select>{{ m.content }}</text>
					</view>

					<!-- 助手块:阶段提示 → 工具标签行 → 正文 → 数据卡 → 跳转动作 -->
					<view v-else class="xf-assist">
						<view v-if="m.stage" class="xf-stage">
							<text>{{ m.stage }}</text>
						</view>

						<view v-if="m.tools && m.tools.length" class="xf-tools">
							<view v-for="(t, ti) in m.tools" :key="ti" class="xf-tool">
								<ui-icon name="spark" :size="20" color="#6E47B0" />
								<text>{{ t.label }}{{ t.ms != null ? ` · ${(t.ms / 1000).toFixed(1)} 秒` : "" }}</text>
							</view>
						</view>

						<view v-if="m.typing" class="xf-bubble is-typing">
							<text>正在思考…</text>
						</view>
						<view v-else-if="m.content" class="xf-bubble" :class="{ 'is-error': m.isError }">
							<text user-select>{{ m.content }}</text>
						</view>

						<!-- 数据卡三型:metrics 大数字 / list、detail 键值 -->
						<view v-for="(c, ci) in m.cards || []" :key="'c' + ci" class="xf-cardish">
							<text v-if="c.title" class="xf-cardish__title">{{ c.title }}</text>
							<view v-if="c.type === 'metrics'" class="xf-metrics">
								<view v-for="(it, ii) in c.items || []" :key="ii" class="xf-metric">
									<text class="xf-metric__v">{{ it.value }}</text>
									<text class="xf-metric__l">{{ it.label }}</text>
									<text v-if="it.delta" class="xf-metric__d">{{ it.delta }}</text>
								</view>
							</view>
							<view v-else class="xf-cardish__rows">
								<view v-for="(r, ri) in c.rows || []" :key="ri" class="xf-cardish__row">
									<text class="xf-cardish__k">{{ r[0] }}</text>
									<text class="xf-cardish__v">{{ r[1] }}</text>
								</view>
							</view>
						</view>

						<!-- 跳转动作(白名单映射,越权 key 忽略) -->
						<view v-if="m.actions && m.actions.length" class="xf-actions">
							<view v-for="(a, ai) in m.actions" :key="ai" class="xf-act" @tap="goAction(a)">
								<text>{{ a.label }}</text>
							</view>
						</view>
					</view>
				</view>

				<view id="chat-bottom" class="xf-msgs__pad"></view>
			</scroll-view>

			<view class="xf-chips">
				<view v-for="(c, ci) in chips" :key="ci" class="xf-chip" @tap="tapChip(c)">
					{{ c.label }}
				</view>
			</view>

			<view class="xf-composer">
				<!-- #ifdef MP-WEIXIN -->
				<view class="xf-mic" @tap="onMicHintTap">
					<ui-icon name="mic" :size="32" color="#8A8A92" />
				</view>
				<view
					class="xf-input-wrap"
					@longpress="beginVoice"
					@touchmove="moveHold"
					@touchend="endHold"
					@touchcancel="endHold"
				>
					<input
						v-model="input"
						class="xf-input"
						placeholder="可按住转文字"
						placeholder-class="xf-input__ph"
						confirm-type="send"
						:focus="inputFocus"
						:disabled="sending || transcribing"
						:adjust-position="false"
						@keyboardheightchange="onKb"
						@confirm="send()"
						@longpress="beginVoice"
						@touchmove="moveHold"
						@touchend="endHold"
						@touchcancel="endHold"
					/>
					<!-- 透明拦截层:盖住 input 承接手势(按住计时起录/快速抬起点按聚焦),input 不再是触摸目标 -->
					<view
						class="input-intercept"
						@touchstart="onInterceptTouchStart"
						@touchmove="moveHold"
						@touchend="onInterceptTouchEnd"
						@touchcancel="onInterceptTouchCancel"
					/>
				</view>
				<!-- #endif -->
				<!-- #ifndef MP-WEIXIN -->
				<input
					v-model="input"
					class="xf-input"
					placeholder="也可以自己打字"
					placeholder-class="xf-input__ph"
					confirm-type="send"
					:focus="inputFocus"
					:disabled="sending"
					:adjust-position="false"
					@keyboardheightchange="onKb"
					@confirm="send()"
				/>
				<!-- #endif -->
				<view class="xf-send" :class="{ 'is-busy': sending }" @tap="send()">
					<ui-icon name="send" :size="30" color="#FFFFFF" />
				</view>
			</view>

			<text class="xf-ai-line">内容由 AI 生成，请确认后再发送</text>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed, nextTick, ref, watch } from "vue";
import { onUnload } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import VoiceHoldOverlay from "/@/components/voice-hold-overlay.vue";
import { toast } from "/@/utils/feedback";
import { useAiChat } from "/@/hooks/useAiChat";
import { useVoiceInput } from "/@/hooks/useVoiceInput";

/**
 * 问小芬产线半屏弹层(交互对齐 1204 设计稿):
 * 拖拽条 + 小芬头像头(角色化副标题) + 问候气泡 + 示例问题 chips +
 * 麦克风/输入框/圆形发送键 + AI 合成声明行。
 * 会话逻辑在 useAiChat(与 /pages/ai/chat 整页共用),本组件只管布局与键盘顶起。
 *
 * 键盘:input 关掉原生顶页(adjust-position=false),监听 keyboardheightchange
 * 把整块弹层向上平移,收起时归位;H5 开发预览没有该事件时不顶起(仅影响预览)。
 * 会话在页面存续期内保留(关掉再开不丢上下文);页面卸载时 dispose 中断请求。
 */

const props = defineProps({
	modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue"]);

const visible = computed({
	get: () => props.modelValue,
	set: (v: boolean) => emit("update:modelValue", v),
});

const {
	messages,
	input,
	inputFocus,
	sending,
	anchorId,
	subtitle,
	greeting,
	chips,
	send,
	tapChip,
	goAction,
	warmSession,
	dispose,
} = useAiChat();

/** 首次打开:问候语 + 静默建会话;之后再开保留历史 */
let greeted = false;
watch(
	() => props.modelValue,
	(v) => {
		if (!v) return;
		if (!greeted) {
			greeted = true;
			messages.value.push({ id: Date.now(), role: "assistant", content: greeting.value });
			warmSession();
		}
	},
);

// 页面卸载兜底:组件内注册的页面生命周期在小程序端尽力触发,
// 未触发时同步兜底请求自行结束,无副作用(流式尚未作为主路径)。
onUnload(() => {
	dispose();
});

// ============================================
// 键盘顶起(mp-weixin:adjust-position=false + keyboardheightchange)
// ============================================

const kbHeight = ref(0);

function onKb(e: any) {
	kbHeight.value = e?.detail?.height || 0;
}

const kbStyle = computed(() => {
	if (!kbHeight.value) return "";
	// 用 bottom 而不是 transform:入场 keyframes 带 fill both,会盖住行内 transform
	return `bottom: ${kbHeight.value}px;`;
});

function close() {
	// 收起弹层;键盘顶起量归位,进行中的请求照常落到会话里
	kbHeight.value = 0;
	visible.value = false;
}

// 长按输入框说话(assistant-voice-input-plan §5):转写文字回填输入框,可编辑再发送;
// 仅微信小程序渲染入口(H5 预览无语音),与 sending 互斥(回复中不起录)。
// 手势在 input 与外层 wrapper 双绑(部分平台原生组件不冒泡),composable 幂等去重。
const { recording, transcribing, cancelPending, startHold, moveHold, endHold } = useVoiceInput(
	(text) => {
		input.value = text;
	},
	{ canHold: () => !sending.value }
);

/** 长按输入框起录:先收键盘(:focus 受控 true→false 驱动 blur)再起录 */
function beginVoice(e: { touches: { clientY: number }[] }) {
	inputFocus.value = false;
	startHold(e);
}

function onMicHintTap() {
	toast("长按输入框即可语音输入");
}

// 语音输入恒可用:输入框被透明拦截层覆盖(input 不直接接收触摸,根治长按触发原生 focus 弹键盘):
// 快速抬起(<300ms)视为点按 → 编程式聚焦真 input(键盘弹出,光标落尾部可接受);
// 按住 ≥350ms → 自控计时起录(替代 longpress 事件:catch 形态在部分环境吞 longpress,
// 自控计时跨模拟器/真机行为一致)。inputFocus 用 false→nextTick(true) 模式
// (与 tapChip 同款)保证键盘收起后再点按仍能重新聚焦。
const INTERCEPT_TAP_MS = 300;
const INTERCEPT_HOLD_MS = 350;
let interceptTouchStartAt = 0;
let interceptHoldY = 0;
let interceptHoldTimer: ReturnType<typeof setTimeout> | null = null;
function clearInterceptTimer() {
	if (interceptHoldTimer) {
		clearTimeout(interceptHoldTimer);
		interceptHoldTimer = null;
	}
}
function onInterceptTouchStart(e: { touches: { clientY: number }[] }) {
	interceptTouchStartAt = Date.now();
	interceptHoldY = e.touches[0]?.clientY ?? 0;
	clearInterceptTimer();
	interceptHoldTimer = setTimeout(() => {
		interceptHoldTimer = null;
		beginVoice({ touches: [{ clientY: interceptHoldY }] });
	}, INTERCEPT_HOLD_MS);
}
function onInterceptTouchEnd() {
	clearInterceptTimer();
	endHold(); // 未起录时幂等 no-op;按住起录过则走既有收尾
	if (!recording.value && Date.now() - interceptTouchStartAt < INTERCEPT_TAP_MS) {
		inputFocus.value = false;
		nextTick(() => {
			inputFocus.value = true;
		});
	}
}
function onInterceptTouchCancel() {
	clearInterceptTimer();
	endHold();
}
</script>

<style lang="scss" scoped>
.xf-overlay {
	position: fixed;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	z-index: 900;
}

.xf-scrim {
	position: absolute;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	background: rgba(28, 28, 34, 0.4);
}

.xf-sheet {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	display: flex;
	flex-direction: column;
	max-height: 86vh;
	background: #fff;
	border-radius: 52rpx 52rpx 0 0;
	box-shadow: 0 -30rpx 80rpx rgba(0, 0, 0, 0.18);
	padding-bottom: calc(14rpx + constant(safe-area-inset-bottom));
	padding-bottom: calc(14rpx + env(safe-area-inset-bottom));
	transition: bottom 0.25s ease-out;
	animation: xfUp 0.3s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}

@keyframes xfUp {
	from {
		transform: translateY(40rpx);
		opacity: 0.6;
	}
	to {
		transform: translateY(0);
		opacity: 1;
	}
}

.xf-handle {
	width: 68rpx;
	height: 8rpx;
	border-radius: 4rpx;
	background: #d8d8de;
	margin: 18rpx auto 10rpx;
	flex: none;
}

.xf-head {
	display: flex;
	align-items: center;
	gap: 18rpx;
	padding: 8rpx 34rpx 22rpx;
	flex: none;
}

.xf-mark {
	width: 68rpx;
	height: 68rpx;
	border-radius: 50%;
	background: #e8edc8;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.xf-head__main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
}

.xf-head__name {
	font-size: 31rpx;
	font-weight: 500;
	line-height: 1.3;
}

.xf-head__sub {
	margin-top: 3rpx;
	font-size: 22rpx;
	color: #8a8a92;
}

.xf-close {
	width: 60rpx;
	height: 60rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.xf-msgs {
	height: 44vh;
	flex: none;
	padding: 4rpx 30rpx 10rpx;
	box-sizing: border-box;
}

.xf-msgs__pad {
	height: 10rpx;
}

.xf-msg {
	display: flex;
	flex-direction: column;
	margin-bottom: 18rpx;
	max-width: 88%;
}

.xf-msg.is-user {
	align-self: flex-end;
	margin-left: auto;
	align-items: flex-end;
}

.xf-msg.is-bot {
	align-items: flex-start;
}

.xf-assist {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	width: 100%;
}

.xf-bubble {
	padding: 20rpx 26rpx;
	border-radius: 34rpx;
	font-size: 26rpx;
	line-height: 1.5;
	white-space: pre-wrap;
	word-break: break-word;

	&.is-typing {
		color: #8a8a92;
	}

	&.is-error {
		background: #fdeaea;
		color: #b91c1c;
	}
}

.is-user .xf-bubble {
	background: #1c1c22;
	color: #fff;
	border-bottom-right-radius: 8rpx;
}

.is-bot .xf-bubble {
	background: #f3f1f6;
	color: #2a2a2e;
	border-bottom-left-radius: 8rpx;
}

.xf-stage {
	padding: 4rpx 0 10rpx;
	font-size: 22rpx;
	color: #a8a8b0;
}

.xf-tools {
	display: flex;
	flex-wrap: wrap;
	gap: 10rpx;
	margin-bottom: 12rpx;
}

.xf-tool {
	display: inline-flex;
	align-items: center;
	gap: 6rpx;
	background: #efe8f7;
	color: #6e47b0;
	border-radius: 999rpx;
	padding: 7rpx 14rpx;
	font-size: 21rpx;
}

// 数据卡(紫系,对齐弹层视觉;替代整页版蓝系白卡)
.xf-cardish {
	margin-top: 12rpx;
	width: 100%;
	background: #efe8f7;
	border: 1rpx solid #d2c2e8;
	border-radius: 26rpx;
	padding: 18rpx;
	box-sizing: border-box;
}

.xf-cardish__title {
	display: block;
	margin-bottom: 8rpx;
	font-size: 24rpx;
	font-weight: 500;
	color: #2a2a2e;
}

.xf-metrics {
	display: flex;
	flex-wrap: wrap;
}

.xf-metric {
	display: flex;
	flex-direction: column;
	min-width: 30%;
	padding: 8rpx 0;

	&__v {
		font-size: 34rpx;
		font-weight: 600;
		color: #6e47b0;
	}

	&__l {
		margin-top: 2rpx;
		font-size: 22rpx;
		color: #5c5c64;
	}

	&__d {
		margin-top: 2rpx;
		font-size: 20rpx;
		color: #059669;
	}
}

.xf-cardish__row {
	display: flex;
	justify-content: space-between;
	gap: 20rpx;
	padding: 8rpx 0;
	font-size: 23rpx;
}

.xf-cardish__k {
	font-weight: 500;
	color: #2a2a2e;
	flex: none;
}

.xf-cardish__v {
	color: #5c5c64;
	text-align: right;
}

.xf-actions {
	display: flex;
	flex-wrap: wrap;
	gap: 12rpx;
	margin-top: 12rpx;
}

.xf-act {
	padding: 15rpx 26rpx;
	border-radius: 999rpx;
	background: #6e47b0;
	color: #fff;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
}

.xf-chips {
	display: flex;
	flex-wrap: wrap;
	gap: 14rpx;
	padding: 12rpx 30rpx 8rpx;
	flex: none;
}

.xf-chip {
	padding: 15rpx 24rpx;
	border-radius: 999rpx;
	background: #efe8f7;
	color: #6e47b0;
	font-size: 23rpx;
	font-weight: 500;
	line-height: 1;
}

.xf-composer {
	display: flex;
	align-items: center;
	gap: 12rpx;
	margin: 10rpx 30rpx 0;
	padding: 10rpx;
	border-radius: 999rpx;
	background: #f6f5f8;
	border: 1rpx solid #e6e6ec;
	flex: none;
}

.xf-mic {
	width: 56rpx;
	height: 56rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.xf-input {
	flex: 1;
	min-width: 0;
	font-size: 25rpx;
	height: 56rpx;
	line-height: 56rpx;
}

/* input 包裹层:longpress 起录手势挂这里(input 双绑兜底不冒泡平台) */
.xf-input-wrap {
	flex: 1;
	min-width: 0;
	display: flex;
	position: relative;
}

/* 语音拦截层:盖住 input 承接手势(长按起录/快速抬起点按聚焦),input 不接收触摸 */
.input-intercept {
	position: absolute;
	left: 0;
	right: 0;
	top: 0;
	bottom: 0;
	z-index: 2;
}

.xf-input__ph {
	color: #a8a8b0;
}

.xf-send {
	width: 68rpx;
	height: 68rpx;
	border-radius: 50%;
	background: #1c1c22;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;

	&.is-busy {
		opacity: 0.5;
	}
}

.xf-ai-line {
	display: block;
	text-align: center;
	font-size: 20rpx;
	color: #8a8a92;
	margin-top: 12rpx;
	flex: none;
}
</style>

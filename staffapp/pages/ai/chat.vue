<template>
	<cl-page>
		<experience-bar />
		<view class="ai-chat">
			<!-- 长按说话中央浮层:挂页面根(ai-chat 无 transform 父级) -->
			<VoiceHoldOverlay :recording="recording" :cancel="cancelPending" />
			<!-- 合规条(demo 范式:常驻在对话区上方) -->
			<view class="ai-notice">
				<text class="ai-notice-text">内容由 AI 生成,仅供参考,请注意甄别</text>
			</view>

			<!-- 消息列表 -->
			<scroll-view
				class="msg-list"
				scroll-y
				:scroll-into-view="anchorId"
				scroll-with-animation
			>
				<view class="msg-pad">
					<!-- 欢迎语(空会话时,demo 范式:小芬自介 + 角色副标题 + 引导 chips) -->
					<view v-if="messages.length === 0" class="welcome">
						<view class="welcome-avatar">
							<uni-icons type="chatbubble-filled" size="30" color="#ffffff"></uni-icons>
						</view>
						<text class="welcome-title">我是小芬</text>
						<text class="welcome-sub">{{ subtitle }}</text>
						<text class="welcome-tip">点一个示例问题试试,也可以自己打字</text>
					</view>

					<view v-for="m in messages" :key="m.id" class="msg-row" :class="m.role">
						<!-- 用户气泡 -->
						<view v-if="m.role === 'user'" class="bubble user">
							<text class="bubble-text" user-select>{{ m.content }}</text>
						</view>

						<!-- 助手块:阶段提示 → 工具标签行 → 正文 → 数据卡 → 动作(demo 四拍编排) -->
						<view v-else class="assistant-block">
							<view v-if="m.stage" class="stage-line">
								<text class="stage-text">{{ m.stage }}</text>
							</view>

							<view v-if="m.tools && m.tools.length" class="tool-row">
								<view v-for="(t, ti) in m.tools" :key="ti" class="tool-tag">
									<text class="tool-tag-text">
										⚡{{ t.label }}{{ t.ms != null ? ` · ${(t.ms / 1000).toFixed(1)} 秒` : "" }}
									</text>
								</view>
							</view>

							<view v-if="m.typing" class="bubble assistant typing-bubble">
								<text class="typing-dots">正在思考…</text>
							</view>
							<view v-else-if="m.content" class="bubble assistant" :class="{ 'is-error': m.isError }">
								<text class="bubble-text" user-select>{{ m.content }}</text>
							</view>

							<!-- 数据卡三型:metrics 大数字 / list 名单 / detail 键值 -->
							<view v-for="(c, ci) in m.cards || []" :key="ci" class="data-card">
								<text v-if="c.title" class="card-title">{{ c.title }}</text>
								<view v-if="c.type === 'metrics'" class="metrics-grid">
									<view v-for="(it, ii) in c.items || []" :key="ii" class="metric-item">
										<text class="metric-value">{{ it.value }}</text>
										<text class="metric-label">{{ it.label }}</text>
										<text v-if="it.delta" class="metric-delta">{{ it.delta }}</text>
									</view>
								</view>
								<view v-else class="card-rows">
									<view v-for="(r, ri) in c.rows || []" :key="ri" class="card-row">
										<text class="row-main">{{ r[0] }}</text>
										<text class="row-sub">{{ r[1] }}</text>
									</view>
								</view>
							</view>

							<!-- 跳转动作(白名单映射,越权 key 忽略) -->
							<view v-if="m.actions && m.actions.length" class="action-row">
								<view v-for="(a, ai) in m.actions" :key="ai" class="action-btn" @click="goAction(a)">
									<text class="action-btn-text">{{ a.label }}</text>
								</view>
							</view>
						</view>
					</view>

					<view id="chat-bottom" class="msg-bottom-pad"></view>
				</view>
			</scroll-view>

			<!-- 预设问题 chips(按角色定制,横滑;prefill 型点击后预填输入框引导带产品名提问) -->
			<view v-if="messages.length === 0 && chips.length" class="chips-row">
				<scroll-view scroll-x class="chips-scroll">
					<view class="chips-inner">
						<view v-for="(c, ci) in chips" :key="ci" class="chip" @click="tapChip(c)">
							<text class="chip-text">{{ c.label }}</text>
						</view>
					</view>
				</scroll-view>
			</view>

			<!-- 输入栏 -->
			<view class="input-bar">
				<!-- #ifdef MP-WEIXIN -->
				<view class="mic-btn" @click="onMicHintTap">
					<ui-icon name="mic" :size="36" color="#64748B" />
				</view>
				<view
					class="input-wrap"
					@longpress="beginVoice"
					@touchmove="moveHold"
					@touchend="endHold"
					@touchcancel="endHold"
				>
					<input
						v-model="input"
						class="input"
						:disabled="sending || transcribing"
						:focus="inputFocus"
						placeholder="可按住转文字"
						placeholder-class="input-placeholder"
						confirm-type="send"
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
					class="input"
					:disabled="sending"
					:focus="inputFocus"
					placeholder="问库存、问收发货…"
					placeholder-class="input-placeholder"
					confirm-type="send"
					@confirm="send()"
				/>
				<!-- #endif -->
				<view class="send-btn" :class="{ disabled: sending || !input.trim() }" @click="send()">
					<text class="send-btn-text">{{ sending ? "…" : "发送" }}</text>
				</view>
			</view>
			<view class="footer-notice">
				<text class="footer-notice-text">内容由 AI 生成,请确认后再执行</text>
			</view>
		</view>
	</cl-page>
</template>

<script lang="ts" setup>
import ExperienceBar from "/@/components/experience-bar.vue";
import { nextTick } from "vue";
import { onLoad, onUnload } from "@dcloudio/uni-app";
import UiIcon from "/@/components/ui-icon.vue";
import VoiceHoldOverlay from "/@/components/voice-hold-overlay.vue";
import { toast } from "/@/utils/feedback";
import { useAiChat } from "/@/hooks/useAiChat";
import { useVoiceInput } from "/@/hooks/useVoiceInput";

/**
 * 问小芬(员工端 AI 对话整页形态;交互主入口是各页「问小芬」半屏弹层)。
 *
 * 会话逻辑抽在 useAiChat(mall.ts 链路:本仓签票换会话 → 美丽俱乐部
 * staff_chat SSE 流式 → 按登录身份查一物一码,只读),整页与弹层共用,
 * 本页只保留整页布局与 chips 显隐策略(仅空会话显示)。
 * 流式不可用(低版本微信)自动降级同步一问一答。
 */

const {
	messages,
	input,
	inputFocus,
	sending,
	anchorId,
	subtitle,
	chips,
	send,
	tapChip,
	goAction,
	warmSession,
	dispose,
} = useAiChat();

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

// 进入页面兜底建会话(失败静默,发问时再走报错文案)
onLoad(() => {
	warmSession();
});

// 页面离开中断流式(防后台持续收流与离页兜底请求)
onUnload(() => {
	dispose();
});
</script>

<style lang="scss" scoped>
.ai-chat {
	display: flex;
	flex-direction: column;
	height: 100vh;
	background-color: #f6f7fa;
}

.ai-notice {
	padding: 12rpx 24rpx;
	background-color: #fffbeb;
	text-align: center;

	.ai-notice-text {
		font-size: 20rpx;
		color: #b45309;
	}
}

.msg-list {
	flex: 1;
	overflow: hidden;
}

.msg-pad {
	padding: 24rpx 24rpx 0;
}

.msg-bottom-pad {
	height: 40rpx;
}

// 欢迎语
.welcome {
	display: flex;
	flex-direction: column;
	align-items: center;
	padding: 100rpx 60rpx 40rpx;

	.welcome-avatar {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 96rpx;
		height: 96rpx;
		margin-bottom: 24rpx;
		background: linear-gradient(135deg, #2563eb, #7c3aed);
		border-radius: 50%;
	}

	.welcome-title {
		font-size: 36rpx;
		font-weight: 600;
		color: #1e293b;
	}

	.welcome-sub {
		margin-top: 12rpx;
		font-size: 26rpx;
		color: #64748b;
	}

	.welcome-tip {
		margin-top: 32rpx;
		font-size: 22rpx;
		color: #94a3b8;
	}
}

// 消息行
.msg-row {
	margin-bottom: 24rpx;

	&.user {
		display: flex;
		justify-content: flex-end;
	}
}

.bubble {
	max-width: 80%;
	padding: 20rpx 26rpx;
	border-radius: 20rpx;
	font-size: 28rpx;
	line-height: 1.6;

	&.user {
		background-color: #2563eb;
		color: #ffffff;
		border-top-right-radius: 6rpx;
	}

	&.assistant {
		background-color: #ffffff;
		color: #1e293b;
		border-top-left-radius: 6rpx;
		box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.04);

		&.is-error {
			background-color: #fef2f2;
			color: #b91c1c;
		}
	}

	&.typing-bubble {
		.typing-dots {
			color: #94a3b8;
		}
	}

	.bubble-text {
		white-space: pre-wrap;
		word-break: break-all;
	}
}

.assistant-block {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
}

.stage-line {
	padding: 8rpx 0;

	.stage-text {
		font-size: 22rpx;
		color: #94a3b8;
	}
}

.tool-row {
	display: flex;
	flex-wrap: wrap;
	gap: 12rpx;
	margin-bottom: 12rpx;
}

.tool-tag {
	padding: 6rpx 16rpx;
	background-color: #eff6ff;
	border: 1rpx solid #bfdbfe;
	border-radius: 999rpx;

	.tool-tag-text {
		font-size: 20rpx;
		color: #2563eb;
	}
}

// 数据卡
.data-card {
	width: 92%;
	margin-top: 12rpx;
	padding: 20rpx 24rpx;
	background-color: #ffffff;
	border-radius: 16rpx;
	box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.04);

	.card-title {
		display: block;
		margin-bottom: 12rpx;
		font-size: 24rpx;
		font-weight: 600;
		color: #475569;
	}
}

.metrics-grid {
	display: flex;
	flex-wrap: wrap;

	.metric-item {
		display: flex;
		flex-direction: column;
		min-width: 30%;
		margin-bottom: 12rpx;

		.metric-value {
			font-size: 34rpx;
			font-weight: 600;
			color: #2563eb;
		}

		.metric-label {
			font-size: 22rpx;
			color: #64748b;
		}

		.metric-delta {
			font-size: 20rpx;
			color: #059669;
		}
	}
}

.card-rows {
	.card-row {
		display: flex;
		flex-direction: column;
		padding: 12rpx 0;

		& + .card-row {
			border-top: 1rpx solid #f1f5f9;
		}

		.row-main {
			font-size: 26rpx;
			color: #1e293b;
			font-weight: 500;
		}

		.row-sub {
			margin-top: 4rpx;
			font-size: 22rpx;
			color: #64748b;
		}
	}
}

.action-row {
	display: flex;
	gap: 16rpx;
	margin-top: 12rpx;
}

.action-btn {
	padding: 12rpx 28rpx;
	background-color: #2563eb;
	border-radius: 999rpx;

	.action-btn-text {
		font-size: 24rpx;
		color: #ffffff;
	}
}

// chips 行
.chips-row {
	padding: 16rpx 0;
	background-color: #f6f7fa;
}

.chips-scroll {
	width: 100%;
	white-space: nowrap;
}

.chips-inner {
	display: flex;
	flex-direction: row;
	padding: 0 24rpx;
	gap: 16rpx;
}

.chip {
	flex-shrink: 0;
	padding: 12rpx 24rpx;
	background-color: #ffffff;
	border: 1rpx solid #dbeafe;
	border-radius: 999rpx;

	.chip-text {
		font-size: 24rpx;
		color: #2563eb;
	}
}

// 输入栏
.input-bar {
	display: flex;
	align-items: center;
	gap: 16rpx;
	padding: 16rpx 24rpx;
	background-color: #ffffff;
	border-top: 1rpx solid #e2e8f0;

	.input {
		flex: 1;
		height: 72rpx;
		padding: 0 24rpx;
		background-color: #f1f5f9;
		border-radius: 999rpx;
		font-size: 28rpx;
	}

	.mic-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 72rpx;
		height: 72rpx;
		background-color: #f1f5f9;
		border-radius: 999rpx;
		flex: none;
	}

	/* input 包裹层:longpress 起录手势挂这里(input 双绑兜底不冒泡平台) */
	.input-wrap {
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

	.send-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 72rpx;
		padding: 0 30rpx;
		background-color: #2563eb;
		border-radius: 999rpx;

		&.disabled {
			opacity: 0.5;
		}

		.send-btn-text {
			font-size: 26rpx;
			color: #ffffff;
		}
	}
}

.input-placeholder {
	color: #94a3b8;
}

.footer-notice {
	padding: 8rpx 0 calc(16rpx + env(safe-area-inset-bottom));
	background-color: #ffffff;
	text-align: center;

	.footer-notice-text {
		font-size: 20rpx;
		color: #cbd5e1;
	}
}
</style>

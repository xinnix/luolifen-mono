<template>
	<cl-page>
		<view class="ai-chat">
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
			<view v-if="chips.length" class="chips-row">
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
import { computed, nextTick, ref } from "vue";
import { onLoad, onUnload } from "@dcloudio/uni-app";
import { useUserStore } from "/@/cool/store/user";
import {
	ensureMallSession,
	mallAbort,
	mallChatStream,
	mallChatSync,
	MallStreamUnsupportedError,
	type MallChatCard,
	type MallChatEvent,
} from "/@/cool/service/mall";

/**
 * 问小芬(员工端 AI 对话,初步集成:问库存/问收发货)。
 *
 * 链路:本仓签票换会话(mall.ts)→ 美丽俱乐部 staff_chat(SSE 流式)→
 * 服务端按登录身份解析数据范围查一物一码(只读)。
 * 交互范式照 demo:阶段提示 → 工具标签带耗时 → 正文 + 数据卡 → 跳转,合规注脚常驻。
 * 流式不可用(低版本微信)自动降级同步一问一答。
 */

const user = useUserStore();

/** 轻提示(项目惯例:uni.showToast icon none) */
function toast(msg: string) {
	uni.showToast({ title: msg, icon: "none" });
}

// ============================================
// 会话状态
// ============================================

interface ChatTool {
	/** 工具名(tool_start/tool_end 按 name 对齐;tool_end 契约无 label) */
	name: string;
	label: string;
	ms?: number;
	ok?: boolean;
}

interface ChatMessage {
	id: number;
	role: "user" | "assistant";
	/** 用户提问 / 助手正文 */
	content: string;
	/** 阶段提示(「正在查询数据…」) */
	stage?: string;
	/** 工具标签行(带耗时) */
	tools?: ChatTool[];
	/** 数据卡 */
	cards?: MallChatCard[];
	/** 跳转动作 */
	actions?: Array<{ key: string; label: string }>;
	/** 打字中指示 */
	typing?: boolean;
	/** 错误样式 */
	isError?: boolean;
}

let msgSeq = 0;
const messages = ref<ChatMessage[]>([]);
const input = ref("");
const inputFocus = ref(false);
const sending = ref(false);
/** scroll-into-view 锚点(空↔chat-bottom 切换触发滚动) */
const anchorId = ref("chat-bottom");
/** 页面已离开/会话已重置:中断流后不再补发同步兜底 */
let disposed = false;
/** 换会话返回的员工身份(优先于本地 user.info 做角色化) */
const sessionStaff = ref<{ name?: string; scope?: string } | null>(null);

/** 角色判定:优先 exchange 返回 scope,兜底本地 user.info(总部铁律 dealerId==1) */
const dealer = computed(() => user.info?.admin?.dealer);
const isStoreScope = computed(() => {
	if (sessionStaff.value?.scope) return sessionStaff.value.scope === "STORE";
	return dealer.value?.isStore === 1;
});
const isHqScope = computed(() => {
	if (sessionStaff.value?.scope) return sessionStaff.value.scope === "HQ";
	return user.info?.dealerId === 1;
});

/** 角色化副标题(demo 范式:店长「店里的事,问我就行」) */
const subtitle = computed(() => {
	if (isStoreScope.value) return "店里的事,问我就行";
	if (isHqScope.value) return "全辖区的事,问我就行";
	return "辖区的事,问我就行";
});

/** 预设问题 chips(P0 只放库存/收发货两类,全部可答;prefill 型引导带产品名输入) */
interface ChatChip {
	label: string;
	/** 直接发送的问题;省略则预填输入框 */
	q?: string;
	/** 预填内容 */
	prefill?: string;
}

const chips = computed<ChatChip[]>(() => {
	if (messages.value.length > 0) return [];
	return [
		{
			label: isStoreScope.value ? "店里哪些货快没了" : "辖区哪些门店的货快没了",
			q: isStoreScope.value ? "店里哪些货快没了" : "辖区哪些门店的货快没了",
		},
		{ label: "帮我看看最近的在途单", q: "帮我看看最近的在途单" },
		{ label: "最近有哪些待收货", q: "最近有哪些待收货" },
		{ label: "帮我查一下 XX 还有多少货", prefill: "帮我查一下" },
	];
});

/** chips 点击:prefill 型预填输入框并聚焦(引导补产品名),其余直接发 */
function tapChip(c: ChatChip) {
	if (c.prefill !== undefined) {
		input.value = c.prefill;
		inputFocus.value = false;
		nextTick(() => {
			inputFocus.value = true;
		});
		return;
	}
	send(c.q || c.label);
}

/** 跳转白名单(服务端只发语义 key,URL 映射在客户端;白名单外忽略) */
const ACTION_PATHS: Record<string, string> = {
	go_receive_list: "/pages/transfer/inBoundList",
	go_deliver_list: "/pages/transfer/outBoundList",
};

function goAction(a: { key: string; label: string }) {
	const path = ACTION_PATHS[a.key];
	if (!path) {
		// 白名单外的动作键忽略(契约外 key 不引导用户)
		return;
	}
	uni.navigateTo({ url: path });
}

// ============================================
// 发送与流式编排
// ============================================

/** 滚到底:锚点置空再 nextTick 挂回,保证每次都触发 */
function scrollToBottom() {
	anchorId.value = "";
	nextTick(() => {
		anchorId.value = "chat-bottom";
	});
}

/** 取最近纯文本历史(卡片/工具行不回传;P0 无状态,前端携带;2000 字符与 ≤20 条是服务端硬限) */
function buildHistory() {
	return messages.value
		.filter((m) => !!m.content && !m.isError)
		.slice(-10)
		.map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
}

function send(text?: string) {
	const question = (text ?? input.value).trim();
	if (!question || sending.value) return;
	input.value = "";

	// 用户气泡 + 助手占位;占位取数组尾部代理引用,后续直接改它才走响应式
	messages.value.push({ id: ++msgSeq, role: "user", content: question });
	messages.value.push({ id: ++msgSeq, role: "assistant", content: "", typing: true });
	const assistant = messages.value[messages.value.length - 1];
	sending.value = true;
	scrollToBottom();

	const onEvent = (e: MallChatEvent) => {
		if (disposed) return;
		switch (e.type) {
			case "stage":
				// 第一拍:阶段提示替换打字指示
				assistant.typing = false;
				assistant.stage = e.text || "";
				break;
			case "tool_start":
				assistant.tools = [
					...(assistant.tools || []),
					{ name: e.name || "", label: e.label || e.name || "查询" },
				];
				break;
			case "tool_end": {
				// 工具行按 name 对齐补耗时(tool_end 契约无 label)
				const tools = [...(assistant.tools || [])];
				const idx = tools.map((t) => t.name).lastIndexOf(e.name || "");
				if (idx >= 0) tools[idx] = { ...tools[idx], ms: e.ms, ok: e.ok };
				assistant.tools = tools;
				break;
			}
			case "delta":
				// 第三拍:正文增量拼装
				assistant.typing = false;
				assistant.stage = "";
				assistant.content += e.text || "";
				break;
			case "done":
				// 收尾拍:数据卡 + 跳转动作
				assistant.typing = false;
				assistant.stage = "";
				if (e.attachments?.length) assistant.cards = e.attachments;
				if (e.actions?.length) assistant.actions = e.actions;
				break;
			case "error":
				assistant.typing = false;
				assistant.stage = "";
				if (!assistant.content) {
					assistant.content = e.message || "这次没能查完,请缩小问题再试";
					assistant.isError = true;
				}
				break;
		}
		scrollToBottom();
	};

	const finish = () => {
		if (disposed) return;
		assistant.typing = false;
		assistant.stage = "";
		if (!assistant.content && !assistant.cards?.length) {
			assistant.content = "这次没能查完,请缩小问题再试";
			assistant.isError = true;
		}
		sending.value = false;
		scrollToBottom();
	};

	mallChatStream("/api/staff/chat/stream", { messages: buildHistory() }, onEvent)
		.then(() => {
			finish();
		})
		.catch(async (err: any) => {
			// 页面已离开/已重置:中断导致的失败不再补发同步兜底(避免离页后白跑 LLM)
			if (disposed) return;
			// 流式不可用/传输失败 → 同步一问一答兜底(demo 注脚:一问一答也够用)
			try {
				const result = await mallChatSync<{
					reply: string;
					attachments?: MallChatCard[];
					actions?: Array<{ key: string; label: string }>;
				}>("/api/staff/chat", { messages: buildHistory() });
				if (disposed) return;
				assistant.content = result.reply;
				assistant.cards = result.attachments;
				assistant.actions = result.actions;
				if (err instanceof MallStreamUnsupportedError) {
					toast("当前微信版本暂不支持逐字输出,已切换为一问一答");
				}
				finish();
			} catch (e2: any) {
				if (disposed) return;
				// 未就绪/网络不通统一口径(方案 D8 降级文案)
				const raw = e2?.message || "";
				assistant.content = raw.includes("服务暂不可用")
					? "小芬还在搭建中,请稍后再试"
					: raw || "这次没能查完,请缩小问题再试";
				assistant.isError = true;
				finish();
			}
		});
}

// 进入页面兜底建会话(失败静默,发问时再走报错文案);成功记录员工身份做角色化
onLoad(() => {
	ensureMallSession()
		.then((s) => {
			sessionStaff.value = s.staff || null;
		})
		.catch(() => {
			// 静默:未就绪不影响浏览,发问时统一报「小芬还在搭建中」
		});
});

// 页面离开中断流式(防后台持续收流与离页兜底请求)
onUnload(() => {
	disposed = true;
	mallAbort();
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

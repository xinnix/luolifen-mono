<template>
	<view v-if="MOCK && mock && visible" class="xf-overlay">
		<view class="xf-scrim" @tap="close"></view>
		<view class="xf-sheet">
			<view class="xf-handle"></view>

			<view class="xf-head">
				<view class="xf-mark">
					<ui-icon name="spark" :size="36" color="#2A2A2E" />
				</view>
				<view class="xf-head__main">
					<text class="xf-head__name">小芬</text>
					<text class="xf-head__sub">{{ role.sheetSub }}</text>
				</view>
				<view class="xf-close" @tap="close">
					<ui-icon name="close" :size="36" color="#8A8A92" />
				</view>
			</view>

			<scroll-view
				class="xf-msgs"
				scroll-y
				:scroll-into-view="scrollInto"
				:scroll-with-animation="true"
			>
				<view
					v-for="m in msgs"
					:id="'msg' + m.id"
					:key="m.id"
					class="xf-msg"
					:class="m.who === 'user' ? 'is-user' : 'is-bot'"
				>
					<!-- 工具调用 -->
					<view v-if="m.kind === 'tools'" class="xf-tools">
						<view v-for="(t, i) in m.tools" :key="i" class="xf-tool">
							<ui-icon name="spark" :size="22" color="#6E47B0" />
							<text>{{ t[0] }}</text>
							<text class="xf-tool__time">{{ t[1] }}</text>
						</view>
					</view>

					<!-- 文本气泡 -->
					<view v-else-if="m.kind === 'text'" class="xf-bubble">
						<text>{{ m.text }}</text>
					</view>

					<!-- 数据卡 -->
					<view v-else-if="m.kind === 'card'" class="xf-cardish">
						<view
							v-for="(r, i) in m.rows"
							:key="i"
							class="xf-cardish__row"
						>
							<text class="xf-cardish__k">{{ r[0] }}</text>
							<text class="xf-cardish__v">{{ r[1] }}</text>
						</view>
						<view
							v-if="m.link"
							class="lf-btn is-lilac is-sm"
							style="margin-top: 16rpx"
							@tap="onLink(m.link, m.linkToast, m.openFirst)"
						>
							{{ m.link }}
						</view>
					</view>

					<!-- 确认动作 -->
					<view v-else-if="m.kind === 'action'" class="xf-action">
						<text class="xf-action__title">{{ m.action!.title }}</text>
						<text class="xf-action__desc">{{ m.action!.desc }}</text>
						<view class="xf-action__btns">
							<view class="lf-btn is-sm" @tap="confirmAction(m)">{{ m.action!.ok }}</view>
							<view class="lf-btn is-ghost is-sm" @tap="cancelAction(m)">
								{{ m.action!.cancel }}
							</view>
						</view>
					</view>

					<!-- 已完成动作 -->
					<view v-else-if="m.kind === 'done'" class="xf-action is-done">
						<text class="xf-action__title">{{ m.text }}</text>
					</view>
				</view>
			</scroll-view>

			<view class="xf-chips">
				<view
					v-for="c in role.chips"
					:key="c.k"
					class="xf-chip"
					@tap="runFlow(c.k)"
				>
					{{ c.q }}
				</view>
			</view>

			<view class="xf-composer">
				<view class="xf-mic" @tap="tip('演示：按住说话')">
					<ui-icon name="mic" :size="32" color="#8A8A92" />
				</view>
				<input
					v-model="inputText"
					class="xf-input"
					placeholder="也可以自己打字"
					placeholder-class="xf-input__ph"
					confirm-type="send"
					@confirm="send"
				/>
				<view class="xf-send" @tap="send">
					<ui-icon name="send" :size="30" color="#FFFFFF" />
				</view>
			</view>

			<text class="xf-ai-line">内容由 AI 生成，请确认后再发送</text>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed, nextTick, ref, shallowRef, watch } from "vue";
import UiIcon from "/@/components/ui-icon.vue";
import { MOCK } from "/@/config/mock";
import { toast } from "/@/utils/feedback";
import type { Flow } from "/@/mock/staff";

/** 演示层上下文；产线模式下 __MOCK__=false，dynamic import 不执行也不渲染本弹层。 */
const mock = shallowRef<typeof import("/@/mock/context") | null>(null);
if (MOCK) {
	import("/@/mock/context")
		.then((ctx) => {
			mock.value = ctx;
		})
		.catch(() => {
			// 演示模块缺失时保持产线行为（问小芬真接口页）。
		});
}

interface Msg {
	id: number;
	who: "user" | "bot";
	kind: "text" | "tools" | "card" | "action" | "done";
	text?: string;
	tools?: [string, string][];
	rows?: [string, string][];
	link?: string;
	linkToast?: string;
	openFirst?: boolean;
	action?: Flow["action"];
}

const props = defineProps({
	modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue"]);

const visible = computed({
	get: () => props.modelValue,
	set: (v: boolean) => emit("update:modelValue", v),
});

const demo = computed<any>(() => mock.value?.demo || { role: "guide", createdVisits: false });
const role = computed<any>(() =>
	mock.value?.roleData?.() || {
		sheetSub: "问小芬真接口",
		chips: [],
		flows: {},
	}
);

const msgs = ref<Msg[]>([]);
const inputText = ref("");
const busy = ref(false);
const scrollInto = ref("");
let seq = 0;
let typeTimer: any = null;

function scrollBottom() {
	nextTick(() => {
		const last = msgs.value[msgs.value.length - 1];
		if (last) {
			scrollInto.value = "msg" + last.id;
		}
	});
}

function pushUser(text: string) {
	msgs.value.push({ id: ++seq, who: "user", kind: "text", text });
	scrollBottom();
}

function pushBotText(text: string, after?: () => void) {
	msgs.value.push({ id: ++seq, who: "bot", kind: "text", text: "" });
	const msg = msgs.value[msgs.value.length - 1];
	clearInterval(typeTimer);
	let i = 0;
	typeTimer = setInterval(() => {
		i += 1;
		msg.text = text.slice(0, i);
		scrollBottom();
		if (i >= text.length) {
			clearInterval(typeTimer);
			after && after();
		}
	}, 16);
}

function pushMsg(m: Omit<Msg, "id">) {
	msgs.value.push({ id: ++seq, ...m });
	scrollBottom();
}

function reset() {
	clearInterval(typeTimer);
	msgs.value = [];
	seq = 0;
	inputText.value = "";
	busy.value = false;
	pushMsg({ who: "bot", kind: "text", text: "先看今天该跟进谁，或者让我帮你把回访建上。" });
}

watch(
	() => props.modelValue,
	(v) => {
		if (!v) return;
		if (!MOCK) {
			// 产线用已接真的 /pages/ai/chat，不渲染演示脚本与角色切换。
			visible.value = false;
			uni.navigateTo({ url: "/pages/ai/chat" });
			return;
		}
		reset();
	},
);

watch(
	() => demo.value.role,
	() => {
		if (MOCK && props.modelValue) {
			reset();
		}
	},
);

function close() {
	clearInterval(typeTimer);
	visible.value = false;
}

function tip(text: string) {
	toast(text);
}

function runFlow(key: string) {
	if (busy.value) {
		return;
	}
	const f = role.value.flows[key];
	if (!f) {
		return;
	}

	busy.value = true;
	pushUser(f.q);

	setTimeout(() => {
		pushMsg({ who: "bot", kind: "tools", tools: f.tools });

		setTimeout(() => {
			pushBotText(f.text, () => {
				if (f.card) {
					let rows: [string, string][] = [];
					if (f.card.type === "list") {
						rows = f.card.rows;
					} else {
						rows = f.card.items.map(
							(it) => [it[0], [it[1], it[2]].filter(Boolean).join(" · ")] as [string, string],
						);
					}
					pushMsg({
						who: "bot",
						kind: "card",
						rows,
						link: f.link,
						linkToast: f.linkToast,
						openFirst: f.openFirst,
					});
				}
				if (f.action) {
					pushMsg({ who: "bot", kind: "action", action: f.action });
				}
				busy.value = false;
			});
		}, 620);
	}, 560);
}

function confirmAction(m: Msg) {
	const a = m.action!;
	toast(a.tool[0] + " · " + a.tool[1]);
	if (demo.value.role === "guide") {
		demo.value.createdVisits = true;
	}
	// 已确认的卡片变为完成态，避免重复点确认
	m.kind = "done";
	m.text = "已确认：" + a.title;
	pushMsg({ who: "bot", kind: "text", text: a.result });
}

function cancelAction(m: Msg) {
	m.kind = "done";
	m.text = "已取消：" + m.action!.title;
	pushMsg({ who: "bot", kind: "text", text: "好，先不建。需要时再说一声。" });
	toast("已取消");
}

function onLink(link: string, linkToast?: string, openFirst?: boolean) {
	if (openFirst && demo.value.role === "guide") {
		visible.value = false;
		uni.navigateTo({ url: "/pages/task/detail?id=g1" });
		return;
	}
	toast(linkToast || link);
}

function send() {
	const val = (inputText.value || "").trim();
	if (!val) {
		toast("点下面的示例问题，或输入你的问题");
		return;
	}
	inputText.value = "";
	const hit = role.value.chips.find((c) => c.q === val);
	if (hit) {
		runFlow(hit.k);
	} else {
		pushUser(val);
		pushBotText("原型里只内置了示例问题。正式版里，这句话会交给小芬实时查数据再回答。");
	}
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

.xf-bubble {
	padding: 20rpx 26rpx;
	border-radius: 34rpx;
	font-size: 26rpx;
	line-height: 1.5;
	white-space: pre-wrap;
	word-break: break-word;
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

.xf-tool__time {
	color: #8a8a92;
}

.xf-cardish {
	margin-top: 12rpx;
	width: 100%;
	background: #efe8f7;
	border: 1rpx solid #d2c2e8;
	border-radius: 26rpx;
	padding: 18rpx;
	box-sizing: border-box;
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

.xf-action {
	margin-top: 12rpx;
	width: 100%;
	background: #efe8f7;
	border: 1rpx solid #d2c2e8;
	border-radius: 26rpx;
	padding: 22rpx;
	box-sizing: border-box;
}

.xf-action.is-done {
	background: #f0f0f4;
	border-color: #e6e6ec;
}

.xf-action__title {
	display: block;
	font-size: 27rpx;
	font-weight: 500;
	line-height: 1.4;
}

.xf-action__desc {
	display: block;
	margin-top: 8rpx;
	font-size: 22rpx;
	color: #8a8a92;
	line-height: 1.45;
}

.xf-action__btns {
	display: flex;
	gap: 14rpx;
	margin-top: 18rpx;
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

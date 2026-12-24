<template>
	<!-- 语音转写结果卡（输入栏上方）：文字直接可编辑，确认后发送或取消/重新说 -->
	<view class="avr" :class="`is-${tone}`">
		<view class="avr__head">
			<view class="avr__badge">
				<ui-icon name="mic" :size="22" color="#FFFFFF" />
			</view>
			<text class="avr__title">语音识别结果</text>
			<text class="avr__hint">可直接编辑</text>
		</view>
		<textarea
			v-model="model"
			class="avr__input"
			placeholder="识别结果为空，可手动输入"
			placeholder-class="avr__ph"
			:maxlength="2000"
			:auto-height="true"
			:disabled="sending"
			:adjust-position="!customKeyboard"
			@keyboardheightchange="onKb"
		/>
		<view class="avr__actions">
			<view class="avr__btn is-ghost" :class="{ 'is-disabled': sending }" @tap="onCancel">
				<text>取消</text>
			</view>
			<view class="avr__btn is-ghost" :class="{ 'is-disabled': sending }" @tap="onRetry">
				<text>重新说</text>
			</view>
			<view
				class="avr__btn is-primary"
				:class="{ 'is-disabled': sending || !text.trim() }"
				@tap="onSend"
			>
				<text>{{ sending ? "发送中…" : "发送" }}</text>
			</view>
		</view>
	</view>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import UiIcon from "/@/components/ui-icon.vue";

const props = defineProps({
	/** 转写文本（可编辑） */
	text: { type: String, default: "" },
	/** 发送中：禁用编辑与操作，防重复发送 */
	sending: { type: Boolean, default: false },
	/** 主题色：purple（半屏弹层）/ blue（整页） */
	tone: { type: String, default: "purple" },
	/** 自定义键盘顶起（半屏弹层传 true：textarea 关原生顶页，heightchange 交父级平移弹层） */
	customKeyboard: { type: Boolean, default: false },
});

const emit = defineEmits(["update:text", "send", "cancel", "retry", "keyboardheightchange"]);

const model = computed({
	get: () => props.text,
	set: (v: string) => emit("update:text", v),
});

function onSend() {
	if (props.sending || !props.text.trim()) return;
	emit("send");
}

function onCancel() {
	if (props.sending) return;
	emit("cancel");
}

function onRetry() {
	if (props.sending) return;
	emit("retry");
}

function onKb(e: any) {
	if (props.customKeyboard) emit("keyboardheightchange", e);
}
</script>

<style lang="scss" scoped>
.avr {
	display: flex;
	flex-direction: column;
	gap: 14rpx;
	padding: 20rpx;
	border-radius: 28rpx;
	background: #f3f1f6;
	border: 1rpx solid #d2c2e8;
	box-sizing: border-box;

	&.is-blue {
		background: #ffffff;
		border-color: #dbeafe;
		box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.04);
	}
}

.avr__head {
	display: flex;
	align-items: center;
	gap: 10rpx;
}

.avr__badge {
	width: 36rpx;
	height: 36rpx;
	border-radius: 50%;
	background: #6e47b0;
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
}

.is-blue .avr__badge {
	background: #2563eb;
}

.avr__title {
	font-size: 24rpx;
	font-weight: 500;
	color: #2a2a2e;
}

.avr__hint {
	font-size: 21rpx;
	color: #8a8a92;
	margin-left: auto;
}

.avr__input {
	width: 100%;
	min-height: 76rpx;
	max-height: 280rpx;
	padding: 14rpx 18rpx;
	border-radius: 18rpx;
	background: #ffffff;
	border: 1rpx solid #e6e6ec;
	font-size: 27rpx;
	line-height: 1.5;
	color: #2a2a2e;
	box-sizing: border-box;
}

.is-blue .avr__input {
	background: #f8fafc;
	border-color: #e2e8f0;
}

.avr__ph {
	color: #a8a8b0;
}

.avr__actions {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 14rpx;
}

.avr__btn {
	height: 58rpx;
	padding: 0 28rpx;
	border-radius: 999rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 24rpx;
	font-weight: 500;

	&.is-ghost {
		background: #ffffff;
		border: 1rpx solid #e6e6ec;
		color: #5c5c64;
	}

	&.is-primary {
		background: #6e47b0;
		color: #ffffff;
	}

	&.is-disabled {
		opacity: 0.45;
	}
}

.is-blue .avr__btn {
	&.is-ghost {
		border-color: #e2e8f0;
		color: #64748b;
	}

	&.is-primary {
		background: #2563eb;
	}
}
</style>

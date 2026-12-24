import { computed, nextTick, ref, type Ref } from "vue";
import { MAX_VOICE_MS, useVoiceInput } from "./useVoiceInput";

/**
 * 小芬语音输入交互状态（ai-chat-sheet 半屏弹层与 pages/ai/chat 整页共用）:
 * 文字模式 ⇄ 语音模式切换、按住说话/松手结束、转写结果（可编辑）发送/取消/重新说。
 * 只搭状态与动作，模板与视觉各自随入口主题；发送直接复用 useAiChat.send（trim 非空 + sending 互斥）。
 */

export interface UseAiVoiceOptions {
	/** useAiChat 的输入框聚焦 ref（切语音收键盘、切回文字重新聚焦） */
	inputFocus: Ref<boolean>;
	/** useAiChat 的发送中 ref（回复中不可起录） */
	sending: Ref<boolean>;
	/** useAiChat 的发送方法（传入文字时直接发送该文字） */
	send: (text?: string) => void | Promise<void>;
	/** 进入语音模式时回调（如半屏弹层收起键盘顶起量） */
	onEnterVoice?: () => void;
}

/** 录音时长秒数 → mm:ss（UI 计时展示） */
export function formatVoiceDuration(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds || 0));
	const mm = String(Math.floor(s / 60)).padStart(2, "0");
	const ss = String(s % 60).padStart(2, "0");
	return `${mm}:${ss}`;
}

/** 上滑取消阈值(px)：按住后手指上移超过该距离，松手取消本次录音（不上传） */
export const CANCEL_SLIDE_PX = 40;

/** 触摸事件里取第一个触点的 Y 坐标（无触点/无事件时返回 null） */
function touchY(e?: { touches?: Array<{ clientY?: number }> }): number | null {
	const y = e?.touches?.[0]?.clientY;
	return typeof y === "number" ? y : null;
}

export function useAiVoice(options: UseAiVoiceOptions) {
	/** 输入栏模式：false 文字输入 / true 语音按钮 */
	const voiceMode = ref(false);
	/** 转写结果卡是否显示 */
	const resultOpen = ref(false);
	/** 转写结果（可直接编辑，发送前 trim 校验） */
	const resultText = ref("");
	/** 上滑取消态（按住中手指上移超过阈值，松手取消） */
	const cancelPending = ref(false);
	/** 本次按住起始 Y 坐标 */
	let pressStartY: number | null = null;

	const voice = useVoiceInput(
		(text) => {
			resultText.value = text;
			resultOpen.value = true;
		},
		{ canStart: () => !options.sending.value }
	);

	const { supported, recording, transcribing, elapsed } = voice;

	const maxSeconds = Math.floor(MAX_VOICE_MS / 1000);

	/** 语音按钮不可点（识别中/小芬回复中） */
	const voiceBusy = computed(() => transcribing.value || options.sending.value);

	const elapsedLabel = computed(() => formatVoiceDuration(elapsed.value));

	const voiceButtonLabel = computed(() => {
		if (transcribing.value) return "正在识别…";
		if (options.sending.value) return "小芬回复中…";
		if (recording.value) return cancelPending.value ? "松开 取消" : "松开 结束";
		return "按住 说话";
	});

	const voiceTip = computed(() => {
		if (transcribing.value) return "正在识别语音，请稍候…";
		if (options.sending.value) return "小芬回复中，稍后可继续语音";
		if (recording.value) {
			if (cancelPending.value) return "松开手指取消本次录音";
			return `录音中 ${elapsedLabel.value} / 最长 ${maxSeconds} 秒，上滑取消`;
		}
		return `按住按钮说话，单次最长 ${maxSeconds} 秒`;
	});

	/** 转写结果是否可发送（非空 + 非 sending） */
	const canSendResult = computed(
		() => !options.sending.value && resultText.value.trim().length > 0
	);

	/** 进入语音模式：收起键盘（inputFocus=false） */
	function enterVoiceMode() {
		if (!supported.value || voiceMode.value) return;
		voiceMode.value = true;
		options.inputFocus.value = false;
		options.onEnterVoice?.();
	}

	/** 退出语音模式：录音中先取消；可选重新聚焦输入框（切回文字模式） */
	function exitVoiceMode(focusInput = true) {
		if (recording.value) cancelRecording();
		if (!voiceMode.value) return;
		voiceMode.value = false;
		if (focusInput) {
			options.inputFocus.value = false;
			nextTick(() => {
				options.inputFocus.value = true;
			});
		}
	}

	/** 点话筒图标：文字模式 ⇄ 语音模式 */
	function toggleVoiceMode() {
		if (voiceMode.value) exitVoiceMode();
		else enterVoiceMode();
	}

	/** 按住语音大按钮（touchstart）：记录起始位置并开始录音（sending/transcribing 时不可起录） */
	function onVoicePressStart(e?: { touches?: Array<{ clientY?: number }> }) {
		if (options.sending.value || transcribing.value) return;
		pressStartY = touchY(e);
		cancelPending.value = false;
		voice.start();
	}

	/** 按住中滑动（touchmove）：上滑超过阈值标记取消，滑回阈值内恢复 */
	function onVoicePressMove(e?: { touches?: Array<{ clientY?: number }> }) {
		if (!recording.value) return;
		const y = touchY(e);
		if (y == null) return;
		const dy = pressStartY == null ? 0 : y - pressStartY;
		cancelPending.value = dy <= -CANCEL_SLIDE_PX;
	}

	/**
	 * 松手（touchend/touchcancel，按钮或全屏容器兜底均可触发）：
	 * 上滑取消态 → 取消不上传；否则结束录音并转写；未起录时幂等无操作。
	 */
	function onVoicePressEnd() {
		const cancelled = cancelPending.value;
		cancelPending.value = false;
		pressStartY = null;
		if (!recording.value) return;
		if (cancelled) voice.cancel();
		else voice.stop();
	}

	/** 取消录音（按钮/切回文字/关闭弹层；不上传，等 onStop 丢弃后提示已取消） */
	function cancelRecording() {
		cancelPending.value = false;
		pressStartY = null;
		if (recording.value) voice.cancel();
	}

	/** 编辑转写结果（结果卡 textarea 双向更新） */
	function setResultText(text: string) {
		resultText.value = text;
	}

	/** 丢弃转写结果并关闭结果卡 */
	function discardResult() {
		resultText.value = "";
		resultOpen.value = false;
	}

	/** 重新说：丢弃转写结果并回到语音模式（长按语义下需重新按住按钮起录，不自动起录） */
	function retryVoice() {
		if (options.sending.value) return;
		cancelPending.value = false;
		discardResult();
		if (!voiceMode.value) enterVoiceMode();
	}

	/** 发送转写结果：trim 非空 + sending 互斥，复用现有发送流程 */
	function sendResult() {
		const text = resultText.value.trim();
		if (!text || options.sending.value) return;
		discardResult();
		options.send(text);
	}

	/** 关闭弹层/离页时取消进行中的录音 */
	function cancelOnClose() {
		cancelPending.value = false;
		pressStartY = null;
		if (recording.value) voice.cancel();
	}

	/** 销毁：停录音与计时，忽略迟到回调 */
	function dispose() {
		cancelPending.value = false;
		pressStartY = null;
		voice.dispose();
	}

	return {
		voiceMode,
		resultOpen,
		resultText,
		supported,
		recording,
		transcribing,
		elapsed,
		cancelPending,
		elapsedLabel,
		voiceBusy,
		voiceButtonLabel,
		voiceTip,
		canSendResult,
		enterVoiceMode,
		exitVoiceMode,
		toggleVoiceMode,
		onVoicePressStart,
		onVoicePressMove,
		onVoicePressEnd,
		cancelRecording,
		setResultText,
		discardResult,
		retryVoice,
		sendResult,
		cancelOnClose,
		dispose,
	};
}

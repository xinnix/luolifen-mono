import { computed, nextTick, ref, type Ref } from "vue";
import { MAX_VOICE_MS, useVoiceInput } from "./useVoiceInput";
import { toast } from "/@/utils/feedback";
import { triggerVoiceHaptic } from "/@/utils/haptics";

/**
 * 小芬语音交互状态机（瘦身版：5 步 → 1~2 步）：
 * - 按住说话，松手默认直接发送（不再强制弹出挡屏的二次确认卡）；
 * - 上滑 ≥40px：取消本次录音（不上传）；
 * - 右滑 ≥60px：转写完成后回填到输入框并切回文字模式聚焦，并给出轻提示「已转为文字，可微调后发送」；
 * - 兼容全屏根节点 touchend/touchcancel/mouseup 兜底（支持 TouchEvent 与 H5 MouseEvent 坐标读取）。
 */

export type VoiceGestureAction = "send" | "cancel" | "to_text";

export interface UseAiVoiceOptions {
	/** 输入框文本 ref（右滑转文字时回填） */
	input?: Ref<string>;
	/** 输入框聚焦 ref（切语音收键盘、右滑转文字/切回文字重新聚焦） */
	inputFocus: Ref<boolean>;
	/** 发送中 ref（回复中不可起录） */
	sending: Ref<boolean>;
	/** 直接发送回调 */
	send: (text?: string) => void | Promise<void>;
	/** 右滑转文字回调（未传时默认写回 input + exitVoiceMode(true)） */
	onToText?: (text: string) => void;
	/** 进入语音模式时回调（如收起键盘顶起量） */
	onEnterVoice?: () => void;
}

/** 录音时长秒数 → mm:ss（UI 计时展示） */
export function formatVoiceDuration(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds || 0));
	const mm = String(Math.floor(s / 60)).padStart(2, "0");
	const ss = String(s % 60).padStart(2, "0");
	return `${mm}:${ss}`;
}

/** 上滑取消阈值(px)：按住后手指上移超过该距离，松手取消本次录音 */
export const CANCEL_SLIDE_PX = 40;
/** 右滑转文字阈值(px)：按住后手指右移超过该距离，松手后转写填入输入框供微调 */
export const EDIT_SLIDE_PX = 60;

type TouchPoint = { clientX?: number; clientY?: number };
type PointerLikeEvent = {
	touches?: TouchPoint[];
	changedTouches?: TouchPoint[];
	clientX?: number;
	clientY?: number;
};

function pointerPoint(e?: PointerLikeEvent): { x: number | null; y: number | null } {
	const pt = e?.touches?.[0] || e?.changedTouches?.[0] || e;
	return {
		x: typeof pt?.clientX === "number" ? pt.clientX : null,
		y: typeof pt?.clientY === "number" ? pt.clientY : null,
	};
}

export function useAiVoice(options: UseAiVoiceOptions) {
	/** 输入栏模式：false 文字输入 / true 语音按钮 */
	const voiceMode = ref(false);
	/** 当前手势意图：send（松手直发）/ cancel（上滑取消）/ to_text（右滑转文字微调） */
	const gesture = ref<VoiceGestureAction>("send");
	/** 兼容旧布尔计算属性 */
	const cancelPending = computed(() => gesture.value === "cancel");
	const toTextPending = computed(() => gesture.value === "to_text");

	let pressStartX: number | null = null;
	let pressStartY: number | null = null;
	/** 松手瞬间的目标动作（供异步 ASR 返回后决定直发还是回填输入框） */
	let releaseAction: "send" | "to_text" = "send";

	const voice = useVoiceInput(
		(text) => {
			const clean = text.trim();
			if (!clean) return;
			if (releaseAction === "to_text") {
				toast("已转为文字，可微调后发送");
				if (options.onToText) {
					options.onToText(clean);
				} else {
					if (options.input) {
						options.input.value = clean;
					}
					exitVoiceMode(true);
				}
				return;
			}
			// 默认：松手直接发送
			if (!options.sending.value) {
				options.send(clean);
			}
		},
		{ canStart: () => !options.sending.value }
	);

	const { supported, recording, starting, transcribing, simulated, elapsed } = voice;

	const maxSeconds = Math.floor(MAX_VOICE_MS / 1000);

	/** 语音按钮不可点（识别中/小芬回复中） */
	const voiceBusy = computed(() => transcribing.value || options.sending.value);

	const elapsedLabel = computed(() => formatVoiceDuration(elapsed.value));

	const voiceButtonLabel = computed(() => {
		if (transcribing.value) return "正在识别语音…";
		if (options.sending.value) return "小芬回复中…";
		if (recording.value) {
			if (gesture.value === "cancel") return "松手取消发送";
			if (gesture.value === "to_text") return "松手转文字编辑";
			return "松手直接发送";
		}
		return "按住说话 · 松手直发";
	});

	const voiceTip = computed(() => {
		if (transcribing.value) return "正在识别语音，请稍候…";
		if (options.sending.value) return "小芬回复中，稍后可继续语音";
		if (recording.value) {
			if (gesture.value === "cancel") return "松手取消本次发送";
			if (gesture.value === "to_text") return "松手后转为文字，可微调再发";
			return `录音中 ${elapsedLabel.value} · 松手直发 / 上滑取消 / 右滑转文字`;
		}
		return `按住说话松手直发（最长 ${maxSeconds} 秒，上滑取消 · 右滑转文字）`;
	});

	/** 进入语音模式：收起键盘（inputFocus=false），并触发统一录音权限预检 */
	function enterVoiceMode() {
		if (!supported.value || voiceMode.value) return;
		voiceMode.value = true;
		options.inputFocus.value = false;
		options.onEnterVoice?.();
		void voice.precheckPermission();
	}

	/** 退出语音模式：录音/预检中先取消；可选重新聚焦输入框（切回文字模式） */
	function exitVoiceMode(focusInput = true) {
		cancelRecording();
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

	/** 按住开始录音（sending/transcribing 时不可起录） */
	function onVoicePressStart(e?: PointerLikeEvent): boolean {
		if (options.sending.value || transcribing.value) return false;
		const pt = pointerPoint(e);
		pressStartX = pt.x;
		pressStartY = pt.y;
		gesture.value = "send";
		releaseAction = "send";
		const started = voice.start();
		// 仅在真正起录成功时振动一次：权限预检等待/起录失败/重复按下不会多振
		if (started && recording.value) triggerVoiceHaptic();
		return started;
	}

	/** 根据当前坐标更新手势态（上滑优先判定取消，其次右滑判定转文字） */
	function updateGestureFromEvent(e?: PointerLikeEvent) {
		const pt = pointerPoint(e);
		const dy = pt.y != null && pressStartY != null ? pt.y - pressStartY : 0;
		const dx = pt.x != null && pressStartX != null ? pt.x - pressStartX : 0;

		if (dy <= -CANCEL_SLIDE_PX) {
			gesture.value = "cancel";
		} else if (dx >= EDIT_SLIDE_PX) {
			gesture.value = "to_text";
		} else {
			gesture.value = "send";
		}
	}

	/** 按住中滑动（touchmove / mousemove） */
	function onVoicePressMove(e?: PointerLikeEvent) {
		if (!recording.value) return;
		updateGestureFromEvent(e);
	}

	/**
	 * 松手（touchend / touchcancel / mouseup，按钮或全屏容器兜底均可触发）：
	 * 读取 changedTouches 或 mouse 坐标做最后一次手势校准；未起录时幂等无操作。
	 */
	function onVoicePressEnd(e?: PointerLikeEvent) {
		if (recording.value && e) {
			const pt = pointerPoint(e);
			if (pt.x != null || pt.y != null) {
				updateGestureFromEvent(e);
			}
		}
		const action = gesture.value;
		gesture.value = "send";
		pressStartX = null;
		pressStartY = null;
		if (!recording.value) {
			// 权限预检窗口松手：静默复位，不进入录音态、不提示
			if (starting.value) voice.stop();
			return;
		}
		if (action === "cancel") {
			voice.cancel();
			return;
		}
		releaseAction = action === "to_text" ? "to_text" : "send";
		voice.stop();
	}

	/** 主动取消录音/尚未起录的预检态 */
	function cancelRecording() {
		gesture.value = "send";
		pressStartX = null;
		pressStartY = null;
		if (recording.value) voice.cancel();
		else if (starting.value) voice.stop();
	}

	/** 关闭弹层/离页时取消进行中的录音 */
	function cancelOnClose() {
		cancelRecording();
	}

	/** 销毁：停录音与计时，忽略迟到回调 */
	function dispose() {
		gesture.value = "send";
		pressStartX = null;
		pressStartY = null;
		voice.dispose();
	}

	return {
		voiceMode,
		gesture,
		supported,
		recording,
		starting,
		transcribing,
		simulated,
		elapsed,
		cancelPending,
		toTextPending,
		elapsedLabel,
		voiceBusy,
		voiceButtonLabel,
		voiceTip,
		enterVoiceMode,
		exitVoiceMode,
		toggleVoiceMode,
		onVoicePressStart,
		onVoicePressMove,
		onVoicePressEnd,
		cancelRecording,
		cancelOnClose,
		dispose,
	};
}

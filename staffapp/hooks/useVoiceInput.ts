import { computed, getCurrentInstance, onUnmounted, ref } from "vue";
import { mallUpload } from "/@/cool/service/mall";
import { experience } from "/@/mock/experience/state";
import { toast } from "/@/utils/feedback";

/**
 * 小芬「按住说话」语音录音与 ASR 转写底层 hook：
 * - 产线模式：仅微信小程序且 RecorderManager 可用时启用（mp3，800ms~60s，含起录窗口竞争态保护；
 *   松手上传 `/api/staff/asr`，404 自动回落 `/api/assistant/asr`；拒绝权限引导 openSetting）。
 * - 体验模式（`experience.active`）：全端（微信小程序 & H5）放开语音体验！
 *   - H5 端自动走本地模拟录音计时器（最长 60s，松手走体验模式模拟转写）；
 *   - 微信小程序端优先真实录音，若未授权/拒绝权限/底层异常则优雅无缝回落为模拟录音，不阻断演示。
 */

/** 产线最短有效录音(ms)：过短丢弃避免空识别 */
const MIN_VOICE_MS = 800;
/** 体验模式模拟录音最短有效时长(ms)：更轻快容错 */
const MIN_SIMULATED_VOICE_MS = 300;
/** 单次录音上限(ms)：RecorderManager duration 参数，到点自动结束 */
export const MAX_VOICE_MS = 60_000;

export interface UseVoiceInputOptions {
	/** 返回 false 时不允许起录（如小芬回复中 sending 互斥） */
	canStart?: () => boolean;
}

/** 当前平台是否具备原生录音能力（仅微信小程序且存在 RecorderManager） */
function detectNativeSupported(): boolean {
	let supported = false;
	// #ifdef MP-WEIXIN
	supported = typeof uni !== "undefined" && typeof uni.getRecorderManager === "function";
	// #endif
	return supported;
}

/** 从 ASR 响应体提取纯文本（兼容 { data: { text } } 与 { text }） */
function extractAsrText(body: any): string {
	return String(body?.data?.text ?? body?.text ?? "").trim();
}

/** 优先调 /api/staff/asr，404 自动兼容回落一次 /api/assistant/asr */
async function uploadAsrWithFallback(filePath: string): Promise<string> {
	try {
		const res = await mallUpload<{ data?: { text?: string }; text?: string }>(
			"/api/staff/asr",
			filePath
		);
		return extractAsrText(res);
	} catch (err: any) {
		if (err?.statusCode === 404) {
			const fallbackRes = await mallUpload<{ data?: { text?: string }; text?: string }>(
				"/api/assistant/asr",
				filePath
			);
			return extractAsrText(fallbackRes);
		}
		throw err;
	}
}

export function useVoiceInput(
	onTranscribed: (text: string) => void,
	options?: UseVoiceInputOptions
) {
	const nativeSupported = ref(detectNativeSupported());
	/** 产线仅原生录音可用时显示；体验模式全端（小程序 + H5）开放语音体验 */
	const supported = computed(() => nativeSupported.value || experience.active);
	const recording = ref(false);
	const transcribing = ref(false);
	/** 是否处于体验模式本地模拟录音态 */
	const simulated = ref(false);
	/** 录音已进行秒数（UI 计时显示；到 60s 自动停止） */
	const elapsed = ref(0);

	let recorder: UniApp.RecorderManager | null = null;
	let startedAt = 0;
	let elapsedTimer: ReturnType<typeof setInterval> | null = null;
	let maxDurationTimer: ReturnType<typeof setTimeout> | null = null;
	/** 取消标记：true 时本次结束丢弃录音、不上传 */
	let cancelPending = false;
	/** 已请求停止：等 onStop 回调期间防止重复 stop（touchend/touchcancel 幂等） */
	let stopRequested = false;
	/** start() 已调用但 recorder.onStart 尚未回调（异步起录窗口，首次授权/底层准备期间） */
	let starting = false;
	/** 页面/弹层销毁：忽略迟到回调 */
	let disposed = false;

	function clearTimers() {
		if (elapsedTimer) {
			clearInterval(elapsedTimer);
			elapsedTimer = null;
		}
		if (maxDurationTimer) {
			clearTimeout(maxDurationTimer);
			maxDurationTimer = null;
		}
	}

	/** 复位录音态与计时（不触发上传/提示） */
	function resetRecordingState() {
		clearTimers();
		recording.value = false;
		simulated.value = false;
		starting = false;
		stopRequested = false;
		elapsed.value = 0;
	}

	function startElapsedTimer(isSimulated: boolean) {
		clearTimers();
		elapsed.value = 0;
		elapsedTimer = setInterval(() => {
			const maxSeconds = Math.floor(MAX_VOICE_MS / 1000);
			elapsed.value = Math.min(Math.floor((Date.now() - startedAt) / 1000), maxSeconds);
		}, 250);
		if (isSimulated) {
			maxDurationTimer = setTimeout(() => {
				if (recording.value && simulated.value) {
					stop();
				}
			}, MAX_VOICE_MS);
		}
	}

	/** 启动体验模式本地模拟录音（仅限 experience.active，绝不用于产线） */
	function startSimulatedRecording() {
		simulated.value = true;
		recording.value = true;
		starting = false;
		stopRequested = false;
		startElapsedTimer(true);
	}

	/** 录音结束（松手/取消/60s 到点）→ 上传转写；取消与过短丢弃 */
	function finishRecording(tempFilePath: string | undefined, wasSimulated = false) {
		clearTimers();
		recording.value = false;
		simulated.value = false;
		starting = false;
		stopRequested = false;
		elapsed.value = 0;
		const cancelled = cancelPending;
		cancelPending = false;
		if (cancelled) {
			if (!disposed) toast("已取消");
			return;
		}
		const recordedMs = Date.now() - startedAt;
		const minMs = wasSimulated ? MIN_SIMULATED_VOICE_MS : MIN_VOICE_MS;
		if (disposed) return;
		if (!tempFilePath || recordedMs < minMs) {
			toast("说话时间太短，请再说一次");
			return;
		}
		transcribing.value = true;
		uploadAsrWithFallback(tempFilePath)
			.then((text) => {
				if (disposed) return;
				if (text) {
					onTranscribed(text);
				} else {
					toast("没听清，请再说一次");
				}
			})
			.catch((e: any) => {
				if (disposed) return;
				toast(e?.message || "识别失败，请重试");
			})
			.finally(() => {
				transcribing.value = false;
			});
	}

	function ensureRecorder(): UniApp.RecorderManager {
		if (recorder) return recorder;
		recorder = uni.getRecorderManager();
		recorder.onStart(() => {
			starting = false;
			if (disposed) {
				try {
					recorder?.stop();
				} catch {
					// 已销毁：尽力停掉底层录音
				}
				return;
			}
			// 松手/取消发生在起录窗口（onStart 之前）：此时补一次 stop，
			// 否则起录尚未完成时调用的 stop 会被底层忽略，表现为「松手不停、再点一下才停」。
			if (recording.value && !simulated.value && stopRequested) {
				try {
					recorder?.stop();
				} catch {
					resetRecordingState();
					cancelPending = false;
				}
			}
		});
		recorder.onStop((res) => {
			if (simulated.value) return;
			finishRecording(res.tempFilePath, false);
		});
		recorder.onError((res) => {
			if (disposed) {
				resetRecordingState();
				cancelPending = false;
				return;
			}
			// 体验模式下若未授权麦克风或模拟器录音报错：无缝回落为本地模拟录音，不阻断体验
			if (experience.active) {
				if (stopRequested) {
					finishRecording("experience://simulated-voice.mp3", true);
					return;
				}
				startSimulatedRecording();
				return;
			}
			resetRecordingState();
			cancelPending = false;
			// 产线授权拒绝(start 时自动弹授权窗，用户拒绝后走这里)：引导去设置页开权限
			if (/auth|deny|permission/i.test(res.errMsg ?? "")) {
				uni.showModal({
					title: "需要录音权限",
					content: "语音输入需要使用麦克风，请在设置中允许",
					confirmText: "去设置",
					success: (r) => {
						if (r.confirm) uni.openSetting();
					},
				});
				return;
			}
			console.error("录音错误:", res.errMsg);
			toast("录音失败，请重试");
		});
		return recorder;
	}

	/** 按住开始录音：幂等防重入（录音中/转写中/发送中不重复起录） */
	function start(): boolean {
		nativeSupported.value = detectNativeSupported();
		if (
			!supported.value ||
			disposed ||
			recording.value ||
			transcribing.value ||
			options?.canStart?.() === false
		) {
			return false;
		}
		cancelPending = false;
		stopRequested = false;
		startedAt = Date.now();

		// H5 或无原生录音器时：仅体验模式启动本地模拟录音计时器
		if (!nativeSupported.value) {
			if (!experience.active) return false;
			startSimulatedRecording();
			return true;
		}

		const rec = ensureRecorder();
		simulated.value = false;
		recording.value = true;
		starting = true;
		startElapsedTimer(false);
		try {
			rec.start({ format: "mp3", duration: MAX_VOICE_MS });
		} catch {
			if (experience.active) {
				startSimulatedRecording();
				return true;
			}
			resetRecordingState();
			cancelPending = false;
			return false;
		}
		return true;
	}

	/** 松手停止录音 → 上传转写（幂等，重复调用只 stop 一次） */
	function stop() {
		if (!recording.value || stopRequested) return;
		stopRequested = true;
		if (simulated.value) {
			finishRecording("experience://simulated-voice.mp3", true);
			return;
		}
		if (starting) return;
		try {
			recorder?.stop();
		} catch {
			if (experience.active) {
				finishRecording("experience://simulated-voice.mp3", true);
				return;
			}
			resetRecordingState();
			cancelPending = false;
		}
	}

	/** 取消本次录音：停止且不上传 */
	function cancel() {
		if (!recording.value || stopRequested) return;
		stopRequested = true;
		cancelPending = true;
		if (simulated.value) {
			finishRecording(undefined, true);
			return;
		}
		if (starting) return;
		try {
			recorder?.stop();
		} catch {
			cancelPending = false;
			resetRecordingState();
			toast("已取消");
		}
	}

	/** 组件/页面销毁：停止录音与计时，忽略迟到回调 */
	function dispose() {
		disposed = true;
		clearTimers();
		if (recording.value) {
			cancelPending = true;
			stopRequested = true;
			if (!simulated.value) {
				try {
					recorder?.stop();
				} catch {
					// ignore
				}
			}
			resetRecordingState();
		}
	}

	if (getCurrentInstance()) {
		onUnmounted(dispose);
	}

	return {
		supported,
		recording,
		transcribing,
		simulated,
		elapsed,
		start,
		stop,
		cancel,
		dispose,
	};
}

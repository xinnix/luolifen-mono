import { getCurrentInstance, onUnmounted, ref } from "vue";
import { mallUpload } from "/@/cool/service/mall";
import { toast } from "/@/utils/feedback";

/**
 * 小芬「按住说话」语音录音与 ASR 转写底层 hook：
 * - 按住起录（mp3，800ms~60s，含起录窗口竞争态保护：onStart 前松手会在 onStart 补 stop）；
 * - 松手上传 `/api/staff/asr`（若服务端返回 404 自动兼容回落一次 `/api/assistant/asr`）；
 * - 仅微信小程序且录音能力存在时启用（supported=true）；授权拒绝引导 openSetting。
 */

/** 最短有效录音(ms)：过短丢弃避免空识别 */
const MIN_VOICE_MS = 800;
/** 单次录音上限(ms)：RecorderManager duration 参数，到点自动 onStop */
export const MAX_VOICE_MS = 60_000;

export interface UseVoiceInputOptions {
	/** 返回 false 时不允许起录（如小芬回复中 sending 互斥） */
	canStart?: () => boolean;
}

/** 当前平台是否可用录音：仅微信小程序且运行时存在 RecorderManager */
function detectSupported(): boolean {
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
	const supported = ref(detectSupported());
	const recording = ref(false);
	const transcribing = ref(false);
	/** 录音已进行秒数（UI 计时显示；到 60s 由 RecorderManager 自动停止） */
	const elapsed = ref(0);

	let recorder: UniApp.RecorderManager | null = null;
	let startedAt = 0;
	let elapsedTimer: ReturnType<typeof setInterval> | null = null;
	/** 取消标记：true 时本次 onStop 丢弃录音、不上传 */
	let cancelPending = false;
	/** 已请求停止：等 onStop 回调期间防止重复 stop（touchend/touchcancel 幂等） */
	let stopRequested = false;
	/** start() 已调用但 recorder.onStart 尚未回调（异步起录窗口，首次授权/底层准备期间） */
	let starting = false;
	/** 页面/弹层销毁：忽略迟到回调 */
	let disposed = false;

	function clearElapsedTimer() {
		if (elapsedTimer) {
			clearInterval(elapsedTimer);
			elapsedTimer = null;
		}
	}

	/** 复位录音态与计时（不触发上传/提示） */
	function resetRecordingState() {
		clearElapsedTimer();
		recording.value = false;
		starting = false;
		stopRequested = false;
		elapsed.value = 0;
	}

	function startElapsedTimer() {
		clearElapsedTimer();
		elapsed.value = 0;
		elapsedTimer = setInterval(() => {
			const maxSeconds = Math.floor(MAX_VOICE_MS / 1000);
			elapsed.value = Math.min(Math.floor((Date.now() - startedAt) / 1000), maxSeconds);
		}, 250);
	}

	/** 录音结束（松手/取消/60s 到点）→ 上传转写；取消与过短丢弃 */
	function finishRecording(tempFilePath: string | undefined) {
		clearElapsedTimer();
		recording.value = false;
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
		if (disposed) return;
		if (!tempFilePath || recordedMs < MIN_VOICE_MS) {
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
			if (recording.value && stopRequested) {
				try {
					recorder?.stop();
				} catch {
					resetRecordingState();
					cancelPending = false;
				}
			}
		});
		recorder.onStop((res) => finishRecording(res.tempFilePath));
		recorder.onError((res) => {
			resetRecordingState();
			cancelPending = false;
			if (disposed) return;
			// 授权拒绝(start 时自动弹授权窗，用户拒绝后走这里)：引导去设置页开权限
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
		const rec = ensureRecorder();
		recording.value = true;
		starting = true;
		startElapsedTimer();
		try {
			rec.start({ format: "mp3", duration: MAX_VOICE_MS });
		} catch {
			resetRecordingState();
			cancelPending = false;
			return false;
		}
		return true;
	}

	/** 松手停止录音 → recorder.onStop → 上传转写（幂等，重复调用只 stop 一次） */
	function stop() {
		if (!recording.value || stopRequested) return;
		stopRequested = true;
		if (starting) return;
		try {
			recorder?.stop();
		} catch {
			resetRecordingState();
			cancelPending = false;
		}
	}

	/** 取消本次录音：停止且不上传（onStop 里按取消标记丢弃） */
	function cancel() {
		if (!recording.value || stopRequested) return;
		stopRequested = true;
		cancelPending = true;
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
		clearElapsedTimer();
		if (recording.value) {
			cancelPending = true;
			stopRequested = true;
			try {
				recorder?.stop();
			} catch {
				// ignore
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
		elapsed,
		start,
		stop,
		cancel,
		dispose,
	};
}

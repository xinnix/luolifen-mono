import { computed, getCurrentInstance, onUnmounted, ref } from "vue";
import { mallUpload } from "/@/cool/service/mall";
import { experience } from "/@/mock/experience/state";
import { toast } from "/@/utils/feedback";
import {
	checkPrivacyAuthorization,
	classifyRecordError,
	ensureRecordPermission,
	getRecordScopeState,
	hasRecordPermissionApi,
	shouldCheckRecordPermission,
	type RecordPermissionResult,
} from "/@/utils/record-permission";

/**
 * 小芬「按住说话」语音录音与 ASR 转写底层 hook：
 * - 产线模式：仅微信小程序且 RecorderManager 可用时启用（mp3，800ms~60s，含起录窗口竞争态保护；
 *   松手上传 `/api/staff/asr`，404 自动回落 `/api/assistant/asr`；拒绝权限引导 openSetting）。
 * - 起录前统一预检：产线已授权时保持按住即录；未授权时不起录、不进入录音态，
 *   先弹说明引导再调起隐私授权/scope.authorize；授权成功后提示再次按住说话。
 * - 隐私/权限错误按 errno/errMsg 精确分类（隐私协议未声明、隐私未同意、scope 拒绝、其他）。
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
	/** 已发起起录但尚未真正进入录音态（权限预检窗口 / 等待 recorder.onStart） */
	const starting = ref(false);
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
	/** 页面/弹层销毁：忽略迟到回调 */
	let disposed = false;
	/** 已确认 scope.record 已授权（预加载或预检成功后缓存，后续按住可同步起录） */
	let scopeGranted = false;
	/** 按压序号：松手/取消后递增，使过期的权限预检回调失效 */
	let startToken = 0;
	/** 进行中的权限预检（含说明/引导弹窗），避免重复弹窗 */
	let permissionFlowPromise: Promise<RecordPermissionResult> | null = null;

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
		starting.value = false;
		stopRequested = false;
		elapsed.value = 0;
	}

	/** 静默复位尚未起录的预检按压态（松手/取消），不提示、不进入录音态 */
	function abortPendingStart() {
		startToken++;
		if (!recording.value) {
			starting.value = false;
			stopRequested = false;
			cancelPending = false;
		}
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
		starting.value = false;
		stopRequested = false;
		startElapsedTimer(true);
	}

	/** 录音结束（松手/取消/60s 到点）→ 上传转写；取消与过短丢弃 */
	function finishRecording(tempFilePath: string | undefined, wasSimulated = false) {
		clearTimers();
		recording.value = false;
		simulated.value = false;
		starting.value = false;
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

	/** 授权拒绝：引导去设置页开启麦克风 */
	function guideOpenSetting() {
		uni.showModal({
			title: "需要录音权限",
			content: "语音输入需要使用麦克风，请在设置中允许",
			confirmText: "去设置",
			success: (r) => {
				if (r.confirm) uni.openSetting();
			},
		});
	}

	/** 隐私协议未同意：提示需同意《用户隐私保护指引》，确认后重新拉起隐私授权 */
	function guidePrivacyAgreement() {
		try {
			uni.showModal({
				title: "需要同意隐私保护指引",
				content: "小芬语音输入需要使用麦克风，请先同意《用户隐私保护指引》后再试",
				confirmText: "去同意",
				cancelText: "取消",
				success: (r) => {
					if (!r.confirm) return;
					void checkPrivacyAuthorization().then((privacy) => {
						if (privacy.ok) {
							toast("已同意隐私保护指引，请再次按住说话");
						}
					});
				},
			});
		} catch {
			// 弹窗失败静默忽略，不阻断主流程
		}
	}

	/** 授权前说明弹窗：确认「去授权」后由调用方触发 uni.authorize */
	function confirmRecordPermissionModal(): Promise<boolean> {
		return new Promise((resolve) => {
			try {
				uni.showModal({
					title: "需要录音权限",
					content: "语音输入需要使用麦克风，请允许使用麦克风权限",
					confirmText: "去授权",
					cancelText: "暂不",
					success: (r) => resolve(Boolean(r?.confirm)),
					fail: () => resolve(false),
				});
			} catch {
				resolve(false);
			}
		});
	}

	/** 统一权限预检流程（同一时刻只跑一条，避免重复弹窗） */
	function runPermissionFlow(): Promise<RecordPermissionResult> {
		if (permissionFlowPromise) return permissionFlowPromise;
		if (!hasRecordPermissionApi()) {
			return Promise.resolve({ ok: true, reason: "unsupported" });
		}
		permissionFlowPromise = ensureRecordPermission({
			beforeAuthorize: confirmRecordPermissionModal,
		})
			.then((result) => {
				if (result.ok) {
					if (
						result.reason === "already-granted" ||
						result.reason === "authorized" ||
						result.reason === "unsupported"
					) {
						scopeGranted = true;
					}
					if (result.reason === "authorized") {
						toast("已开启麦克风权限，请再次按住说话");
					}
				} else if (result.reason === "privacy-declined") {
					guidePrivacyAgreement();
				} else if (result.needOpenSetting) {
					guideOpenSetting();
				}
				return result;
			})
			.catch((e: unknown) => {
				console.error("录音权限预检异常:", e);
				scopeGranted = true;
				return { ok: true, reason: "unsupported" } as RecordPermissionResult;
			})
			.finally(() => {
				permissionFlowPromise = null;
			});
		return permissionFlowPromise;
	}

	/** 进入语音模式等场景的权限预检（未授权时弹说明/引导，不直接起录） */
	function precheckPermission(): Promise<RecordPermissionResult> {
		if (disposed) return Promise.resolve({ ok: true, reason: "unsupported" });
		if (!shouldCheckRecordPermission({ experienceActive: experience.active })) {
			return Promise.resolve({
				ok: true,
				reason: scopeGranted ? "already-granted" : "unsupported",
			});
		}
		if (scopeGranted) return Promise.resolve({ ok: true, reason: "already-granted" });
		return runPermissionFlow();
	}

	function ensureRecorder(): UniApp.RecorderManager {
		if (recorder) return recorder;
		recorder = uni.getRecorderManager();
		recorder.onStart(() => {
			starting.value = false;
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
			const errMsg = res?.errMsg ?? "";
			const errno = (res as { errno?: number })?.errno;
			starting.value = false;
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
			// 先判隐私类再判权限类，避免宽泛匹配 permission 误判
			const kind = classifyRecordError(errMsg, errno);
			if (kind === "privacy-not-declared") {
				console.error("录音错误（隐私协议未声明录音接口）:", { errno, errMsg });
				toast("语音服务暂不可用，请稍后再试");
				return;
			}
			if (kind === "privacy-not-authorized") {
				guidePrivacyAgreement();
				return;
			}
			if (kind === "scope-denied") {
				guideOpenSetting();
				return;
			}
			console.error("录音错误:", errMsg);
			toast("录音失败，请重试");
		});
		return recorder;
	}

	/** 真正调用 RecorderManager 起录（已授权 / 无权限 API / 体验模式路径） */
	function startNative(): boolean {
		const rec = ensureRecorder();
		simulated.value = false;
		recording.value = true;
		starting.value = true;
		stopRequested = false;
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

	/** 按住开始录音：幂等防重入（录音中/转写中/发送中不重复起录） */
	function start(): boolean {
		nativeSupported.value = detectNativeSupported();
		if (
			!supported.value ||
			disposed ||
			recording.value ||
			starting.value ||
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

		// 产线已授权（缓存命中）或无需预检：保持按住即录的同步体验
		const needCheck = shouldCheckRecordPermission({ experienceActive: experience.active });
		if (!needCheck || scopeGranted) {
			return startNative();
		}

		// 产线未确认授权：不起录、不进入录音/聆听态，先走统一权限预检
		starting.value = true;
		const token = ++startToken;
		void runPermissionFlow().then((result) => {
			if (token !== startToken || disposed) return;
			if (!result.ok) {
				if (!recording.value) {
					starting.value = false;
					stopRequested = false;
					cancelPending = false;
				}
				return;
			}
			if (result.reason === "authorized") {
				// 刚授权成功：已提示用户再次按住说话，不自动起录
				if (!recording.value) {
					starting.value = false;
					stopRequested = false;
				}
				return;
			}
			if (!starting.value || stopRequested || cancelPending) {
				if (!recording.value) {
					starting.value = false;
					stopRequested = false;
					cancelPending = false;
				}
				return;
			}
			startNative();
		});
		return true;
	}

	/** 松手停止录音 → 上传转写（幂等，重复调用只 stop 一次） */
	function stop() {
		if (!recording.value) {
			// 预检窗口松手：静默复位，不提示、不起录
			if (starting.value) abortPendingStart();
			return;
		}
		if (stopRequested) return;
		stopRequested = true;
		if (simulated.value) {
			finishRecording("experience://simulated-voice.mp3", true);
			return;
		}
		if (starting.value) return;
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
		if (!recording.value) {
			if (starting.value) abortPendingStart();
			return;
		}
		if (stopRequested) return;
		stopRequested = true;
		cancelPending = true;
		if (simulated.value) {
			finishRecording(undefined, true);
			return;
		}
		if (starting.value) return;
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
		startToken++;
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
		} else {
			starting.value = false;
			stopRequested = false;
		}
	}

	if (getCurrentInstance()) {
		onUnmounted(dispose);
	}

	// 预加载 scope.record 状态：已授权时首次按住即可同步起录，不增加异步等待与弹窗
	if (
		shouldCheckRecordPermission({ experienceActive: experience.active }) &&
		hasRecordPermissionApi()
	) {
		void getRecordScopeState().then((state) => {
			if (state === "granted") scopeGranted = true;
		});
	}

	return {
		supported,
		recording,
		starting,
		transcribing,
		simulated,
		elapsed,
		precheckPermission,
		start,
		stop,
		cancel,
		dispose,
	};
}

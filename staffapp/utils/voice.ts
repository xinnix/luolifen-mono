/**
 * 按住说话(语音→文字):录音上传 → mono /app/staff/bx/voice/transcribe → 美丽俱乐部 ASR(add-staff-voice-asr)。
 * 契约对齐美丽俱乐部 apps/miniapp useAssistantVoice:mp3 ≤60s、松手上传、<800ms 太短丢弃、
 * 授权拒绝引导 openSetting。仅微信小程序端启用(H5 录音兼容性参差且生产仅小程序,supported=false 隐藏入口)。
 * 与旧 WechatSI 插件版的差异:录音过程无实时逐字文本(服务端整段转写),
 * 松手后先回调 onTranscribing(页面展示「转写中」),全文经 onFinal 回来。
 * 起录前走统一录音权限预检(隐私保护指引 → scope.record → 说明弹窗 → authorize),
 * 未授权不起录、不进入录音态；错误按隐私/权限/其他精确分类。
 * 手动填写是兜底,页面不依赖语音。
 */

import { useStore } from "/@/cool/store";
import { config } from "/@/config";
import { experience } from "/@/mock/experience/state";
import {
	checkPrivacyAuthorization,
	classifyRecordError,
	ensureRecordPermission,
	getRecordScopeState,
	hasRecordPermissionApi,
	shouldCheckRecordPermission,
	type RecordPermissionResult,
} from "./record-permission";

export interface VoiceInputOptions {
	/** 按下并真正开始录音（recorder.onStart 回调后触发） */
	onStart?: () => void;
	/** 松手后、转写返回前(页面展示「转写中」) */
	onTranscribing?: () => void;
	/** 转写完成;一个字都没听清时是空串 */
	onFinal?: (text: string) => void;
	/** 权限被拒 / 网络 / 识别失败;message 已是给人看的中文 */
	onError?: (message: string) => void;
}

export interface VoiceInput {
	/** 当前平台是否支持语音输入 */
	supported: boolean;
	/** 按下时调用 */
	start(): void;
	/** 松手时调用;最终文本经 onFinal 回来 */
	stop(): void;
}

/** 最短有效录音(ms):过短丢弃避免空识别 */
const MIN_HOLD_MS = 800;
/** 单次录音上限(ms):RecorderManager duration 参数,到点自动 onStop */
const MAX_HOLD_MS = 60000;

/** 当前平台是否具备原生录音能力（仅微信小程序且存在 RecorderManager） */
function detectVoiceSupported(): boolean {
	let mp = false;
	// #ifdef MP-WEIXIN
	mp = typeof uni !== "undefined" && typeof uni.getRecorderManager === "function";
	// #endif
	return mp;
}

export function createVoiceInput(options: VoiceInputOptions): VoiceInput {
	const supported = detectVoiceSupported();

	/** 按压是否仍在生效（权限预检 / 等待 onStart / 录音中） */
	let pressActive = false;
	/** 已发起起录但尚未收到 recorder.onStart（含权限预检与等待起录窗口） */
	let starting = false;
	/** recorder.start 已调用，等待 onStart 回调 */
	let awaitingOnStart = false;
	/** 已收到 onStart，正在录音 */
	let recording = false;
	/** 松手/取消发生在 onStart 之前：onStart 到达时静默停掉 */
	let stopRequested = false;
	/** 静默丢弃下一次 onStop（onStart 前已松手） */
	let ignoreStopOnce = false;
	let transcribing = false;
	let holdStartAt = 0;
	let recorder: UniApp.RecorderManager | null = null;
	/** 已确认 scope.record 已授权（预加载/预检成功后缓存） */
	let scopeGranted = false;
	/** 按压序号：松手/取消后递增，使过期的权限预检回调失效 */
	let pressToken = 0;
	/** 进行中的权限预检（含说明/引导弹窗），避免重复弹窗 */
	let permissionFlowPromise: Promise<RecordPermissionResult> | null = null;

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
				content: "语音输入需要使用麦克风，请先同意《用户隐私保护指引》后再试",
				confirmText: "去同意",
				cancelText: "取消",
				success: (r) => {
					if (!r.confirm) return;
					void checkPrivacyAuthorization().then((privacy) => {
						if (privacy.ok) {
							uni.showToast({
								title: "已同意隐私保护指引，请再次按住说话",
								icon: "none",
							});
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
						uni.showToast({
							title: "已开启麦克风权限，请再次按住说话",
							icon: "none",
						});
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

	/** 复位所有按压/起录状态（不触发业务回调） */
	function resetPressState() {
		pressActive = false;
		starting = false;
		awaitingOnStart = false;
		recording = false;
		stopRequested = false;
	}

	function ensureRecorder(): UniApp.RecorderManager {
		if (recorder) return recorder;
		recorder = uni.getRecorderManager();
		recorder.onStart(() => {
			const released = !pressActive || stopRequested;
			awaitingOnStart = false;
			starting = false;
			if (released) {
				// onStart 前已松手/取消：静默停掉录音器，忽略随后的 onStop，不误报失败、不卡 holding
				ignoreStopOnce = true;
				resetPressState();
				try {
					recorder?.stop();
				} catch {
					ignoreStopOnce = false;
				}
				return;
			}
			recording = true;
			holdStartAt = Date.now();
			options.onStart?.();
		});
		// 松手/到点 → 上传转写;取消与过短丢弃
		recorder.onStop((res) => {
			if (ignoreStopOnce) {
				ignoreStopOnce = false;
				return;
			}
			const wasRecording = recording;
			resetPressState();
			if (!wasRecording) return;
			const heldMs = Date.now() - holdStartAt;
			if (!res.tempFilePath || heldMs < MIN_HOLD_MS) {
				options.onError?.("说话时间太短，请按住再说");
				return;
			}
			options.onTranscribing?.();
			transcribe(res.tempFilePath);
		});
		recorder.onError((res) => {
			const errMsg = res?.errMsg ?? "";
			const errno = (res as { errno?: number })?.errno;
			resetPressState();
			// 先判隐私类再判权限类，避免宽泛匹配 permission 误判
			const kind = classifyRecordError(errMsg, errno);
			if (kind === "privacy-not-declared") {
				console.error("录音错误（隐私协议未声明录音接口）:", { errno, errMsg });
				options.onError?.("语音服务暂不可用，请稍后再试");
				return;
			}
			if (kind === "privacy-not-authorized") {
				guidePrivacyAgreement();
				options.onError?.("请先同意《用户隐私保护指引》后再试");
				return;
			}
			if (kind === "scope-denied") {
				// 授权拒绝(start 时自动弹授权窗,用户拒绝后走这里):引导去设置页开权限
				guideOpenSetting();
				options.onError?.("无法录音：请在设置里允许使用麦克风");
				return;
			}
			console.error("录音错误:", errMsg);
			options.onError?.("录音失败，请重试或手动填写");
		});
		return recorder;
	}

	/** 真正调用 RecorderManager 起录 */
	function startNative() {
		starting = true;
		awaitingOnStart = true;
		try {
			ensureRecorder().start({ format: "mp3", duration: MAX_HOLD_MS });
		} catch {
			resetPressState();
			options.onError?.("录音失败，请重试或手动填写");
		}
	}

	/** 上传录音 → mono 转写端点(不走 EPS service 封装:uni.request 不支持文件) */
	function transcribe(filePath: string) {
		transcribing = true;
		const { user } = useStore();
		uni.uploadFile({
			url: `${config.baseUrl}/app/staff/bx/voice/transcribe`,
			filePath,
			name: "file",
			header: {
				AuthorizationStaff: user.token || "",
			},
			success(res) {
				try {
					const { code, data, message } = JSON.parse(res.data) as {
						code: number;
						data?: { text?: string };
						message?: string;
					};
					if (code == 1000) {
						options.onFinal?.((data?.text ?? "").trim());
					} else {
						// mono/上游的中文文案原样透出(登录失效/未开放/识别失败等)
						options.onError?.(message || "语音识别失败，请重试或改用文字输入");
					}
				} catch {
					options.onError?.("语音识别失败，请重试或改用文字输入");
				}
			},
			fail() {
				options.onError?.("语音识别失败，请重试或改用文字输入");
			},
			complete() {
				transcribing = false;
			},
		});
	}

	// 预加载 scope.record 状态：已授权时首次按住即可同步起录
	if (shouldCheckRecordPermission({ experienceActive: experience.active })) {
		void getRecordScopeState().then((state) => {
			if (state === "granted") scopeGranted = true;
		});
	}

	return {
		supported,
		start() {
			if (!supported || pressActive || starting || transcribing) return;
			pressActive = true;
			stopRequested = false;
			holdStartAt = Date.now();

			// 体验模式 / 无显式权限 API：不做预检，直接起录（保留原有行为与 onError 引导）
			const needCheck = shouldCheckRecordPermission({ experienceActive: experience.active });
			if (!needCheck || scopeGranted) {
				startNative();
				return;
			}

			// 未确认授权：不起录、不触发 onStart，先走统一权限预检
			starting = true;
			const token = ++pressToken;
			void runPermissionFlow().then((result) => {
				if (token !== pressToken) return;
				if (!result.ok) {
					resetPressState();
					return;
				}
				if (result.reason === "authorized") {
					// 刚授权成功：已提示用户再次按住说话，不自动起录
					resetPressState();
					return;
				}
				if (!pressActive || !starting || stopRequested) {
					resetPressState();
					return;
				}
				startNative();
			});
		},
		stop() {
			if (!pressActive && !starting && !recording) return;
			if (starting && !awaitingOnStart) {
				// 权限预检窗口松手：静默复位，不误报、不卡 holding
				pressToken++;
				resetPressState();
				return;
			}
			if (stopRequested) return;
			stopRequested = true;
			pressActive = false;
			if (!recording) {
				// 已调用 recorder.start 但 onStart 未回调：等 onStart 到达后静默停掉
				return;
			}
			// 松手 → recorder.onStop → transcribe
			try {
				recorder?.stop();
			} catch {
				// 已停止/未起录时 stop 抛错:忽略
				resetPressState();
			}
		},
	};
}

/**
 * 按住说话(语音→文字):录音上传 → mono /app/staff/bx/voice/transcribe → 美丽俱乐部 ASR(add-staff-voice-asr)。
 * 契约对齐美丽俱乐部 apps/miniapp useAssistantVoice:mp3 ≤60s、松手上传、<800ms 太短丢弃、
 * 授权拒绝引导 openSetting。仅微信小程序端启用(H5 录音兼容性参差且生产仅小程序,supported=false 隐藏入口)。
 * 与旧 WechatSI 插件版的差异:录音过程无实时逐字文本(服务端整段转写),
 * 松手后先回调 onTranscribing(页面展示「转写中」),全文经 onFinal 回来。
 * 手动填写是兜底,页面不依赖语音。
 */

import { useStore } from "/@/cool/store";
import { config } from "/@/config";

export interface VoiceInputOptions {
	/** 按下并真正开始录音 */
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

export function createVoiceInput(options: VoiceInputOptions): VoiceInput {
	// #ifdef MP-WEIXIN
	const supported = typeof uni.getRecorderManager === "function";
	// #endif
	// #ifndef MP-WEIXIN
	const supported = false;
	// #endif

	let holding = false;
	let transcribing = false;
	let holdStartAt = 0;
	let recorder: UniApp.RecorderManager | null = null;

	function ensureRecorder(): UniApp.RecorderManager {
		if (recorder) return recorder;
		recorder = uni.getRecorderManager();
		// 松手/到点 → 上传转写;取消与过短丢弃
		recorder.onStop((res) => {
			holding = false;
			const heldMs = Date.now() - holdStartAt;
			if (!res.tempFilePath || heldMs < MIN_HOLD_MS) {
				options.onError?.("说话时间太短，请按住再说");
				return;
			}
			options.onTranscribing?.();
			transcribe(res.tempFilePath);
		});
		recorder.onError((res) => {
			holding = false;
			// 授权拒绝(start 时自动弹授权窗,用户拒绝后走这里):引导去设置页开权限
			if (/auth|deny|permission/i.test(res.errMsg ?? "")) {
				uni.showModal({
					title: "需要录音权限",
					content: "语音输入需要使用麦克风，请在设置中允许",
					confirmText: "去设置",
					success: (r) => {
						if (r.confirm) uni.openSetting();
					},
				});
				options.onError?.("无法录音：请在设置里允许使用麦克风");
				return;
			}
			options.onError?.("录音失败，请重试或手动填写");
		});
		return recorder;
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

	return {
		supported,
		start() {
			if (!supported || holding || transcribing) return;
			// 未授权时 start() 自动弹授权窗;拒绝走 onError → 引导 openSetting
			holdStartAt = Date.now();
			holding = true;
			ensureRecorder().start({ format: "mp3", duration: MAX_HOLD_MS });
		},
		stop() {
			if (!holding) return;
			// 松手 → recorder.onStop → transcribe
			try {
				recorder?.stop();
			} catch {
				// 已停止/未起录时 stop 抛错:忽略
			}
		},
	};
}

/**
 * 按住说话（语音→文字）：微信「同声传译」插件，只有微信小程序端可用（M4-C）。
 * 契约搬开颜 apps/kaiyan/src/utils/voice.ts（搬契约不搬码）：插件 provider/appId、
 * 按住说话→文本、manager 疑似跨页面单例的回调路由、错误转人话。
 * H5 / 插件不可用时 supported=false，页面隐藏麦克风入口（手动填写是兜底，页面不依赖语音）。
 */

export interface VoiceInputOptions {
	/** 按下并真正开始录音 */
	onStart?: () => void;
	/** 识别中的当前整句临时文本（不是增量片段） */
	onPartial?: (text: string) => void;
	/** 松手后的最终文本；一个字都没听清时是空串 */
	onFinal?: (text: string) => void;
	/** 权限被拒 / 网络 / 识别失败；message 已是给人看的中文 */
	onError?: (message: string) => void;
}

export interface VoiceInput {
	/** 当前平台是否支持语音输入 */
	supported: boolean;
	/** 按下时调用 */
	start(): void;
	/** 松手时调用；最终文本经 onFinal 回来 */
	stop(): void;
}

interface WechatSIRecordRecognitionManager {
	start(options: { lang?: string; duration?: number }): void;
	stop(): void;
	onStart: (callback: () => void) => void;
	onRecognize: (callback: (res: { result?: string }) => void) => void;
	onStop: (callback: (res: { result?: string }) => void) => void;
	onError: (callback: (res: { retcode?: number; msg?: string }) => void) => void;
}

// manager 疑似跨页面单例：回调统一路由给「最近一次 start 的那一页」，
// 避免栈里还活着的旧页面把回调覆盖掉
let active: VoiceInputOptions | null = null;
let manager: WechatSIRecordRecognitionManager | null | undefined;

function readableError(retcode?: number): string {
	if (retcode === 10005) return "无法录音：请在小程序设置里允许使用麦克风";
	if (retcode === -1) return "没听清，松开重说一次试试";
	return `语音识别失败（${retcode ?? "?"}），请重试或手动填写`;
}

function ensureManager(): WechatSIRecordRecognitionManager | null {
	if (manager !== undefined) return manager;
	// requirePlugin 是微信小程序运行时的全局；H5 上没有，靠 typeof 守卫短路
	if (typeof requirePlugin === "undefined") {
		manager = null;
		return manager;
	}
	try {
		const plugin = requirePlugin("WechatSI") as {
			getRecordRecognitionManager(): WechatSIRecordRecognitionManager;
		};
		manager = plugin.getRecordRecognitionManager();
		manager.onStart = () => active?.onStart?.();
		manager.onRecognize = (res) => active?.onPartial?.(res.result ?? "");
		manager.onStop = (res) => active?.onFinal?.(res.result ?? "");
		manager.onError = (res) => active?.onError?.(readableError(res.retcode));
	} catch {
		manager = null;
	}
	return manager;
}

export function createVoiceInput(options: VoiceInputOptions): VoiceInput {
	const supported = ensureManager() !== null;
	let holding = false;
	return {
		supported,
		start() {
			const m = ensureManager();
			if (!m || holding) return;
			holding = true;
			active = options;
			m.start({ lang: "zh_CN", duration: 60000 });
		},
		stop() {
			holding = false;
			const m = ensureManager();
			// 只停自己发起的录音：别的页面正在录时不跟着摁停
			if (m && active === options) m.stop();
		},
	};
}

/**
 * 扫码反馈统一封装：提示音 + 振动
 *
 * 背景（H5 编译后提示音/振动失效的原因）：
 *   - 提示音：音频播放代码在 scan.vue 里被注释且无音频资源；而 uni.createInnerAudioContext
 *     在该 H5 运行时（本工程的 uni-app 版本）未实现 → H5 改用 Web Audio API（OscillatorNode）
 *     直接合成提示音，无需任何音频资源文件，各浏览器通用。
 *   - 振动：uni.vibrateShort 在 H5 端映射到 navigator.vibrate —— 仅 Android 浏览器有效；
 *     iOS Safari/WebKit 没有网页振动 API，无法驱动 iPhone 物理振动，只能静默降级为音效/视觉反馈。
 *
 * 使用：
 *   import { unlockScanAudio, playSuccessFeedback, playErrorFeedback, vibrate, isScanSoundEnabled, toggleScanSound } from "/@/hooks/useScanFeedback";
 *   unlockScanAudio();        // 在各扫码页"点击开启摄像头"的点击回调里最先调用（浏览器要求用户手势解锁 AudioContext）
 *   playSuccessFeedback();    // 正确提示音 + 轻震动
 *   playErrorFeedback();      // 错误提示音 + 中震动
 *   vibrate("heavy");         // 仅振动
 *   isScanSoundEnabled();     // 提示音开关状态（storage 持久化，全局生效）
 *   toggleScanSound();        // 切换提示音开关（关闭时仍保留振动），返回切换后的状态
 *
 * 非 H5 端（小程序/App）提示音依赖 static/sounds/success.mp3、error.mp3 资源文件，
 * 波形参数与 admin 端 audioEffects.ts 保持一致（成功:800Hz 衰减正弦 / 错误:三连下降蜂鸣）。
 */

export type FeedbackTone = "success" | "error";
export type VibrateLevel = "light" | "medium" | "heavy";

// ================= 提示音开关（storage 持久化，所有扫码页全局生效） =================
const SOUND_ENABLED_KEY = "scan_sound_enabled";

function loadSoundEnabled(): boolean {
	try {
		// 从未设置过（返回空串）时默认开启
		const saved = uni.getStorageSync(SOUND_ENABLED_KEY);
		return saved === "" || saved === undefined || saved === null ? true : !!saved;
	} catch (e) {
		return true;
	}
}

let soundEnabled: boolean = loadSoundEnabled();

/** 提示音当前是否开启 */
export function isScanSoundEnabled(): boolean {
	return soundEnabled;
}

/** 切换提示音开关并持久化，返回切换后的状态 */
export function toggleScanSound(): boolean {
	soundEnabled = !soundEnabled;
	try {
		uni.setStorageSync(SOUND_ENABLED_KEY, soundEnabled);
	} catch (e) {
		// 存储失败仅影响下次启动的记忆，本次会话开关照常生效
		console.log("useScanFeedback: 提示音开关持久化失败", e);
	}
	return soundEnabled;
}

// ================= H5：Web Audio 合成提示音（单例 AudioContext） =================
let h5AudioCtx: AudioContext | null = null;

function getH5AudioCtx(): AudioContext | null {
	// #ifdef H5
	try {
		// 模块级 let 在函数内被赋值后，TS 不会把"非空"窄化传导到后续读取；
		// 这里用上方兜底保证后显式收窄为非空常量，避免 TS18047 误报
		if (!h5AudioCtx) {
			const AC: any = window.AudioContext || (window as any).webkitAudioContext;
			if (!AC) return null;
			h5AudioCtx = new AC();
		}
		const ctx = h5AudioCtx as AudioContext;
		// 每次取用时尝试恢复（Safari 可能因自动播放策略被挂起，需手势后 resume）
		if (ctx.state === "suspended") {
			ctx.resume().catch(() => {});
		}
		return ctx;
	} catch (e) {
		console.error("useScanFeedback: 初始化 AudioContext 失败", e);
		return null;
	}
	// #endif
	// #ifndef H5
	return null;
	// #endif
}

/**
 * 播放单个音调（带音量包络，避免爆音/咔哒声）
 */
function playH5Tone(
	freq: number,
	startDelay: number,
	duration: number,
	type: OscillatorType,
	vol: number
): void {
	const ctx = getH5AudioCtx();
	if (!ctx || ctx.state !== "running") return;
	try {
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = type;
		osc.frequency.value = freq;

		const t0 = ctx.currentTime + startDelay;
		gain.gain.setValueAtTime(0.0001, t0);
		gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
		gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
		gain.gain.setValueAtTime(0.0001, t0 + duration + 0.05);

		osc.connect(gain);
		gain.connect(ctx.destination);
		osc.start(t0);
		osc.stop(t0 + duration + 0.1);
	} catch (e) {
		console.error("useScanFeedback: 合成提示音失败", e);
	}
}

// ================= 非 H5：原生提示音（需 static/sounds/ 下有音频资源） =================
function playNativeTone(kind: FeedbackTone): void {
	// #ifndef H5
	try {
		if (uni.createInnerAudioContext) {
			const audio = uni.createInnerAudioContext();
			audio.src =
				kind === "success"
					? "/static/sounds/success.mp3"
					: "/static/sounds/error.mp3";
			audio.obeyMuteSwitch = false;
			audio.onError((err: any) => {
				// 无音频资源时静默忽略，扫码反馈以振动兜底，避免刷屏
				console.log("useScanFeedback: 无音频资源或播放失败", err);
			});
			audio.play();
			// 播放结束后销毁实例，防止句柄泄漏
			audio.onEnded(() => audio.destroy());
		}
	} catch (e) {
		console.log("useScanFeedback: 原生提示音播放失败", e);
	}
	// #endif
}

// ================= 振动 =================
// H5：navigator.vibrate 仅 Android 有效；iOS 无 Vibration API，静默跳过
// 非 H5：uni.vibrateShort 原平台能力（小程序/App）
const H5_VIBRATE_MS: Record<VibrateLevel, number> = {
	light: 10,
	medium: 20,
	heavy: 35,
};

export function vibrate(level: VibrateLevel = "medium"): void {
	// #ifdef H5
	try {
		if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
			navigator.vibrate(H5_VIBRATE_MS[level] ?? 20);
		}
	} catch (e) {
		/* 浏览器不支持振动时静默降级 */
	}
	// #endif
	// #ifndef H5
	try {
		uni.vibrateShort({ type: level } as any);
	} catch (e) {
		console.log("useScanFeedback: 振动失败", e);
	}
	// #endif
}

/**
 * 解锁音频（浏览器自动播放策略：AudioContext 需在用户手势回调内首次创建/恢复）
 * 请在扫码页"点击开启摄像头"的点击回调里最先调用；非 H5 平台为 no-op。
 */
export function unlockScanAudio(): void {
	getH5AudioCtx();
}

// ================= 对外提示音 =================
// 成功音：明亮"叮-叮"（880Hz → 1320Hz 正弦）
export function playSuccessFeedback(): void {
	// 提示音被关闭时仅保留振动反馈
	if (!soundEnabled) {
		vibrate("light");
		return;
	}
	// 页面不可见时不播放（避免后台空转）
	// #ifdef H5
	if (typeof document !== "undefined" && document.visibilityState === "hidden") {
		return;
	}
	playH5Tone(880, 0, 0.11, "sine", 0.28);
	playH5Tone(1320, 0.13, 0.2, "sine", 0.26);
	// #endif
	// #ifndef H5
	playNativeTone("success");
	// #endif
	vibrate("light");
}

// 错误音：低沉"嘟-嘟"（233Hz → 196Hz 方波）
export function playErrorFeedback(): void {
	// 提示音被关闭时仅保留振动反馈
	if (!soundEnabled) {
		vibrate("medium");
		return;
	}
	// 页面不可见时不播放（避免后台空转）
	// #ifdef H5
	if (typeof document !== "undefined" && document.visibilityState === "hidden") {
		return;
	}
	playH5Tone(233, 0, 0.16, "square", 0.16);
	playH5Tone(196, 0.24, 0.28, "square", 0.15);
	// #endif
	// #ifndef H5
	playNativeTone("error");
	// #endif
	vibrate("medium");
}
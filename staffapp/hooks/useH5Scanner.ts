import { ref, onUnmounted } from "vue";
import type { Ref } from "vue";

// #ifdef H5
import {
	MultiFormatReader,
	BinaryBitmap,
	HybridBinarizer,
	RGBLuminanceSource,
	DecodeHintType,
	BarcodeFormat,
} from "@zxing/library";
// #endif

/**
 * H5 平台连续扫码 Composable
 *
 * 解决痛点：H5 上 <camera> 组件不可用、uni.scanCode 只支持 App 原生扫码（扫一个进一次，无法连续）。
 * 本组件通过 getUserMedia + 动态 <video> 实时预览 + <canvas> 抽帧 + ZXing 解码，
 * 实现"页面内嵌实时预览、对准条码即可连续扫码"，扫码全程不离开页面。
 *
 * 使用方式（页面内）：
 *   <view id="h5-scan-host" class="..."></view>   // hook 会把 <video> 挂载进该容器
 *   const { state, errorCode, start } = useH5Scanner({
 *       containerId: "h5-scan-host",
 *       onDecode: (text) => handleScanResult(text),
 *   });
 *
 * 状态机：
 *   idle（未启动，页面显示"点击开启摄像头"遮罩；点击=用户手势，保证浏览器能弹权限框）
 *     → starting → running（连续解码）
 *     → denied（权限被拒）/ error（无摄像头、摄像头被占用、非 https 安全环境等）
 *   error 时通过 errorCode 细分原因，页面用 cameraErrorText() 渲染精准文案。
 *   非 running 状态下再次点击遮罩可重新 start()
 *
 * 平台隔离：非 H5 平台（App/小程序）本函数返回 no-op 桩，页面又只有 H5 模板区
 * 会渲染摄像头容器，因此桩不会被真正调用，ZXing 也不会进入 App/小程序产物。
 */
export type H5ScanState = "idle" | "starting" | "running" | "denied" | "error";

/** 摄像头启动失败的细分原因（给用户精准文案，不再笼统显示"未检测到可用摄像头"） */
export type H5CameraErrorCode = "no-camera" | "in-use" | "insecure-context" | "unknown";

/** 各失败原因的展示文案 */
export interface H5CameraErrorText {
	title: string;
	desc: string;
}

export const H5_CAMERA_ERROR_TEXT: Record<H5CameraErrorCode, H5CameraErrorText> = {
	"no-camera": {
		title: "未检测到摄像头",
		desc: "当前设备没有可用摄像头，请使用下方手动输入",
	},
	"in-use": {
		title: "摄像头被占用",
		desc: "摄像头正被其他应用或标签页使用，请关闭后点击此处重试",
	},
	"insecure-context": {
		title: "摄像头无法调用",
		desc: "当前页面不是 https 安全环境，浏览器禁止调用摄像头，请使用下方手动输入",
	},
	unknown: {
		title: "摄像头不可用",
		desc: "启动摄像头失败，可点击此处重试，或使用下方手动输入",
	},
};

/** 根据失败原因取文案（未设置原因时回退到通用文案） */
export function cameraErrorText(code: H5CameraErrorCode | ""): H5CameraErrorText {
	return (code && H5_CAMERA_ERROR_TEXT[code]) || H5_CAMERA_ERROR_TEXT.unknown;
}

export interface UseH5ScannerOptions {
	/** 预览容器 id，hook 会向其内部 append <video> */
	containerId: string;
	/** 解码成功回调（原始条码文本） */
	onDecode: (text: string) => void;
	/** 同一码值在此间隔内不重复触发（ms），默认 2000，防条码停留画面反复解码 */
	cooldownMs?: number;
	/** 解码节流间隔（ms），默认 160，控制 CPU 占用 */
	decodeIntervalMs?: number;
	/** 抽帧最大宽度（px），默认 640，控制解码成本 */
	maxFrameWidth?: number;
}

export interface H5ScannerApi {
	state: Ref<H5ScanState>;
	/** 摄像头启动失败原因（denied 走独立 state，其余失败原因写这里；成功/空闲为空串） */
	errorCode: Ref<H5CameraErrorCode | "">;
	start: () => Promise<void>;
	stop: () => void;
}

export function useH5Scanner(options: UseH5ScannerOptions): H5ScannerApi {
	const state = ref<H5ScanState>("idle");
	const errorCode = ref<H5CameraErrorCode | "">("");

	let start: () => Promise<void>;
	let stop: () => void;

	// #ifdef H5
	const {
		containerId,
		onDecode,
		cooldownMs = 2000,
		decodeIntervalMs = 160,
		maxFrameWidth = 640,
	} = options;

	let videoEl: HTMLVideoElement | null = null;
	let stream: MediaStream | null = null;
	let rafId = 0;
	let started = false;
	// 同码冷却表：code -> 最近一次命中时间戳
	const recent = new Map<string, number>();

	// 覆盖产品码/米多码/箱码/核对场景的一维码 + 二维码格式
	const reader = new MultiFormatReader();
	reader.setHints(
		new Map<DecodeHintType, any>([
			[
				DecodeHintType.POSSIBLE_FORMATS,
				[
					BarcodeFormat.CODE_128,
					BarcodeFormat.EAN_8,
					BarcodeFormat.EAN_13,
					BarcodeFormat.UPC_A,
					BarcodeFormat.ITF,
					BarcodeFormat.CODABAR,
					BarcodeFormat.QR_CODE,
				],
			],
		])
	);

	/** 安全上下文 + 浏览器能力预检（返回失败原因，可用则返回 null） */
	function precheckCameraSupport(): H5CameraErrorCode | null {
		try {
			if (typeof navigator === "undefined") return "insecure-context";
			if (
				navigator.mediaDevices === undefined ||
				typeof navigator.mediaDevices.enumerateDevices !== "function"
			) {
				return "insecure-context";
			}
			if (typeof window !== "undefined" && window.isSecureContext === false) {
				return "insecure-context";
			}
			return null;
		} catch (e) {
			return "insecure-context";
		}
	}

	/** 把 getUserMedia 抛出的错误细分成用户可理解的失败原因 */
	function classifyCameraError(err: any): "denied" | H5CameraErrorCode {
		const name = String(err?.name || "");
		const msg = String(err?.message || "");
		const text = `${name} ${msg}`;

		// 权限被拒
		if (name === "NotAllowedError" || /denied|permission|SecurityError/i.test(text)) {
			return "denied";
		}
		// 摄像头被其他程序/标签页占用
		if (
			/NotReadableError|TrackStartError|DeviceInUseError|AbortError|in use|already in use|busy|occupied|being used|another/i.test(
				text
			)
		) {
			return "in-use";
		}
		// 没有可用摄像头 / 约束无法满足
		if (
			/NotFoundError|DevicesNotFoundError|OverconstrainedError|ConstraintNotSatisfied|no camera|camera.*not found|no device|no such device|No cameras/i.test(
				text
			)
		) {
			return "no-camera";
		}
		// 非安全上下文 / 浏览器不支持媒体设备接口
		if (/TypeError|is not a function|mediaDevices|isSecureContext|not a secure context|not supported/i.test(text)) {
			return "insecure-context";
		}
		return "unknown";
	}

	/** 启动失败统一收口：复位状态、释放资源、写入细分原因 */
	function failCamera(code: "denied" | H5CameraErrorCode): void {
		started = false;
		videoEl?.remove();
		videoEl = null;
		stream?.getTracks().forEach((t) => t.stop());
		stream = null;
		if (code === "denied") {
			state.value = "denied";
			errorCode.value = "";
		} else {
			state.value = "error";
			errorCode.value = code;
		}
	}

	/** 启动预览 + 连续解码（幂等） */
	start = async () => {
		if (started || state.value === "starting") return;
		if (typeof document === "undefined") return;

		started = true;
		state.value = "starting";
		errorCode.value = "";

		const host = document.getElementById(containerId);
		if (!host) {
			console.error(`useH5Scanner: 未找到容器 #${containerId}`);
			failCamera("unknown");
			return;
		}

		// 清理上次残留的 <video>
		host.querySelector("video")?.remove();

		try {
			// 1) 能力预检：非 https/localhost、或浏览器无媒体接口 → 无需拉起摄像头，直接判定
			const supportIssue = precheckCameraSupport();
			if (supportIssue) {
				failCamera(supportIssue);
				return;
			}

			// 2) 设备枚举：没有任何摄像头 → 直接判定"无摄像头"
			let hasCam = true;
			try {
				const devices = await navigator.mediaDevices.enumerateDevices();
				hasCam = devices.some((d) => d.kind === "videoinput");
			} catch (e) {
				/* 枚举失败不阻断，继续交由 getUserMedia 兜底判定 */
			}
			if (!hasCam) {
				failCamera("no-camera");
				return;
			}

			videoEl = document.createElement("video");
			videoEl.setAttribute("autoplay", "");
			videoEl.setAttribute("muted", "");
			videoEl.setAttribute("playsinline", "");
			Object.assign(videoEl.style, {
				width: "100%",
				height: "100%",
				objectFit: "cover",
			});
			host.appendChild(videoEl);

			stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: { ideal: "environment" } },
				audio: false,
			});

			videoEl.srcObject = stream;
			await videoEl.play();

			state.value = "running";
			loop();
		} catch (err: any) {
			failCamera(classifyCameraError(err));
			console.error("useH5Scanner: 摄像头启动失败", err);
		}
	};

	/** 抽帧 → 转亮度 → ZXing 解码（节流） */
	function loop(): void {
		const canvas = document.createElement("canvas");
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx) return;

		let last = 0;

		const tick = (ts: number) => {
			rafId = requestAnimationFrame(tick);

			if (state.value !== "running" || !videoEl || !stream) return;
			if (ts - last < decodeIntervalMs) return;
			last = ts;

			// 等视频真实出帧再抽
			if (videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) return;

			// 压到 <=640 宽，控制解码成本
			const sw = Math.min(videoEl.videoWidth, maxFrameWidth);
			const scale = sw / videoEl.videoWidth;
			const sh = Math.round(videoEl.videoHeight * scale);

			canvas.width = sw;
			canvas.height = sh;
			ctx.drawImage(videoEl, 0, 0, sw, sh);

			const img = ctx.getImageData(0, 0, sw, sh);
			const data = img.data;
			// RGBA -> 8bit 亮度（ZXing 需要 width*height 的单通道数组）
			const lum = new Uint8ClampedArray(sw * sh);
			for (let i = 0, j = 0; i < data.length; i += 4, j++) {
				lum[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
			}

			const source = new RGBLuminanceSource(lum, sw, sh);
			const bitmap = new BinaryBitmap(new HybridBinarizer(source));

			try {
				// 用 decodeWithState 以复用 setHints 设置的格式与 readers（连续扫码专用，避免每次 decode 重建）
				const result = reader.decodeWithState(bitmap);
				const text = result?.getText?.();
				if (text) {
					const now = Date.now();
					const prev = recent.get(text) || 0;
					if (now - prev >= cooldownMs) {
						recent.set(text, now);
						prune(now);
						onDecode(text);
					}
				}
			} catch (e) {
				// 当前帧未识别到条码（NotFoundException），忽略并继续下一帧
			}
		};

		rafId = requestAnimationFrame(tick);
	}

	/** 定期清理冷却表，防止无限增长 */
	function prune(now: number): void {
		if (recent.size <= 300) return;
		for (const [k, t] of recent) {
			if (now - t > 30000) recent.delete(k);
		}
	}

	/** 释放摄像头 + 停止解码循环（onUnmounted 自动调用） */
	stop = () => {
		started = false;
		cancelAnimationFrame(rafId);
		rafId = 0;
		if (stream) {
			stream.getTracks().forEach((t) => t.stop());
			stream = null;
		}
		if (videoEl) {
			videoEl.srcObject = null;
			try {
				videoEl.remove();
			} catch (e) {
				/* noop */
			}
			videoEl = null;
		}
		recent.clear();
		errorCode.value = "";
		state.value = "idle";
	};

	onUnmounted(stop);
	// #endif

	// #ifndef H5
	// 非 H5 平台：no-op 桩（避免 ZXing 进入 App/小程序产物，也不会被真正调用）
	start = async () => {};
	stop = () => {};
	// #endif

	return { state, errorCode, start, stop };
}
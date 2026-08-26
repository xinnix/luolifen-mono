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
 *   const { state, start, stop } = useH5Scanner({
 *       containerId: "h5-scan-host",
 *       onDecode: (text) => handleScanResult(text),
 *   });
 *
 * 状态机：
 *   idle（未启动，页面显示"点击开启摄像头"遮罩；点击=用户手势，保证浏览器能弹权限框）
 *     → starting → running（连续解码）
 *     → denied（权限被拒）/ error（无摄像头、摄像头被占用等）
 *   非 running 状态下再次点击遮罩可重新 start()
 *
 * 平台隔离：非 H5 平台（App/小程序）本函数返回 no-op 桩，页面又只有 H5 模板区
 * 会渲染摄像头容器，因此桩不会被真正调用，ZXing 也不会进入 App/小程序产物。
 */
export type H5ScanState = "idle" | "starting" | "running" | "denied" | "error";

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
	start: () => Promise<void>;
	stop: () => void;
}

export function useH5Scanner(options: UseH5ScannerOptions): H5ScannerApi {
	const state = ref<H5ScanState>("idle");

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

	/** 启动预览 + 连续解码（幂等） */
	start = async () => {
		if (started || state.value === "starting") return;
		if (typeof document === "undefined") return;

		started = true;
		state.value = "starting";

		const host = document.getElementById(containerId);
		if (!host) {
			console.error(`useH5Scanner: 未找到容器 #${containerId}`);
			started = false;
			state.value = "error";
			return;
		}

		// 清理上次残留的 <video>
		host.querySelector("video")?.remove();

		try {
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
			started = false;
			videoEl?.remove();
			videoEl = null;
			stream?.getTracks().forEach((t) => t.stop());
			stream = null;

			const name = String(err?.name || "");
			const msg = String(err?.message || "");
			if (name === "NotAllowedError" || /denied|permission|SecurityError/i.test(name + msg)) {
				state.value = "denied";
			} else {
				state.value = "error";
			}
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
		state.value = "idle";
	};

	onUnmounted(stop);
	// #endif

	// #ifndef H5
	// 非 H5 平台：no-op 桩（避免 ZXing 进入 App/小程序产物，也不会被真正调用）
	start = async () => {};
	stop = () => {};
	// #endif

	return { state, start, stop };
}
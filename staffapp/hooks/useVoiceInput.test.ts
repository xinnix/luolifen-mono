import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mallUploadMock, toastMock } = vi.hoisted(() => ({
	mallUploadMock: vi.fn(),
	toastMock: vi.fn(),
}));

vi.mock("/@/cool/service/mall", () => ({
	mallUpload: (...args: any[]) => mallUploadMock(...args),
}));

vi.mock("/@/utils/feedback", () => ({
	toast: (...args: any[]) => toastMock(...args),
}));

import { MAX_VOICE_MS, useVoiceInput } from "./useVoiceInput";

async function flushPromises() {
	// fake timers 模式下不能用 setTimeout(0)，直接让出微任务队列
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
}

/** 可手动触发回调的 RecorderManager 桩 */
function createRecorderStub(autoStart = true) {
	let startCb: (() => void) | null = null;
	let stopCb: ((res: { tempFilePath?: string }) => void) | null = null;
	let errorCb: ((res: { errMsg?: string }) => void) | null = null;
	let auto = autoStart;
	const start = vi.fn(() => {
		if (auto) startCb?.();
	});
	const stop = vi.fn();
	return {
		start,
		stop,
		setAutoStart(v: boolean) {
			auto = v;
		},
		onStart(cb: () => void) {
			startCb = cb;
		},
		onStop(cb: (res: { tempFilePath?: string }) => void) {
			stopCb = cb;
		},
		onError(cb: (res: { errMsg?: string }) => void) {
			errorCb = cb;
		},
		emitStart() {
			startCb?.();
		},
		emitStop(tempFilePath?: string) {
			stopCb?.({ tempFilePath });
		},
		emitError(errMsg: string) {
			errorCb?.({ errMsg });
		},
	};
}

let recorder: ReturnType<typeof createRecorderStub>;
let uniMock: any;

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date("2026-12-24T10:00:00+08:00"));
	mallUploadMock.mockReset();
	toastMock.mockReset();
	recorder = createRecorderStub();
	uniMock = {
		getRecorderManager: vi.fn(() => recorder),
		showModal: vi.fn(),
		openSetting: vi.fn(),
	};
	(globalThis as any).uni = uniMock;
});

afterEach(() => {
	vi.useRealTimers();
});

describe("useVoiceInput 按住说话", () => {
	it("录音能力不可用时 supported=false 且不起录", () => {
		delete uniMock.getRecorderManager;
		const voice = useVoiceInput(vi.fn());
		expect(voice.supported.value).toBe(false);
		expect(voice.start()).toBe(false);
		expect(voice.recording.value).toBe(false);
	});

	it("start 起录 mp3/60s，elapsed 计时随录音递增（封顶 60s）", () => {
		const voice = useVoiceInput(vi.fn());
		expect(voice.supported.value).toBe(true);
		expect(voice.start()).toBe(true);
		expect(voice.recording.value).toBe(true);
		expect(recorder.start).toHaveBeenCalledWith({ format: "mp3", duration: MAX_VOICE_MS });
		expect(voice.elapsed.value).toBe(0);

		vi.advanceTimersByTime(2250);
		expect(voice.elapsed.value).toBe(2);
	});

	it("松手 stop 调 recorder.stop，等 onStop 回调后收尾", () => {
		const voice = useVoiceInput(vi.fn());
		voice.start();
		expect(voice.recording.value).toBe(true);
		voice.stop();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		expect(voice.recording.value).toBe(true); // 等 onStop 回调收尾
	});

	it("起录窗口内松手（onStart 尚未回调）先记停止，onStart 后补 stop 一次", () => {
		recorder.setAutoStart(false);
		const voice = useVoiceInput(vi.fn());
		voice.start();
		voice.stop();
		// 底层尚未 onStart，这次 stop 延后到 onStart 后执行，避免被吞
		expect(recorder.stop).not.toHaveBeenCalled();

		// 窗口内重复松手/touchcancel 不重复计 stop
		voice.stop();
		recorder.emitStart();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		expect(voice.recording.value).toBe(true);

		recorder.emitStop("/tmp/window.mp3");
		expect(voice.recording.value).toBe(false);
	});

	it("起录窗口内取消：onStart 后补 stop，onStop 按取消丢弃不上传", () => {
		recorder.setAutoStart(false);
		const voice = useVoiceInput(vi.fn());
		voice.start();
		voice.cancel();
		expect(recorder.stop).not.toHaveBeenCalled();
		recorder.emitStart();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		recorder.emitStop("/tmp/cancel-window.mp3");
		expect(toastMock).toHaveBeenCalledWith("已取消");
		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(voice.recording.value).toBe(false);
	});

	it("未起录时 stop 幂等无操作", () => {
		const voice = useVoiceInput(vi.fn());
		voice.stop();
		expect(recorder.stop).not.toHaveBeenCalled();
		expect(voice.recording.value).toBe(false);
	});

	it("停止后上传转写，结果 trim 后回调 onTranscribed", async () => {
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.stop();
		mallUploadMock.mockResolvedValue({ data: { text: "  帮我查一下库存  " } });

		recorder.emitStop("/tmp/voice.mp3");
		expect(voice.recording.value).toBe(false);
		expect(voice.transcribing.value).toBe(true);
		expect(mallUploadMock).toHaveBeenCalledWith("/api/assistant/asr", "/tmp/voice.mp3");

		await flushPromises();
		expect(onTranscribed).toHaveBeenCalledWith("帮我查一下库存");
		expect(voice.transcribing.value).toBe(false);
	});

	it("录音过短（<800ms）丢弃，不上传", () => {
		const voice = useVoiceInput(vi.fn());
		voice.start();
		vi.advanceTimersByTime(300);
		voice.stop();
		recorder.emitStop("/tmp/short.mp3");

		expect(toastMock).toHaveBeenCalledWith("说话时间太短，请再说一次");
		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(voice.recording.value).toBe(false);
	});

	it("取消录音：停止且不上传，提示已取消", () => {
		const voice = useVoiceInput(vi.fn());
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.cancel();
		expect(recorder.stop).toHaveBeenCalledTimes(1);

		recorder.emitStop("/tmp/cancelled.mp3");
		expect(toastMock).toHaveBeenCalledWith("已取消");
		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(voice.recording.value).toBe(false);
	});

	it("转写结果为空时提示没听清，不回调", async () => {
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.stop();
		mallUploadMock.mockResolvedValue({ data: { text: "   " } });

		recorder.emitStop("/tmp/empty.mp3");
		await flushPromises();
		expect(onTranscribed).not.toHaveBeenCalled();
		expect(toastMock).toHaveBeenCalledWith("没听清，请再说一次");
	});

	it("canStart=false（sending 互斥）时不起录；转写中不可重复起录", async () => {
		let canStart = false;
		const voice = useVoiceInput(vi.fn(), { canStart: () => canStart });
		expect(voice.start()).toBe(false);
		expect(recorder.start).not.toHaveBeenCalled();

		canStart = true;
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.stop();
		mallUploadMock.mockReturnValue(new Promise(() => undefined));
		recorder.emitStop("/tmp/pending.mp3");
		expect(voice.transcribing.value).toBe(true);

		voice.stop(); // 转写中再 stop 无效
		expect(voice.start()).toBe(false);
		expect(recorder.start).toHaveBeenCalledTimes(1);
	});

	it("授权拒绝时弹设置引导，并复位录音态", () => {
		const voice = useVoiceInput(vi.fn());
		voice.start();
		recorder.emitError("operateRecorder:fail auth deny");

		expect(voice.recording.value).toBe(false);
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);
		const modal = uniMock.showModal.mock.calls[0][0];
		modal.success({ confirm: true });
		expect(uniMock.openSetting).toHaveBeenCalled();
	});

	it("dispose 时停止录音并忽略迟到回调", async () => {
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.dispose();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		expect(voice.recording.value).toBe(false);

		recorder.emitStop("/tmp/late.mp3");
		await flushPromises();
		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(toastMock).not.toHaveBeenCalled();
		expect(onTranscribed).not.toHaveBeenCalled();
	});
});

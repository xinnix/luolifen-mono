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
import { __resetExperienceStateForTest, startExperience } from "/@/mock/experience/state";

async function flushPromises() {
	for (let i = 0; i < 6; i++) await Promise.resolve();
}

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
		getStorageSync: () => "",
		setStorageSync: () => undefined,
		removeStorageSync: () => undefined,
	};
	(globalThis as any).uni = uniMock;
	__resetExperienceStateForTest();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("useVoiceInput 按住说话与 ASR 回落", () => {
	it("录音能力不可用时 supported=false 且不起录", () => {
		delete uniMock.getRecorderManager;
		const voice = useVoiceInput(vi.fn());
		expect(voice.supported.value).toBe(false);
		expect(voice.start()).toBe(false);
		expect(voice.recording.value).toBe(false);
	});

	it("start 起录 mp3/60s，elapsed 计时随录音递增", () => {
		const voice = useVoiceInput(vi.fn());
		expect(voice.supported.value).toBe(true);
		expect(voice.start()).toBe(true);
		expect(voice.recording.value).toBe(true);
		expect(recorder.start).toHaveBeenCalledWith({ format: "mp3", duration: MAX_VOICE_MS });
		expect(voice.elapsed.value).toBe(0);

		vi.advanceTimersByTime(2250);
		expect(voice.elapsed.value).toBe(2);
	});

	it("起录窗口内松手（onStart 未回调）延后到 onStart 后补 stop 一次", () => {
		recorder.setAutoStart(false);
		const voice = useVoiceInput(vi.fn());
		voice.start();
		voice.stop();
		expect(recorder.stop).not.toHaveBeenCalled();

		voice.stop();
		recorder.emitStart();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		recorder.emitStop("/tmp/window.mp3");
		expect(voice.recording.value).toBe(false);
	});

	it("停止后优先上传 /api/staff/asr，结果 trim 后回调 onTranscribed", async () => {
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.stop();
		mallUploadMock.mockResolvedValue({ data: { text: "  帮我查一下库存  " } });

		recorder.emitStop("/tmp/voice.mp3");
		expect(voice.recording.value).toBe(false);
		expect(voice.transcribing.value).toBe(true);
		expect(mallUploadMock).toHaveBeenCalledWith("/api/staff/asr", "/tmp/voice.mp3");

		await flushPromises();
		expect(onTranscribed).toHaveBeenCalledWith("帮我查一下库存");
		expect(voice.transcribing.value).toBe(false);
	});

	it("/api/staff/asr 返回 404 时自动兼容回落一次 /api/assistant/asr", async () => {
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.stop();

		const notFound = Object.assign(new Error("Not Found"), { statusCode: 404 });
		mallUploadMock
			.mockRejectedValueOnce(notFound)
			.mockResolvedValueOnce({ data: { text: "回落识别成功" } });

		recorder.emitStop("/tmp/fallback.mp3");
		await flushPromises();

		expect(mallUploadMock).toHaveBeenNthCalledWith(1, "/api/staff/asr", "/tmp/fallback.mp3");
		expect(mallUploadMock).toHaveBeenNthCalledWith(2, "/api/assistant/asr", "/tmp/fallback.mp3");
		expect(onTranscribed).toHaveBeenCalledWith("回落识别成功");
	});

	it("非 404 错误不触发回落并提示失败", async () => {
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.stop();

		const serverErr = Object.assign(new Error("服务异常"), { statusCode: 500 });
		mallUploadMock.mockRejectedValueOnce(serverErr);

		recorder.emitStop("/tmp/err.mp3");
		await flushPromises();

		expect(mallUploadMock).toHaveBeenCalledTimes(1);
		expect(onTranscribed).not.toHaveBeenCalled();
		expect(toastMock).toHaveBeenCalledWith("服务异常");
	});

	it("录音过短（<800ms）丢弃，不上传", () => {
		const voice = useVoiceInput(vi.fn());
		voice.start();
		vi.advanceTimersByTime(300);
		voice.stop();
		recorder.emitStop("/tmp/short.mp3");

		expect(toastMock).toHaveBeenCalledWith("说话时间太短，请再说一次");
		expect(mallUploadMock).not.toHaveBeenCalled();
	});

	it("取消录音不上传并提示已取消", () => {
		const voice = useVoiceInput(vi.fn());
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.cancel();
		recorder.emitStop("/tmp/cancelled.mp3");

		expect(toastMock).toHaveBeenCalledWith("已取消");
		expect(mallUploadMock).not.toHaveBeenCalled();
	});

	it("canStart=false（sending 互斥）时不起录", () => {
		const voice = useVoiceInput(vi.fn(), { canStart: () => false });
		expect(voice.start()).toBe(false);
		expect(recorder.start).not.toHaveBeenCalled();
	});

	it("授权拒绝时弹设置引导", () => {
		const voice = useVoiceInput(vi.fn());
		voice.start();
		recorder.emitError("operateRecorder:fail auth deny");

		expect(voice.recording.value).toBe(false);
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);
		const modal = uniMock.showModal.mock.calls[0][0];
		modal.success({ confirm: true });
		expect(uniMock.openSetting).toHaveBeenCalled();
	});

	it("dispose 停止录音并忽略迟到回调", async () => {
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();
		vi.advanceTimersByTime(1200);
		voice.dispose();
		recorder.emitStop("/tmp/late.mp3");
		await flushPromises();

		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(onTranscribed).not.toHaveBeenCalled();
	});

	it("体验模式 H5 无原生 RecorderManager 时放开语音，走本地模拟录音计时并完成转写", async () => {
		delete uniMock.getRecorderManager;
		startExperience("manager");

		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		expect(voice.supported.value).toBe(true);
		expect(voice.start()).toBe(true);
		expect(voice.recording.value).toBe(true);
		expect(voice.simulated.value).toBe(true);

		vi.advanceTimersByTime(1100);
		expect(voice.elapsed.value).toBe(1);

		mallUploadMock.mockResolvedValue({ data: { text: "小芬，看看今天店里谁的任务逾期了？" } });
		voice.stop();
		expect(voice.recording.value).toBe(false);
		expect(voice.transcribing.value).toBe(true);
		expect(mallUploadMock).toHaveBeenCalledWith(
			"/api/staff/asr",
			"experience://simulated-voice.mp3"
		);

		await flushPromises();
		expect(onTranscribed).toHaveBeenCalledWith("小芬，看看今天店里谁的任务逾期了？");
		expect(voice.transcribing.value).toBe(false);
	});

	it("体验模式小程序麦克风授权被拒时自动回落本地模拟录音，不弹报错窗", async () => {
		startExperience("expert");
		const onTranscribed = vi.fn();
		const voice = useVoiceInput(onTranscribed);
		voice.start();

		recorder.emitError("operateRecorder:fail auth deny");
		expect(uniMock.showModal).not.toHaveBeenCalled();
		expect(voice.recording.value).toBe(true);
		expect(voice.simulated.value).toBe(true);

		vi.advanceTimersByTime(1000);
		mallUploadMock.mockResolvedValue({ data: { text: "小芬，我今天最该先回访谁？" } });
		voice.stop();
		await flushPromises();
		expect(onTranscribed).toHaveBeenCalledWith("小芬，我今天最该先回访谁？");
	});
});

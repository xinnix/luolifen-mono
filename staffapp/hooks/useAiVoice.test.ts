import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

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

import { formatVoiceDuration, useAiVoice } from "./useAiVoice";

async function flushPromises() {
	// fake timers 模式下不能用 setTimeout(0)，直接让出微任务队列
	for (let i = 0; i < 5; i++) await Promise.resolve();
}

function createRecorderStub() {
	let stopCb: ((res: { tempFilePath?: string }) => void) | null = null;
	let errorCb: ((res: { errMsg?: string }) => void) | null = null;
	const start = vi.fn();
	const stop = vi.fn();
	return {
		start,
		stop,
		onStop(cb: (res: { tempFilePath?: string }) => void) {
			stopCb = cb;
		},
		onError(cb: (res: { errMsg?: string }) => void) {
			errorCb = cb;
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

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date("2026-12-24T10:00:00+08:00"));
	mallUploadMock.mockReset();
	toastMock.mockReset();
	recorder = createRecorderStub();
	(globalThis as any).uni = {
		getRecorderManager: vi.fn(() => recorder),
		showModal: vi.fn(),
		openSetting: vi.fn(),
	};
});

afterEach(() => {
	vi.useRealTimers();
});

function setup() {
	const inputFocus = ref(false);
	const sending = ref(false);
	const send = vi.fn();
	const onEnterVoice = vi.fn();
	const ai = useAiVoice({ inputFocus, sending, send, onEnterVoice });
	return { ai, inputFocus, sending, send, onEnterVoice };
}

describe("formatVoiceDuration", () => {
	it("秒数格式化为 mm:ss", () => {
		expect(formatVoiceDuration(0)).toBe("00:00");
		expect(formatVoiceDuration(5)).toBe("00:05");
		expect(formatVoiceDuration(59)).toBe("00:59");
		expect(formatVoiceDuration(60)).toBe("01:00");
		expect(formatVoiceDuration(-3)).toBe("00:00");
	});
});

describe("useAiVoice 语音模式与转写结果", () => {
	it("话筒点击进入/退出语音模式：收键盘、切回文字模式重新聚焦", async () => {
		const { ai, inputFocus, onEnterVoice } = setup();
		inputFocus.value = true;

		ai.toggleVoiceMode();
		expect(ai.voiceMode.value).toBe(true);
		expect(inputFocus.value).toBe(false);
		expect(onEnterVoice).toHaveBeenCalledTimes(1);

		ai.toggleVoiceMode();
		expect(ai.voiceMode.value).toBe(false);
		await flushPromises();
		expect(inputFocus.value).toBe(true);
	});

	it("点击语音按钮开始录音，再点结束并转写；结果进入可编辑结果卡", async () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		ai.onVoiceButtonTap();
		expect(ai.recording.value).toBe(true);
		expect(ai.voiceButtonLabel.value).toBe("点击停止");

		vi.advanceTimersByTime(1250);
		expect(ai.elapsedLabel.value).toBe("00:01");
		expect(ai.voiceTip.value).toBe("录音中 00:01 / 最长 60 秒");

		ai.onVoiceButtonTap();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		mallUploadMock.mockResolvedValue({ data: { text: "帮我查一下在途单" } });
		recorder.emitStop("/tmp/voice.mp3");
		expect(ai.transcribing.value).toBe(true);
		expect(ai.voiceButtonLabel.value).toBe("正在识别…");

		await flushPromises();
		expect(ai.resultOpen.value).toBe(true);
		expect(ai.resultText.value).toBe("帮我查一下在途单");
		expect(ai.transcribing.value).toBe(false);
	});

	it("编辑后的转写结果发送：trim 后走现有 send，清空结果但保留语音模式", () => {
		const { ai, send } = setup();
		ai.toggleVoiceMode();
		ai.resultOpen.value = true;
		ai.setResultText(" 帮我看看库存 \n");

		ai.sendResult();
		expect(send).toHaveBeenCalledWith("帮我看看库存");
		expect(ai.resultOpen.value).toBe(false);
		expect(ai.resultText.value).toBe("");
		expect(ai.voiceMode.value).toBe(true);
	});

	it("空白结果不可发送；取消/重新说分别丢弃与重新起录", () => {
		const { ai, send } = setup();
		ai.toggleVoiceMode();
		ai.resultOpen.value = true;
		ai.resultText.value = "   ";
		ai.sendResult();
		expect(send).not.toHaveBeenCalled();

		ai.discardResult();
		expect(ai.resultOpen.value).toBe(false);
		expect(ai.resultText.value).toBe("");

		ai.resultOpen.value = true;
		ai.resultText.value = "上一次识别";
		ai.retryVoice();
		expect(ai.resultOpen.value).toBe(false);
		expect(ai.recording.value).toBe(true);
		expect(recorder.start).toHaveBeenCalledTimes(1);
	});

	it("sending 互斥：回复中不可起录/重新说/发送，按钮显示回复中", () => {
		const { ai, sending, send } = setup();
		ai.toggleVoiceMode();
		ai.resultOpen.value = true;
		ai.resultText.value = "查库存";
		sending.value = true;

		ai.onVoiceButtonTap();
		expect(ai.recording.value).toBe(false);
		expect(recorder.start).not.toHaveBeenCalled();
		expect(ai.voiceButtonLabel.value).toBe("小芬回复中…");
		expect(ai.voiceBusy.value).toBe(true);

		ai.sendResult();
		expect(send).not.toHaveBeenCalled();
		expect(ai.resultOpen.value).toBe(true);

		ai.retryVoice();
		expect(ai.recording.value).toBe(false);
	});

	it("取消录音：停止录音且结果卡不出现", () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		ai.onVoiceButtonTap();
		vi.advanceTimersByTime(1200);
		ai.cancelRecording();
		expect(recorder.stop).toHaveBeenCalledTimes(1);

		recorder.emitStop("/tmp/cancel.mp3");
		expect(toastMock).toHaveBeenCalledWith("已取消");
		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(ai.resultOpen.value).toBe(false);
		expect(ai.recording.value).toBe(false);
	});

	it("录音中切回文字模式或关闭弹层会取消录音", () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		ai.onVoiceButtonTap();
		ai.exitVoiceMode(false);
		expect(ai.voiceMode.value).toBe(false);
		expect(recorder.stop).toHaveBeenCalledTimes(1);

		// 再起一次，模拟关闭弹层
		recorder.emitStop("/tmp/cancel1.mp3");
		ai.toggleVoiceMode();
		ai.onVoiceButtonTap();
		ai.cancelOnClose();
		expect(recorder.stop).toHaveBeenCalledTimes(2);
	});

	it("语音不可用时不能进入语音模式", () => {
		delete (globalThis as any).uni.getRecorderManager;
		const { ai, onEnterVoice } = setup();
		expect(ai.supported.value).toBe(false);
		ai.toggleVoiceMode();
		expect(ai.voiceMode.value).toBe(false);
		expect(onEnterVoice).not.toHaveBeenCalled();
	});
});

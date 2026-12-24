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
		expect(ai.voiceButtonLabel.value).toBe("按住 说话");

		ai.toggleVoiceMode();
		expect(ai.voiceMode.value).toBe(false);
		await flushPromises();
		expect(inputFocus.value).toBe(true);
	});

	it("按住语音按钮开始录音，松手结束并转写；结果进入可编辑结果卡", async () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		expect(ai.voiceButtonLabel.value).toBe("按住 说话");
		ai.onVoicePressStart();
		expect(ai.recording.value).toBe(true);
		expect(ai.voiceButtonLabel.value).toBe("松开 结束");

		vi.advanceTimersByTime(1250);
		expect(ai.elapsedLabel.value).toBe("00:01");
		expect(ai.voiceTip.value).toBe("录音中 00:01 / 最长 60 秒，上滑取消");

		ai.onVoicePressEnd();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		mallUploadMock.mockResolvedValue({ data: { text: "帮我查一下在途单" } });
		recorder.emitStop("/tmp/voice.mp3");
		expect(ai.transcribing.value).toBe(true);
		expect(ai.voiceButtonLabel.value).toBe("正在识别…");

		await flushPromises();
		expect(ai.resultOpen.value).toBe(true);
		expect(ai.resultText.value).toBe("帮我查一下在途单");
		expect(ai.transcribing.value).toBe(false);
		expect(ai.voiceButtonLabel.value).toBe("按住 说话");
	});

	it("点按不切换录音状态：只有按住开始、松手停止", () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		// 未按住就松手（如空触摸/取消）幂等无操作
		ai.onVoicePressEnd();
		expect(ai.recording.value).toBe(false);
		expect(recorder.stop).not.toHaveBeenCalled();

		ai.onVoicePressStart();
		expect(ai.recording.value).toBe(true);
		// 按住期间重复 touchstart 不重复起录
		ai.onVoicePressStart();
		expect(recorder.start).toHaveBeenCalledTimes(1);

		// 松手结束一次后，再松手不重复 stop
		ai.onVoicePressEnd();
		ai.onVoicePressEnd();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		recorder.emitStop("/tmp/voice.mp3");
		expect(ai.recording.value).toBe(false);
	});

	it("上滑超过阈值松手取消不上传，滑回阈值内恢复为正常结束", () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		ai.onVoicePressStart({ touches: [{ clientY: 500 }] });
		expect(ai.recording.value).toBe(true);
		expect(ai.cancelPending.value).toBe(false);

		// 上滑 40px 达标 → 取消态
		ai.onVoicePressMove({ touches: [{ clientY: 460 }] });
		expect(ai.cancelPending.value).toBe(true);
		expect(ai.voiceButtonLabel.value).toBe("松开 取消");
		expect(ai.voiceTip.value).toBe("松开手指取消本次录音");

		// 未达阈值（差 1px）仍是录音态
		ai.onVoicePressMove({ touches: [{ clientY: 461 }] });
		expect(ai.cancelPending.value).toBe(false);
		expect(ai.voiceButtonLabel.value).toBe("松开 结束");

		// 再次上滑取消后松手：取消录音不上传
		ai.onVoicePressMove({ touches: [{ clientY: 450 }] });
		expect(ai.cancelPending.value).toBe(true);
		ai.onVoicePressEnd();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		expect(ai.cancelPending.value).toBe(false);
		vi.advanceTimersByTime(1200);
		recorder.emitStop("/tmp/up-cancel.mp3");
		expect(toastMock).toHaveBeenCalledWith("已取消");
		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(ai.resultOpen.value).toBe(false);
		expect(ai.recording.value).toBe(false);
	});

	it("手指滑出按钮区域松手（全屏兜底 touchend）同样立即结束并转写", async () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		ai.onVoicePressStart({ touches: [{ clientY: 500 }] });
		vi.advanceTimersByTime(1200);
		// 手指向下滑出按钮区域（未上滑取消），全屏容器收到 touchend
		ai.onVoicePressMove({ touches: [{ clientY: 700 }] });
		expect(ai.cancelPending.value).toBe(false);
		ai.onVoicePressEnd();
		expect(recorder.stop).toHaveBeenCalledTimes(1);

		mallUploadMock.mockResolvedValue({ data: { text: "查一下今天的门店业绩" } });
		recorder.emitStop("/tmp/slide-out.mp3");
		await flushPromises();
		expect(ai.resultOpen.value).toBe(true);
		expect(ai.resultText.value).toBe("查一下今天的门店业绩");
	});

	it("起录窗口内松手（onStart 未回调）立即收尾：onStart 后补 stop 一次", () => {
		recorder.setAutoStart(false);
		const { ai } = setup();
		ai.toggleVoiceMode();
		ai.onVoicePressStart({ touches: [{ clientY: 500 }] });
		expect(ai.recording.value).toBe(true);
		ai.onVoicePressEnd();
		// onStart 前不调用底层 stop，但已记录松手
		expect(recorder.stop).not.toHaveBeenCalled();
		recorder.emitStart();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		recorder.emitStop("/tmp/window.mp3");
		expect(ai.recording.value).toBe(false);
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

	it("空白结果不可发送；取消/重新说分别丢弃与回到按住说话", () => {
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
		expect(ai.resultText.value).toBe("");
		expect(ai.voiceMode.value).toBe(true);
		// 长按语义下重新说不自动起录，等用户重新按住按钮
		expect(ai.recording.value).toBe(false);
		expect(recorder.start).not.toHaveBeenCalled();
	});

	it("sending 互斥：回复中不可起录/重新说/发送，按钮显示回复中", () => {
		const { ai, sending, send } = setup();
		ai.toggleVoiceMode();
		ai.resultOpen.value = true;
		ai.resultText.value = "查库存";
		sending.value = true;

		ai.onVoicePressStart();
		expect(ai.recording.value).toBe(false);
		expect(recorder.start).not.toHaveBeenCalled();
		expect(ai.voiceButtonLabel.value).toBe("小芬回复中…");
		expect(ai.voiceBusy.value).toBe(true);

		ai.onVoicePressEnd();
		expect(recorder.stop).not.toHaveBeenCalled();

		ai.sendResult();
		expect(send).not.toHaveBeenCalled();
		expect(ai.resultOpen.value).toBe(true);

		ai.retryVoice();
		expect(ai.recording.value).toBe(false);
	});

	it("取消录音：停止录音且结果卡不出现", () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		ai.onVoicePressStart();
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
		ai.onVoicePressStart();
		ai.exitVoiceMode(false);
		expect(ai.voiceMode.value).toBe(false);
		expect(recorder.stop).toHaveBeenCalledTimes(1);

		// 再起一次，模拟关闭弹层
		recorder.emitStop("/tmp/cancel1.mp3");
		ai.toggleVoiceMode();
		ai.onVoicePressStart();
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

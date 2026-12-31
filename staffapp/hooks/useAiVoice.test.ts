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

import { CANCEL_SLIDE_PX, EDIT_SLIDE_PX, formatVoiceDuration, useAiVoice } from "./useAiVoice";

async function flushPromises() {
	for (let i = 0; i < 12; i++) await Promise.resolve();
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
		vibrateShort: vi.fn(),
	};
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	delete (globalThis as any).wx;
});

function setupPermissionApis(options: {
	record?: boolean;
	authorizeSuccess?: boolean;
	authorizeErrMsg?: string;
}) {
	const uniMock = (globalThis as any).uni;
	uniMock.getSetting = vi.fn(
		({ success }: { success: (res: { authSetting: Record<string, unknown> }) => void }) => {
			success({
				authSetting:
					options.record === undefined ? {} : { "scope.record": options.record },
			});
		}
	);
	uniMock.authorize = vi.fn(
		({ success, fail }: { success: () => void; fail: (err: { errMsg: string }) => void }) => {
			if (options.authorizeSuccess) success();
			else fail({ errMsg: options.authorizeErrMsg ?? "authorize:fail auth deny" });
		}
	);
	return uniMock;
}

function setup(extra?: { onToText?: (text: string) => void }) {
	const input = ref("");
	const inputFocus = ref(false);
	const sending = ref(false);
	const send = vi.fn();
	const onEnterVoice = vi.fn();
	const ai = useAiVoice({
		input,
		inputFocus,
		sending,
		send,
		onEnterVoice,
		onToText: extra?.onToText,
	});
	return { ai, input, inputFocus, sending, send, onEnterVoice };
}

describe("formatVoiceDuration", () => {
	it("秒数格式化为 mm:ss", () => {
		expect(formatVoiceDuration(0)).toBe("00:00");
		expect(formatVoiceDuration(5)).toBe("00:05");
		expect(formatVoiceDuration(60)).toBe("01:00");
		expect(formatVoiceDuration(-3)).toBe("00:00");
	});
});

describe("useAiVoice 瘦身语音手势（松手直发 / 上滑取消 / 右滑转文字）", () => {
	it("默认按住说话松手后直接发送（无需二次确认卡）", async () => {
		const { ai, send } = setup();
		ai.toggleVoiceMode();
		expect(ai.voiceButtonLabel.value).toBe("按住说话 · 松手直发");

		ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] });
		expect(ai.recording.value).toBe(true);
		expect(ai.gesture.value).toBe("send");
		expect(ai.voiceButtonLabel.value).toBe("松手直接发送");

		vi.advanceTimersByTime(1200);
		ai.onVoicePressEnd({ changedTouches: [{ clientX: 162, clientY: 598 }] });
		expect(recorder.stop).toHaveBeenCalledTimes(1);

		mallUploadMock.mockResolvedValue({ data: { text: "帮我查一下在途单" } });
		recorder.emitStop("/tmp/direct.mp3");
		await flushPromises();

		expect(send).toHaveBeenCalledWith("帮我查一下在途单");
	});

	it("上滑 >=40px 松手取消本次录音且不上传", () => {
		const { ai, send } = setup();
		ai.toggleVoiceMode();
		ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] });

		ai.onVoicePressMove({ touches: [{ clientX: 160, clientY: 600 - CANCEL_SLIDE_PX }] });
		expect(ai.gesture.value).toBe("cancel");
		expect(ai.cancelPending.value).toBe(true);
		expect(ai.voiceButtonLabel.value).toBe("松手取消发送");

		// 滑回阈值内恢复松手直发
		ai.onVoicePressMove({ touches: [{ clientX: 160, clientY: 600 - CANCEL_SLIDE_PX + 5 }] });
		expect(ai.gesture.value).toBe("send");

		// 再次上滑取消后松手
		ai.onVoicePressMove({ touches: [{ clientX: 160, clientY: 540 }] });
		ai.onVoicePressEnd();
		vi.advanceTimersByTime(1200);
		recorder.emitStop("/tmp/cancel.mp3");

		expect(toastMock).toHaveBeenCalledWith("已取消");
		expect(mallUploadMock).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it("右滑 >=60px 松手后转文字回填输入框并切回文字模式聚焦", async () => {
		const { ai, input, inputFocus, send } = setup();
		ai.toggleVoiceMode();
		expect(ai.voiceMode.value).toBe(true);

		ai.onVoicePressStart({ touches: [{ clientX: 140, clientY: 600 }] });
		ai.onVoicePressMove({ touches: [{ clientX: 140 + EDIT_SLIDE_PX, clientY: 596 }] });
		expect(ai.gesture.value).toBe("to_text");
		expect(ai.toTextPending.value).toBe(true);
		expect(ai.voiceButtonLabel.value).toBe("松手转文字编辑");

		vi.advanceTimersByTime(1300);
		ai.onVoicePressEnd({ changedTouches: [{ clientX: 210, clientY: 595 }] });

		mallUploadMock.mockResolvedValue({ data: { text: "帮我写一段回访话术" } });
		recorder.emitStop("/tmp/totext.mp3");
		await flushPromises();

		expect(send).not.toHaveBeenCalled();
		expect(toastMock).toHaveBeenCalledWith("已转为文字，可微调后发送");
		expect(input.value).toBe("帮我写一段回访话术");
		expect(ai.voiceMode.value).toBe(false);
		expect(inputFocus.value).toBe(true);
	});

	it("支持 H5 鼠标事件坐标（clientX/clientY）完成右滑转文字", async () => {
		const { ai, input, send } = setup();
		ai.toggleVoiceMode();
		ai.onVoicePressStart({ clientX: 100, clientY: 500 });
		ai.onVoicePressMove({ clientX: 175, clientY: 498 });
		expect(ai.gesture.value).toBe("to_text");
		vi.advanceTimersByTime(1000);
		ai.onVoicePressEnd({ clientX: 180, clientY: 498 });

		mallUploadMock.mockResolvedValue({ data: { text: "看看本店健康度" } });
		recorder.emitStop("/tmp/mouse-totext.mp3");
		await flushPromises();
		expect(send).not.toHaveBeenCalled();
		expect(input.value).toBe("看看本店健康度");
	});

	it("支持自定义 onToText（供悬浮球长按自动开半屏并填回输入框）", async () => {
		const onToText = vi.fn();
		const { ai, send } = setup({ onToText });

		ai.onVoicePressStart({ touches: [{ clientX: 100, clientY: 500 }] });
		vi.advanceTimersByTime(1200);
		// 即使未触发 touchmove，touchend 的 changedTouches 仍可准确判定右滑转文字
		ai.onVoicePressEnd({ changedTouches: [{ clientX: 180, clientY: 500 }] });

		mallUploadMock.mockResolvedValue({ data: { text: "查一下王艳的积分" } });
		recorder.emitStop("/tmp/fab-totext.mp3");
		await flushPromises();

		expect(onToText).toHaveBeenCalledWith("查一下王艳的积分");
		expect(send).not.toHaveBeenCalled();
	});

	it("起录窗口内松手（onStart 未回调）待 onStart 后补 stop 一次", () => {
		recorder.setAutoStart(false);
		const { ai } = setup();
		ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] });
		ai.onVoicePressEnd();
		expect(recorder.stop).not.toHaveBeenCalled();
		recorder.emitStart();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		recorder.emitStop("/tmp/win.mp3");
		expect(ai.recording.value).toBe(false);
	});

	it("sending 互斥：回复中不可起录", () => {
		const { ai, sending } = setup();
		sending.value = true;
		expect(ai.onVoicePressStart()).toBe(false);
		expect(ai.recording.value).toBe(false);
		expect(ai.voiceButtonLabel.value).toBe("小芬回复中…");
	});
});

describe("useAiVoice 起录前录音权限预检", () => {
	it("进入语音模式触发预检；未授权按压不起录，授权成功后再次按压正常起录", async () => {
		const uniMock = setupPermissionApis({ record: undefined, authorizeSuccess: true });
		const { ai, send } = setup();
		await flushPromises();

		ai.toggleVoiceMode();
		await flushPromises();
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);
		const enterModal = uniMock.showModal.mock.calls[0][0];
		expect(enterModal.confirmText).toBe("去授权");
		// 语音模式入口预检点「暂不」：不调用 authorize
		enterModal.success({ confirm: false });
		await flushPromises();
		expect(uniMock.authorize).not.toHaveBeenCalled();

		// 未授权按压：不起录、不进入录音态、不振动
		expect(ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] })).toBe(true);
		await flushPromises();
		expect(ai.recording.value).toBe(false);
		expect(ai.starting.value).toBe(true);
		expect(recorder.start).not.toHaveBeenCalled();
		expect(uniMock.vibrateShort).not.toHaveBeenCalled();

		// 用户点「去授权」→ authorize 成功 → 提示再次按住，不自动起录
		const pressModal = uniMock.showModal.mock.calls[1][0];
		expect(pressModal.content).toContain("语音输入需要使用麦克风");
		pressModal.success({ confirm: true });
		await flushPromises();
		expect(uniMock.authorize).toHaveBeenCalledWith(
			expect.objectContaining({ scope: "scope.record" })
		);
		expect(toastMock).toHaveBeenCalledWith("已开启麦克风权限，请再次按住说话");
		expect(recorder.start).not.toHaveBeenCalled();
		expect(ai.recording.value).toBe(false);
		expect(ai.starting.value).toBe(false);

		// 再次按压：已授权缓存命中，同步起录并振动一次
		expect(ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] })).toBe(true);
		expect(ai.recording.value).toBe(true);
		expect(recorder.start).toHaveBeenCalledTimes(1);
		expect(uniMock.vibrateShort).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(1200);
		ai.onVoicePressEnd({ changedTouches: [{ clientX: 160, clientY: 600 }] });
		mallUploadMock.mockResolvedValue({ data: { text: "帮我查库存" } });
		recorder.emitStop("/tmp/after-auth.mp3");
		await flushPromises();
		expect(send).toHaveBeenCalledWith("帮我查库存");
	});

	it("预检/弹窗期间松手静默复位：不自动起录、不误报、不卡态", async () => {
		const uniMock = setupPermissionApis({ record: undefined, authorizeSuccess: true });
		const { ai } = setup();
		await flushPromises();

		ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] });
		await flushPromises();
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);
		expect(ai.recording.value).toBe(false);
		expect(ai.starting.value).toBe(true);

		// 弹窗期间松手：静默复位
		ai.onVoicePressEnd({ changedTouches: [{ clientX: 160, clientY: 600 }] });
		expect(ai.starting.value).toBe(false);
		expect(ai.recording.value).toBe(false);

		uniMock.showModal.mock.calls[0][0].success({ confirm: true });
		await flushPromises();
		expect(recorder.start).not.toHaveBeenCalled();
		expect(ai.recording.value).toBe(false);
		expect(toastMock).not.toHaveBeenCalledWith("录音失败，请重试");
		expect(toastMock).toHaveBeenCalledWith("已开启麦克风权限，请再次按住说话");
	});

	it("已授权（scope.record=true）：按住即录同步起录，不弹窗", async () => {
		const uniMock = setupPermissionApis({ record: true });
		const { ai } = setup();
		await flushPromises();

		ai.toggleVoiceMode();
		await flushPromises();
		expect(uniMock.showModal).not.toHaveBeenCalled();
		expect(ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] })).toBe(true);
		expect(ai.recording.value).toBe(true);
		expect(recorder.start).toHaveBeenCalledTimes(1);
		expect(uniMock.authorize).not.toHaveBeenCalled();
	});
});

describe("useAiVoice 长按起录振动反馈", () => {
	it("起录成功瞬间振一次（medium），一次按住不重复振", () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		const vibrateShort = (globalThis as any).uni.vibrateShort;

		expect(ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] })).toBe(true);
		expect(vibrateShort).toHaveBeenCalledTimes(1);
		expect(vibrateShort).toHaveBeenCalledWith({ type: "medium" });

		// 录音中重复按下不再起录也不重复振动
		expect(ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] })).toBe(false);
		expect(vibrateShort).toHaveBeenCalledTimes(1);

		ai.onVoicePressEnd();
		expect(vibrateShort).toHaveBeenCalledTimes(1);
	});

	it("按下立刻上滑取消仍只振一次、不漏振不重复振", () => {
		const { ai } = setup();
		ai.toggleVoiceMode();
		const vibrateShort = (globalThis as any).uni.vibrateShort;

		ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] });
		ai.onVoicePressMove({ touches: [{ clientX: 160, clientY: 540 }] });
		ai.onVoicePressEnd();
		recorder.emitStop("/tmp/quick-cancel.mp3");

		expect(vibrateShort).toHaveBeenCalledTimes(1);
		expect(toastMock).toHaveBeenCalledWith("已取消");
	});

	it("未起录（sending 互斥 / 转写中）时不振动", () => {
		const { ai, sending } = setup();
		const vibrateShort = (globalThis as any).uni.vibrateShort;

		sending.value = true;
		expect(ai.onVoicePressStart()).toBe(false);
		expect(vibrateShort).not.toHaveBeenCalled();

		sending.value = false;
		ai.toggleVoiceMode();
		ai.onVoicePressStart();
		vi.advanceTimersByTime(1200);
		ai.onVoicePressEnd();
		recorder.emitStop("/tmp/busy.mp3");
		expect(ai.transcribing.value).toBe(true);
		expect(ai.onVoicePressStart()).toBe(false);
		expect(vibrateShort).toHaveBeenCalledTimes(1);
	});

	it("H5 环境使用 navigator.vibrate 兜底", () => {
		const vibrate = vi.fn();
		vi.stubGlobal("navigator", { vibrate });
		(globalThis as any).uni.vibrateShort.mockClear();

		const { ai } = setup();
		ai.toggleVoiceMode();
		expect(ai.onVoicePressStart({ clientX: 100, clientY: 500 })).toBe(true);

		expect(vibrate).toHaveBeenCalledTimes(1);
		expect((globalThis as any).uni.vibrateShort).not.toHaveBeenCalled();
	});

	it("振动接口抛错不影响起录", () => {
		(globalThis as any).uni.vibrateShort.mockImplementation(() => {
			throw new Error("vibrate fail");
		});
		vi.stubGlobal("navigator", {});

		const { ai } = setup();
		ai.toggleVoiceMode();
		expect(ai.onVoicePressStart({ touches: [{ clientX: 160, clientY: 600 }] })).toBe(true);
		expect(ai.recording.value).toBe(true);
	});
});

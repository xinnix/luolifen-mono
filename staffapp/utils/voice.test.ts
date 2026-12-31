import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("/@/cool/store", () => ({
	useStore: () => ({ user: { token: "staff-token" } }),
}));

vi.mock("/@/config", () => ({
	config: { baseUrl: "https://example.test" },
}));

import { createVoiceInput } from "./voice";
import { __resetExperienceStateForTest, startExperience } from "/@/mock/experience/state";

async function flushPromises() {
	for (let i = 0; i < 12; i++) await Promise.resolve();
}

function createRecorderStub(autoStart = true) {
	let startCb: (() => void) | null = null;
	let stopCb: ((res: { tempFilePath?: string }) => void) | null = null;
	let errorCb: ((res: { errMsg?: string; errno?: number }) => void) | null = null;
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
		onError(cb: (res: { errMsg?: string; errno?: number }) => void) {
			errorCb = cb;
		},
		emitStart() {
			startCb?.();
		},
		emitStop(tempFilePath?: string) {
			stopCb?.({ tempFilePath });
		},
		emitError(errMsg: string, errno?: number) {
			errorCb?.({ errMsg, errno });
		},
	};
}

let recorder: ReturnType<typeof createRecorderStub>;
let uniMock: any;

function setupPermissionApis(options: {
	record?: boolean;
	authorizeSuccess?: boolean;
	authorizeErrMsg?: string;
}) {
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
}

function createCallbacks() {
	return {
		onStart: vi.fn(),
		onTranscribing: vi.fn(),
		onFinal: vi.fn(),
		onError: vi.fn(),
	};
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date("2026-12-24T10:00:00+08:00"));
	recorder = createRecorderStub();
	uniMock = {
		getRecorderManager: vi.fn(() => recorder),
		showModal: vi.fn(),
		openSetting: vi.fn(),
		showToast: vi.fn(),
		uploadFile: vi.fn(),
	};
	(globalThis as any).uni = uniMock;
	delete (globalThis as any).wx;
	__resetExperienceStateForTest();
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	delete (globalThis as any).wx;
});

describe("utils/voice 录音状态机", () => {
	it("start 调用 recorder.start，onStart 回调后才触发 onStart（holding 置真）", () => {
		recorder.setAutoStart(false);
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);
		expect(voice.supported).toBe(true);

		voice.start();
		expect(recorder.start).toHaveBeenCalledWith({
			format: "mp3",
			duration: 60000,
		});
		expect(cb.onStart).not.toHaveBeenCalled();

		recorder.emitStart();
		expect(cb.onStart).toHaveBeenCalledTimes(1);
	});

	it("正常松手：onStart 后计满 800ms，停止并上传 /app/staff/bx/voice/transcribe，结果回调 onFinal", () => {
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);
		voice.start();
		recorder.emitStart();
		vi.advanceTimersByTime(1200);

		voice.stop();
		expect(recorder.stop).toHaveBeenCalledTimes(1);
		recorder.emitStop("/tmp/voice.mp3");

		expect(cb.onTranscribing).toHaveBeenCalledTimes(1);
		expect(uniMock.uploadFile).toHaveBeenCalledTimes(1);
		const upload = uniMock.uploadFile.mock.calls[0][0];
		expect(upload.url).toBe("https://example.test/app/staff/bx/voice/transcribe");
		expect(upload.filePath).toBe("/tmp/voice.mp3");
		expect(upload.name).toBe("file");
		expect(upload.header).toEqual({ AuthorizationStaff: "staff-token" });

		upload.success({
			data: JSON.stringify({ code: 1000, data: { text: "  今天卖了三单  " } }),
		});
		expect(cb.onFinal).toHaveBeenCalledWith("今天卖了三单");
		expect(cb.onError).not.toHaveBeenCalled();
	});

	it("录音过短（<800ms）丢弃并提示", () => {
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);
		voice.start();
		recorder.emitStart();
		vi.advanceTimersByTime(300);

		voice.stop();
		recorder.emitStop("/tmp/short.mp3");

		expect(cb.onError).toHaveBeenCalledWith("说话时间太短，请按住再说");
		expect(uniMock.uploadFile).not.toHaveBeenCalled();
	});

	it("onStart 前松手：静默复位，onStart 到达后补 stop 并忽略 onStop，不误报失败不卡 holding", () => {
		recorder.setAutoStart(false);
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);

		voice.start();
		voice.stop();
		expect(recorder.stop).not.toHaveBeenCalled();

		recorder.emitStart();
		expect(cb.onStart).not.toHaveBeenCalled();
		expect(recorder.stop).toHaveBeenCalledTimes(1);

		recorder.emitStop("/tmp/released-before-start.mp3");
		expect(cb.onError).not.toHaveBeenCalled();
		expect(cb.onTranscribing).not.toHaveBeenCalled();
		expect(cb.onFinal).not.toHaveBeenCalled();

		// 静默复位后可再次正常按压起录
		recorder.setAutoStart(true);
		voice.start();
		expect(recorder.start).toHaveBeenCalledTimes(2);
		expect(cb.onStart).toHaveBeenCalledTimes(1);
	});

	it("onError 四类精确分类：隐私未声明不弹窗、隐私未同意不误判 scope 拒绝、auth deny 引导设置、其他兜底", () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

		// 1. errno 112 / privacy agreement
		const cb1 = createCallbacks();
		const voice1 = createVoiceInput(cb1);
		voice1.start();
		recorder.emitError(
			"operateRecorder:fail api scope is not declared in the privacy agreement",
			112
		);
		expect(cb1.onError).toHaveBeenCalledWith("语音服务暂不可用，请稍后再试");
		expect(uniMock.showModal).not.toHaveBeenCalled();
		expect(uniMock.openSetting).not.toHaveBeenCalled();
		expect(errorSpy).toHaveBeenCalled();

		// 2. privacy permission is not authorized
		uniMock.showModal.mockClear();
		const cb2 = createCallbacks();
		const voice2 = createVoiceInput(cb2);
		voice2.start();
		recorder.emitError("privacy permission is not authorized");
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);
		expect(uniMock.showModal.mock.calls[0][0].title).toBe("需要同意隐私保护指引");
		expect(cb2.onError).toHaveBeenCalledWith("请先同意《用户隐私保护指引》后再试");
		uniMock.showModal.mock.calls[0][0].success({ confirm: true });
		expect(uniMock.openSetting).not.toHaveBeenCalled();

		// 3. auth deny → 引导去设置页
		uniMock.showModal.mockClear();
		const cb3 = createCallbacks();
		const voice3 = createVoiceInput(cb3);
		voice3.start();
		recorder.emitError("operateRecorder:fail auth deny");
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);
		const settingModal = uniMock.showModal.mock.calls[0][0];
		expect(settingModal.confirmText).toBe("去设置");
		settingModal.success({ confirm: true });
		expect(uniMock.openSetting).toHaveBeenCalledTimes(1);
		expect(cb3.onError).toHaveBeenCalledWith("无法录音：请在设置里允许使用麦克风");

		// 4. 其他错误
		uniMock.showModal.mockClear();
		const cb4 = createCallbacks();
		const voice4 = createVoiceInput(cb4);
		voice4.start();
		recorder.emitError("operateRecorder:fail system error");
		expect(uniMock.showModal).not.toHaveBeenCalled();
		expect(cb4.onError).toHaveBeenCalledWith("录音失败，请重试或手动填写");
	});
});

describe("utils/voice 起录前录音权限预检", () => {
	it("已授权（scope.record=true）：按住即录同步起录，不弹窗不调 authorize", async () => {
		setupPermissionApis({ record: true });
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);
		await flushPromises();

		voice.start();
		expect(recorder.start).toHaveBeenCalledTimes(1);
		expect(uniMock.showModal).not.toHaveBeenCalled();
		expect(uniMock.authorize).not.toHaveBeenCalled();
		expect(cb.onStart).toHaveBeenCalledTimes(1);
	});

	it("未授权按压不起录：说明弹窗确认后 authorize 成功，提示再次按住；再次按压正常起录", async () => {
		setupPermissionApis({ record: undefined, authorizeSuccess: true });
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);
		await flushPromises();

		voice.start();
		await flushPromises();
		expect(recorder.start).not.toHaveBeenCalled();
		expect(cb.onStart).not.toHaveBeenCalled();
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);
		const confirmModal = uniMock.showModal.mock.calls[0][0];
		expect(confirmModal.confirmText).toBe("去授权");
		expect(uniMock.authorize).not.toHaveBeenCalled();

		confirmModal.success({ confirm: true });
		await flushPromises();
		expect(uniMock.authorize).toHaveBeenCalledWith(
			expect.objectContaining({ scope: "scope.record" })
		);
		expect(uniMock.showToast).toHaveBeenCalledWith(
			expect.objectContaining({ title: "已开启麦克风权限，请再次按住说话" })
		);
		expect(recorder.start).not.toHaveBeenCalled();
		expect(cb.onStart).not.toHaveBeenCalled();

		// 再次按压：已授权缓存命中，同步起录
		voice.start();
		expect(recorder.start).toHaveBeenCalledTimes(1);
		expect(cb.onStart).toHaveBeenCalledTimes(1);
	});

	it("预检/弹窗期间松手静默复位：不自动起录、不误报、不卡 holding", async () => {
		setupPermissionApis({ record: undefined, authorizeSuccess: true });
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);
		await flushPromises();

		voice.start();
		await flushPromises();
		expect(uniMock.showModal).toHaveBeenCalledTimes(1);

		// 弹窗期间松手：静默复位
		voice.stop();
		uniMock.showModal.mock.calls[0][0].success({ confirm: true });
		await flushPromises();

		expect(recorder.start).not.toHaveBeenCalled();
		expect(cb.onStart).not.toHaveBeenCalled();
		expect(cb.onError).not.toHaveBeenCalled();
		expect(uniMock.showToast).toHaveBeenCalledWith(
			expect.objectContaining({ title: "已开启麦克风权限，请再次按住说话" })
		);

		// 之后可再次正常起录
		voice.start();
		expect(recorder.start).toHaveBeenCalledTimes(1);
		expect(cb.onStart).toHaveBeenCalledTimes(1);
	});

	it("authorize 拒绝 → 引导去设置页 openSetting，不起录", async () => {
		setupPermissionApis({
			record: undefined,
			authorizeSuccess: false,
			authorizeErrMsg: "authorize:fail auth deny",
		});
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);
		await flushPromises();

		voice.start();
		await flushPromises();
		uniMock.showModal.mock.calls[0][0].success({ confirm: true });
		await flushPromises();

		expect(recorder.start).not.toHaveBeenCalled();
		expect(uniMock.showModal).toHaveBeenCalledTimes(2);
		const settingModal = uniMock.showModal.mock.calls[1][0];
		expect(settingModal.confirmText).toBe("去设置");
		settingModal.success({ confirm: true });
		expect(uniMock.openSetting).toHaveBeenCalledTimes(1);
	});

	it("体验模式：即使存在权限 API 也不做预检，直接起录不阻断演示", async () => {
		startExperience("manager");
		setupPermissionApis({ record: undefined, authorizeSuccess: false });
		const cb = createCallbacks();
		const voice = createVoiceInput(cb);

		voice.start();
		expect(recorder.start).toHaveBeenCalledTimes(1);
		expect(cb.onStart).toHaveBeenCalledTimes(1);
		expect(uniMock.showModal).not.toHaveBeenCalled();
		expect(uniMock.authorize).not.toHaveBeenCalled();
	});
});

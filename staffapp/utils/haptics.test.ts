import { afterEach, describe, expect, it, vi } from "vitest";
import { triggerVoiceHaptic } from "./haptics";

describe("triggerVoiceHaptic 按住说话起录振动", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		delete (globalThis as any).uni;
		delete (globalThis as any).wx;
	});

	it("小程序优先调用 uni.vibrateShort({ type: 'medium' })", () => {
		const vibrateShort = vi.fn();
		(globalThis as any).uni = { vibrateShort };

		triggerVoiceHaptic();

		expect(vibrateShort).toHaveBeenCalledTimes(1);
		expect(vibrateShort).toHaveBeenCalledWith({ type: "medium" });
	});

	it("uni 不存在时回落 wx.vibrateShort", () => {
		const vibrateShort = vi.fn();
		(globalThis as any).wx = { vibrateShort };

		triggerVoiceHaptic();

		expect(vibrateShort).toHaveBeenCalledTimes(1);
		expect(vibrateShort).toHaveBeenCalledWith({ type: "medium" });
	});

	it("H5 使用 navigator.vibrate 兜底且不走小程序 API", () => {
		const vibrate = vi.fn();
		const uniVibrate = vi.fn();
		vi.stubGlobal("navigator", { vibrate });
		(globalThis as any).uni = { vibrateShort: uniVibrate };

		triggerVoiceHaptic();

		expect(vibrate).toHaveBeenCalledTimes(1);
		expect(uniVibrate).not.toHaveBeenCalled();
	});

	it("H5 不支持 navigator.vibrate 时静默忽略", () => {
		vi.stubGlobal("navigator", {});
		delete (globalThis as any).uni;
		delete (globalThis as any).wx;

		expect(() => triggerVoiceHaptic()).not.toThrow();
	});

	it("底层振动接口抛错时静默吞掉", () => {
		vi.stubGlobal("navigator", {
			vibrate: () => {
				throw new Error("blocked");
			},
		});
		(globalThis as any).uni = {
			vibrateShort: () => {
				throw new Error("fail");
			},
		};

		expect(() => triggerVoiceHaptic()).not.toThrow();
	});
});

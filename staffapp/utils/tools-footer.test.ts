import { describe, expect, it } from "vitest";
import {
	APP_VERSION,
	computeAppVersion,
	formatVersionLine,
} from "/@/utils/app-version";
import { resolveToolsFooter } from "/@/utils/tools-footer";

const BASE = {
	commitCount: 106,
	sha: "893df32b",
	builtAt: "2026-12-30 09:10",
	dirty: false,
};

describe("resolveToolsFooter 版本行", () => {
	it("默认复用 APP_VERSION 与 formatVersionLine", () => {
		const footer = resolveToolsFooter();
		expect(footer.versionLine).toBe(formatVersionLine(APP_VERSION));
	});

	it("传入构建版本时与「我的」页展示行一致", () => {
		const version = computeAppVersion(BASE);
		const footer = resolveToolsFooter(version);
		expect(footer.versionLine).toBe("v1.0.106 · 12-30 09:10 · 893df32b");
		expect(footer.versionLine).toBe(formatVersionLine(version));
	});
});

import { describe, expect, it } from "vitest";
import { APP_VERSION, computeAppVersion, formatVersionLine } from "/@/utils/app-version";
import {
	ABOUT_ENTRY_ROUTE,
	ABOUT_ENTRY_TITLE,
	resolveToolsFooter,
} from "/@/utils/tools-footer";

const BASE = {
	commitCount: 105,
	sha: "f70bddc1",
	builtAt: "2026-12-29 18:30",
	dirty: false,
};

describe("resolveToolsFooter 关于我们入口", () => {
	it("路由指向关于页且默认标题为「关于我们」", () => {
		expect(ABOUT_ENTRY_ROUTE).toBe("/pages/user/about");
		expect(ABOUT_ENTRY_TITLE).toBe("关于我们");
		const footer = resolveToolsFooter({
			mock: false,
			experienceActive: false,
			loggedIn: true,
		});
		expect(footer.aboutTitle).toBe("关于我们");
		expect(footer.aboutRoute).toBe("/pages/user/about");
	});

	it("真实登录、未登录、体验模式与 MOCK 演示都展示", () => {
		const cases = [
			{ mock: false, experienceActive: false, loggedIn: true },
			{ mock: false, experienceActive: false, loggedIn: false },
			{ mock: false, experienceActive: true, loggedIn: false },
			{ mock: false, experienceActive: true, loggedIn: true },
			{ mock: true, experienceActive: false, loggedIn: false },
		];
		for (const ctx of cases) {
			const footer = resolveToolsFooter(ctx);
			expect(footer.aboutVisible).toBe(true);
			expect(footer.aboutRoute).toBe("/pages/user/about");
		}
	});
});

describe("resolveToolsFooter 版本行", () => {
	it("默认复用 APP_VERSION 与 formatVersionLine", () => {
		const footer = resolveToolsFooter({
			mock: false,
			experienceActive: false,
			loggedIn: true,
		});
		expect(footer.versionLine).toBe(formatVersionLine(APP_VERSION));
	});

	it("传入构建版本时与「我的」页展示行一致", () => {
		const version = computeAppVersion(BASE);
		const footer = resolveToolsFooter(
			{ mock: false, experienceActive: false, loggedIn: true },
			version
		);
		expect(footer.versionLine).toBe("v1.0.105 · 12-29 18:30 · f70bddc1");
		expect(footer.versionLine).toBe(formatVersionLine(version));
	});
});

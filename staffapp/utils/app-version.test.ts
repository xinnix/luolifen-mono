import { describe, expect, it } from "vitest";
import {
	FALLBACK_APP_VERSION,
	compactTime,
	computeAppVersion,
	formatShanghaiTime,
	formatVersionDetail,
	formatVersionLine,
	isDirtyFromStatusOutput,
} from "/@/utils/app-version";

const BASE = {
	commitCount: 104,
	sha: "f8c930a0",
	builtAt: "2026-12-29 16:20",
	dirty: false,
};

describe("computeAppVersion", () => {
	it("按提交数生成 1.0.N，同一提交重建版本号不变", () => {
		const a = computeAppVersion(BASE);
		const b = computeAppVersion({ ...BASE });
		expect(a).toEqual({
			version: "1.0.104",
			sha: "f8c930a0",
			builtAt: "2026-12-29 16:20",
			dirty: false,
		});
		expect(a.version).toBe(b.version);
	});

	it("有未提交改动时追加 -dev 并记录 dirty", () => {
		const v = computeAppVersion({ ...BASE, dirty: true });
		expect(v.version).toBe("1.0.104-dev");
		expect(v.dirty).toBe(true);
	});

	it("无 git 环境兜底为 1.0.0-<YYYYMMDDHHmm>，sha 为空", () => {
		const v = computeAppVersion({
			commitCount: null,
			sha: "",
			builtAt: "2026-12-29 16:20",
			dirty: true,
		});
		expect(v).toEqual({
			version: "1.0.0-202612291620",
			sha: "",
			builtAt: "2026-12-29 16:20",
			dirty: false,
		});
	});
});

describe("formatShanghaiTime", () => {
	it("固定按东八区格式化，不受宿主时区影响", () => {
		// UTC 08:20 -> 上海 16:20
		expect(formatShanghaiTime(new Date("2026-12-29T08:20:00Z"))).toBe(
			"2026-12-29 16:20"
		);
		// UTC 16:05 跨日到次日 00:05
		expect(formatShanghaiTime(new Date("2026-12-29T16:05:00Z"))).toBe(
			"2026-12-30 00:05"
		);
	});

	it("compactTime 只保留数字", () => {
		expect(compactTime("2026-12-29 16:20")).toBe("202612291620");
	});
});

describe("isDirtyFromStatusOutput", () => {
	it("空输出视为干净", () => {
		expect(isDirtyFromStatusOutput("")).toBe(false);
		expect(isDirtyFromStatusOutput("\n")).toBe(false);
	});

	it("源码改动视为 dirty", () => {
		expect(isDirtyFromStatusOutput(" M utils/app-version.ts\n")).toBe(true);
		expect(isDirtyFromStatusOutput("?? utils/new.ts\n")).toBe(true);
	});

	it("忽略 build/cool 与 dist 生成目录", () => {
		expect(
			isDirtyFromStatusOutput(
				" M build/cool/eps.json\n M build/cool/eps.d.ts\n?? dist/build/mp-weixin/version.json\n"
			)
		).toBe(false);
		expect(
			isDirtyFromStatusOutput(" M build/cool/eps.json\n M pages/index/my.vue\n")
		).toBe(true);
	});

	it("兼容仓库根相对路径与重命名行", () => {
		expect(isDirtyFromStatusOutput(" M staffapp/build/cool/eps.json\n")).toBe(false);
		expect(isDirtyFromStatusOutput(" M staffapp/utils/app-version.ts\n")).toBe(true);
		expect(
			isDirtyFromStatusOutput("R  dist/a.json -> utils/real.ts\n")
		).toBe(true);
	});
});

describe("formatVersionLine", () => {
	it("正式版本展示行", () => {
		expect(formatVersionLine(computeAppVersion(BASE))).toBe(
			"v1.0.104 · 12-29 16:20 · f8c930a0"
		);
	});

	it("dirty 版本带 -dev 后缀", () => {
		expect(
			formatVersionLine(
				computeAppVersion({ ...BASE, builtAt: "2026-01-05 09:07", dirty: true })
			)
		).toBe("v1.0.104-dev · 01-05 09:07 · f8c930a0");
	});

	it("兜底与其他空字段优雅降级", () => {
		expect(formatVersionLine(FALLBACK_APP_VERSION)).toBe("vdev");
		expect(
			formatVersionLine(computeAppVersion({ ...BASE, commitCount: null, sha: "" }))
		).toBe("v1.0.0-202612291620 · 12-29 16:20");
	});
});

describe("formatVersionDetail", () => {
	it("包含版本号、构建时间、Git 提交", () => {
		const text = formatVersionDetail(computeAppVersion(BASE));
		expect(text).toContain("版本号：1.0.104");
		expect(text).toContain("构建时间：2026-12-29 16:20");
		expect(text).toContain("Git 提交：f8c930a0");
		expect(text).not.toContain("未提交改动");
	});

	it("dirty 时追加未提交改动提示", () => {
		const text = formatVersionDetail(computeAppVersion({ ...BASE, dirty: true }));
		expect(text).toContain("版本号：1.0.104-dev");
		expect(text).toContain("当前构建包含未提交改动");
	});

	it("无 git 兜底时提示无提交号", () => {
		const text = formatVersionDetail(
			computeAppVersion({ ...BASE, commitCount: null, sha: "" })
		);
		expect(text).toContain("版本号：1.0.0-202612291620");
		expect(text).toContain("无（非 git 环境）");
	});
});

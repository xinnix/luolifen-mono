import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import {
	computeAppVersion,
	formatShanghaiTime,
	isDirtyFromStatusOutput,
	type AppVersion,
} from "../utils/app-version";

function runGit(args: string[], cwd: string): string | null {
	try {
		return execFileSync("git", args, {
			cwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		// 无 git 环境 / 非仓库：交由调用方走兜底
		return null;
	}
}

/**
 * 采集 staffapp 目录的构建版本信息：
 * - version = 1.0.<git rev-list --count HEAD -- .>（同一提交重建不换号）
 * - dirty 时追加 -dev；无 git 环境兜底为 1.0.0-<YYYYMMDDHHmm>
 */
export function collectBuildVersion(staffappDir: string, now: Date = new Date()): AppVersion {
	const builtAt = formatShanghaiTime(now);
	const countRaw = runGit(["rev-list", "--count", "HEAD", "--", "."], staffappDir);
	const sha = runGit(["rev-parse", "--short", "HEAD"], staffappDir) ?? "";
	const status = runGit(["status", "--porcelain", "--", "."], staffappDir);
	const commitCount =
		countRaw !== null && /^\d+$/.test(countRaw) ? Number(countRaw) : null;
	const dirty = status !== null && isDirtyFromStatusOutput(status);

	return computeAppVersion({
		commitCount,
		sha: countRaw !== null ? sha : "",
		builtAt,
		dirty,
	});
}

/** 构建结束后写入 version.json 并在终端打印本次版本号。 */
export function buildVersionPlugin(version: AppVersion): Plugin {
	let outDir = "dist";
	return {
		name: "staffapp-build-version",
		apply: "build",
		configResolved(config) {
			if (config.build?.outDir) {
				outDir = config.build.outDir;
			}
		},
		closeBundle() {
			const dir = path.resolve(outDir);
			try {
				fs.mkdirSync(dir, { recursive: true });
				fs.writeFileSync(
					path.join(dir, "version.json"),
					JSON.stringify(version, null, 2) + "\n",
					"utf8"
				);
			} catch (err) {
				console.warn("[build-version] 写入 version.json 失败：", err);
			}
			const dirtyNote = version.dirty ? ", 含未提交改动" : "";
			console.log(
				`[build-version] 本次构建版本：v${version.version} (sha ${version.sha || "-"}, ${version.builtAt}${dirtyNote})`
			);
		},
	};
}

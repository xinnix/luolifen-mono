/**
 * 构建期版本号：纯函数与运行时读取。
 *
 * - 构建期由 config/build-version.ts 采集 git 信息并调用 computeAppVersion() 生成；
 * - 运行期通过 vite.config.ts 的 define 注入的 __APP_VERSION__ 常量读取，
 *   单测或未注入场景回落到 FALLBACK_APP_VERSION。
 */

export interface AppVersion {
	/** 版本号，如 1.0.105 或 1.0.105-dev；无 git 环境为 1.0.0-<YYYYMMDDHHmm> */
	version: string;
	/** 短 commit，如 f8c930a0；无 git 环境为空串 */
	sha: string;
	/** 本地构建时间（Asia/Shanghai），格式 YYYY-MM-DD HH:mm */
	builtAt: string;
	/** 构建时 staffapp 目录是否存在未提交改动 */
	dirty: boolean;
}

/** __APP_VERSION__ 未注入时的兜底（单测环境等）。 */
export const FALLBACK_APP_VERSION: AppVersion = {
	version: "dev",
	sha: "",
	builtAt: "",
	dirty: false,
};

export interface BuildVersionInput {
	/** git rev-list --count HEAD -- staffapp；无 git 环境传 null */
	commitCount: number | null;
	/** git rev-parse --short HEAD；无 git 环境传空串 */
	sha: string;
	/** 构建时间 YYYY-MM-DD HH:mm（Asia/Shanghai） */
	builtAt: string;
	/** staffapp 目录是否有未提交改动 */
	dirty: boolean;
}

/** 把 "YYYY-MM-DD HH:mm" 压缩为 "YYYYMMDDHHmm"，用于无 git 兜底版本号。 */
export function compactTime(builtAt: string): string {
	return builtAt.replace(/[^0-9]/g, "");
}

/** 生成构建版本对象。 */
export function computeAppVersion(input: BuildVersionInput): AppVersion {
	const builtAt = input.builtAt;
	if (input.commitCount === null || !input.sha) {
		// 无 git 环境兜底：1.0.0-<YYYYMMDDHHmm>，sha 留空
		return {
			version: `1.0.0-${compactTime(builtAt)}`,
			sha: "",
			builtAt,
			dirty: false,
		};
	}
	const base = `1.0.${input.commitCount}`;
	return {
		version: input.dirty ? `${base}-dev` : base,
		sha: input.sha,
		builtAt,
		dirty: input.dirty,
	};
}

/** 把 Date 格式化为 Asia/Shanghai 的 "YYYY-MM-DD HH:mm"（不依赖宿主时区）。 */
export function formatShanghaiTime(date: Date): string {
	// 东八区固定 +8 小时，用 UTC 取值避免受运行环境时区影响
	const d = new Date(date.getTime() + 8 * 60 * 60 * 1000);
	const pad = (n: number) => String(n).padStart(2, "0");
	return (
		`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
		`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
	);
}

/**
 * 解析 `git status --porcelain` 输出，判断是否存在未提交改动。
 * 忽略构建产物/自动生成文件所在目录（build/cool/、dist/），避免
 * EPS 回写或构建输出本身把每次构建都标成 -dev。
 */
export function isDirtyFromStatusOutput(output: string): boolean {
	const ignored = ["build/cool/", "dist/"];
	return output.split(/\r?\n/).some((line) => {
		if (!line.trim()) return false;
		// porcelain v1：XY<空格>路径（重命名时路径含 " -> "）
		let filePath = line.slice(3).trim();
		const arrow = filePath.indexOf(" -> ");
		if (arrow >= 0) {
			filePath = filePath.slice(arrow + 4);
		}
		filePath = filePath.replace(/^staffapp\//, "").replace(/^"|"$/g, "");
		return !ignored.some((dir) => filePath.startsWith(dir));
	});
}

/** 取构建时间的 "MM-DD HH:mm" 片段用于行内展示。 */
function shortBuiltAt(builtAt: string): string {
	const m = /^\d{4}-(\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(builtAt);
	return m ? `${m[1]} ${m[2]}` : builtAt;
}

/** 展示行：v1.0.104 · 12-29 16:20 · f8c930a0；dirty 版本自带 -dev 后缀。 */
export function formatVersionLine(v: AppVersion): string {
	const parts = [`v${v.version}`];
	const time = shortBuiltAt(v.builtAt);
	if (time) parts.push(time);
	if (v.sha) parts.push(v.sha);
	return parts.join(" · ");
}

/** 弹窗/详情页文本：版本号、构建时间、Git 提交、未提交改动提示。 */
export function formatVersionDetail(v: AppVersion): string {
	const lines = [
		`版本号：${v.version}`,
		`构建时间：${v.builtAt || "未知"}`,
		`Git 提交：${v.sha || "无（非 git 环境）"}`,
	];
	if (v.dirty) {
		lines.push("提示：当前构建包含未提交改动");
	}
	return lines.join("\n");
}

/** 运行时版本信息（编译期常量 __APP_VERSION__；未注入时回落 dev）。 */
export const APP_VERSION: AppVersion =
	typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : FALLBACK_APP_VERSION;

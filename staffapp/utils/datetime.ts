export type DueKind = "" | "warn" | "overdue";

function toDate(value: unknown): Date | null {
	if (value === null || value === undefined || value === "") return null;
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
	if (typeof value === "number") {
		const ms = value < 1e12 ? value * 1000 : value;
		const d = new Date(ms);
		return Number.isNaN(d.getTime()) ? null : d;
	}
	const text = String(value).trim();
	if (!text) return null;
	if (/^\d+$/.test(text)) return toDate(Number(text));
	let d = new Date(text);
	if (!Number.isNaN(d.getTime())) return d;
	// 小程序 JSCore 对部分 ISO 变体兼容不佳，退回本地格式再试一次。
	d = new Date(text.replace("T", " ").replace(/\.\d+/, "").replace(/Z$/, "").replace(/-/g, "/"));
	return Number.isNaN(d.getTime()) ? null : d;
}

function pad(n: number) {
	return n < 10 ? "0" + n : String(n);
}

function clock(d: Date) {
	return pad(d.getHours()) + ":" + pad(d.getMinutes());
}

function startOfDay(d: Date) {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * 任务时间：ISO 时间转成「今天 / 明天 / M月D日」，原型里的自然语言原样保留。
 * 逾期和临期由服务端字段优先决定，其次按日期推导。
 */
export function formatDue(
	value: unknown,
	explicitKind?: DueKind | string
): { label: string; dueKind: DueKind } {
	if (value === null || value === undefined || value === "") {
		return { label: "", dueKind: (explicitKind as DueKind) || "" };
	}
	const d = toDate(value);
	if (!d) {
		return { label: String(value), dueKind: (explicitKind as DueKind) || "" };
	}
	const now = new Date();
	const diff = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
	const md = d.getMonth() + 1 + "月" + d.getDate() + "日";
	let label = md + " " + clock(d);
	if (diff === 0) label = "今天 " + clock(d);
	else if (diff === 1) label = "明天 " + clock(d);
	else if (diff > 1 && diff <= 7) label = md + " " + clock(d);
	else label = d.getFullYear() + "年" + md;

	let dueKind: DueKind = (explicitKind as DueKind) || "";
	if (!dueKind) {
		const inferred: DueKind = diff < 0 ? "overdue" : diff <= 1 ? "warn" : "";
		dueKind = inferred;
	}
	return { label, dueKind };
}

/**
 * 资讯时间：今天/昨天/周X HH:MM，再早 M月D日（跨年补年份）。
 * 解析失败原样返回，由调用方决定是否隐藏。
 */
export function formatNewsTime(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	const d = toDate(value);
	if (!d) return String(value);
	const hm = clock(d);
	const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
	if (diff === 0) return "今天 " + hm;
	if (diff === 1) return "昨天 " + hm;
	const wd = "日一二三四五六"[d.getDay()];
	if (diff >= 2 && diff <= 6) return "周" + wd + " " + hm;
	if (diff >= -6 && diff <= -2) return "上周" + wd + " " + hm;
	const md = d.getMonth() + 1 + "月" + d.getDate() + "日";
	return (d.getFullYear() === new Date().getFullYear() ? "" : d.getFullYear() + "年") + md + " " + hm;
}

/** 展示用完整时间；空值返回占位符。 */
export function formatDateTime(value: unknown, fallback = "—") {
	const d = toDate(value);
	if (!d) return fallback;
	return (
		d.getFullYear() +
		"-" +
		pad(d.getMonth() + 1) +
		"-" +
		pad(d.getDate()) +
		" " +
		clock(d)
	);
}

/** 是否早于当前时刻。 */
export function isExpired(value: unknown) {
	const d = toDate(value);
	return !!d && d.getTime() < Date.now();
}

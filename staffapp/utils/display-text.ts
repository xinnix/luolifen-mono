/**
 * 展示层文本兜底：清理后端文本里夹带的原始 id（微信 openid / 企微 external_userid /
 * 用户 uuid、cuid 等）。有名字时显示名字，没有名字时统一替换为「顾客」——
 * 绝不让 raw id 露出在员工端界面。
 */

/** 无名字时的兜底称呼 */
export const ANON_CUSTOMER_LABEL = "顾客";

/** 原始 id 形状（顺序：带前缀的最长形态优先，避免被短规则截断） */
const RAW_ID_PATTERN =
	/(?:wxid_[A-Za-z0-9_-]+|wx_[A-Za-z0-9_-]{3,}|\b(?:wm|wo)[A-Za-z0-9_-]{14,}\b|\bo[A-Za-z0-9_-]{27}\b|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\bc[a-z0-9]{24}\b)/gi;

/** 是否像一个原始 id（用于过滤「名字」本身就是 raw id 的脏数据） */
export function isRawIdLike(value: unknown): boolean {
	if (typeof value !== "string") return false;
	const trimmed = value.trim();
	if (!trimmed) return false;
	RAW_ID_PATTERN.lastIndex = 0;
	const matched = RAW_ID_PATTERN.test(trimmed);
	RAW_ID_PATTERN.lastIndex = 0;
	return matched && trimmed.replace(RAW_ID_PATTERN, "") === "";
}

function buildNameLookup(names?: Record<string, string> | null): Map<string, string> {
	const lookup = new Map<string, string>();
	if (!names || typeof names !== "object") return lookup;
	for (const [id, name] of Object.entries(names)) {
		const key = String(id || "").trim().toLowerCase();
		const label = String(name || "").trim();
		// 名字本身是 raw id 等同于无名字，不收录，走「顾客」兜底
		if (!key || !label || isRawIdLike(label)) continue;
		lookup.set(key, label);
	}
	return lookup;
}

/**
 * 清理文本中的原始 id：
 * - 命中 names（id → 名字）时替换为名字；
 * - 否则替换为「顾客」。
 * 非字符串/空值返回空串；没有命中时原样返回（仅压缩多余空白）。
 */
export function sanitizeDisplayText(
	input: unknown,
	names?: Record<string, string> | null
): string {
	if (input === null || input === undefined) return "";
	let out = typeof input === "string" ? input : String(input);
	if (!out) return "";
	const lookup = buildNameLookup(names);
	RAW_ID_PATTERN.lastIndex = 0;
	out = out.replace(RAW_ID_PATTERN, (token) => lookup.get(token.toLowerCase()) || ANON_CUSTOMER_LABEL);
	// 避免「顾客 wx_xxx」「顾客顾客」这类重复称呼
	out = out.replace(/(顾客)[\s、，,:：]*顾客/g, "$1");
	return out.replace(/[ \t]{2,}/g, " ").trim();
}

/**
 * 从原始响应里收集 id → 顾客名映射（兼容常见字段别名，最多下钻 4 层）。
 * 供 normalizeToday / normalizeTask 在命名文本前构建映射；只收非 raw id 的名字。
 */
export function collectCustomerNames(...sources: unknown[]): Record<string, string> {
	const names: Record<string, string> = {};
	const visited = new Set<object>();

	const idOf = (obj: Record<string, any>): string => {
		for (const key of ["userId", "customerId", "customerUserId", "contactId", "externalUserId", "external_userid"]) {
			const v = obj[key];
			if (typeof v === "string" && v.trim()) return v.trim();
			if (typeof v === "number" && Number.isFinite(v)) return String(v);
		}
		return "";
	};
	const nameOf = (obj: Record<string, any>): string => {
		for (const key of ["customerName", "customerNickname", "nickname", "userName", "userNickname"]) {
			const v = obj[key];
			if (typeof v === "string" && v.trim()) return v.trim();
		}
		return "";
	};

	const visit = (value: unknown, depth: number) => {
		if (!value || depth > 4) return;
		if (Array.isArray(value)) {
			for (const item of value) visit(item, depth + 1);
			return;
		}
		if (typeof value !== "object") return;
		const obj = value as Record<string, any>;
		if (visited.has(obj)) return;
		visited.add(obj);
		const id = idOf(obj);
		const name = nameOf(obj);
		if (id && name && !isRawIdLike(name)) names[id] = name;
		for (const key of Object.keys(obj)) {
			const child = obj[key];
			if (child && typeof child === "object") visit(child, depth + 1);
		}
	};

	for (const source of sources) visit(source, 0);
	return names;
}

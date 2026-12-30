import { outcomeLabel } from "./staff-view";

/**
 * 员工端任务详情纯逻辑（分类、按钮显隐、结果登记选项、去处理路由）。
 *
 * 契约为 meiliclub GET /api/staff/tasks/:id 的 StaffTaskDetail：
 * - category: CUSTOMER | GOODS | PERFORMANCE | GENERIC
 * - rows: { label, value }[]
 * - allowedActions: { complete, reschedule, urge, script, dial, chat }
 * - resultOptions: { value, label }[]
 *
 * 页面按 category 拆分模板，本文件集中放归一化与兜底，便于单测。
 */

export type TaskCategory = "CUSTOMER" | "GOODS" | "PERFORMANCE" | "GENERIC";

export interface TaskRow {
	label: string;
	value: string;
}

export interface TaskAllowedActions {
	complete: boolean;
	reschedule: boolean;
	urge: boolean;
	script: boolean;
	dial: boolean;
	chat: boolean;
}

export interface TaskResultOption {
	value: string;
	label: string;
}

const TASK_CATEGORIES: TaskCategory[] = ["CUSTOMER", "GOODS", "PERFORMANCE", "GENERIC"];

/** 货物单据/库存/异常类任务 kind（旧后端无 category 时的回退判定） */
const GOODS_KINDS = new Set([
	"receive",
	"receive_pending",
	"receive_auto_soon",
	"exception",
	"receipt_abnormal",
	"stock",
	"stock_warning",
	"audit",
	"stock_mixed_check",
	"return_escalation",
	"shipment_followup",
]);

/** 顾客跟进/回访类任务 kind（旧后端无 category 时的回退判定） */
const CUSTOMER_KINDS = new Set([
	"repurchase",
	"follow",
	"birthday",
	"after",
	"store_visit",
	"reception_prep",
	"aftersale_visit",
	"return_visit",
	"staff_follow_up",
	"new_customer_visit",
	"repurchase_remind",
	"skin_test_visit",
]);

const GOODS_ACTION_KEYS = new Set([
	"go_transfer",
	"go_exception",
	"go_return",
	"go_stock",
	"go_receive_list",
	"go_deliver_list",
	"receive",
	"transfer",
	"exception",
	"stock",
]);

const CUSTOMER_ACTION_KEYS = new Set(["go_reception", "go_customer"]);

/** 归一 category；非法/缺省返回 null（由调用方决定回退） */
export function normalizeTaskCategory(raw: unknown): TaskCategory | null {
	const key = String(raw ?? "")
		.trim()
		.toUpperCase();
	if (!key) return null;
	return (TASK_CATEGORIES as string[]).includes(key) ? (key as TaskCategory) : null;
}

export interface InferTaskCategoryInput {
	category?: unknown;
	kind?: unknown;
	taskType?: unknown;
	actionKey?: unknown;
	customerId?: unknown;
	hasRows?: boolean;
	hasScript?: boolean;
	hasPoints?: boolean;
}

/**
 * 解析任务分类：优先后端下发的 category；旧后端缺字段时按 kind/taskType/actionKey 等回退，
 * 避免页面因 category 缺失崩溃或全部落到 CUSTOMER。
 */
export function inferTaskCategory(input: InferTaskCategoryInput = {}): TaskCategory {
	const explicit = normalizeTaskCategory(input.category);
	if (explicit) return explicit;
	const kind = String(input.kind ?? "")
		.trim()
		.toLowerCase();
	const taskType = String(input.taskType ?? "")
		.trim()
		.toUpperCase();
	const actionKey = String(input.actionKey ?? "")
		.trim()
		.toLowerCase();
	if (
		taskType === "PERFORMANCE_DEADLINE" ||
		kind === "performance_deadline" ||
		actionKey === "go_performance" ||
		actionKey === "go_performance_register"
	) {
		return "PERFORMANCE";
	}
	if (GOODS_KINDS.has(kind) || GOODS_ACTION_KEYS.has(actionKey)) return "GOODS";
	if (
		CUSTOMER_KINDS.has(kind) ||
		CUSTOMER_ACTION_KEYS.has(actionKey) ||
		!!input.customerId ||
		!!input.hasScript ||
		!!input.hasPoints
	) {
		return "CUSTOMER";
	}
	if (input.hasRows) return "GOODS";
	return "GENERIC";
}

export interface AllowedActionsContext {
	category: TaskCategory;
	canUrge?: boolean;
	hasPhone?: boolean;
	hasExternalUserId?: boolean;
	isSelf?: boolean;
}

/** 缺省 allowedActions：按 category 推导，SELF 身份默认不显示改期/催办 */
export function defaultAllowedActions(ctx: AllowedActionsContext): TaskAllowedActions {
	const customer = ctx.category === "CUSTOMER";
	const notSelf = !ctx.isSelf;
	return {
		complete: true,
		reschedule: notSelf,
		urge: notSelf && !!ctx.canUrge,
		script: customer,
		dial: customer && !!ctx.hasPhone,
		chat: customer && !!ctx.hasExternalUserId,
	};
}

/** 归一 allowedActions：后端下发字段优先，缺失字段按 category 兜底 */
export function normalizeAllowedActions(
	raw: unknown,
	ctx: AllowedActionsContext
): TaskAllowedActions {
	const fallback = defaultAllowedActions(ctx);
	if (!raw || typeof raw !== "object") return fallback;
	const src = raw as Record<string, unknown>;
	const pick = (key: keyof TaskAllowedActions): boolean =>
		key in src ? src[key] === true : fallback[key];
	return {
		complete: pick("complete"),
		reschedule: pick("reschedule"),
		urge: pick("urge"),
		script: pick("script"),
		dial: pick("dial"),
		chat: pick("chat"),
	};
}

/** CUSTOMER 结果登记默认选项（契约） */
export const CUSTOMER_RESULT_OPTIONS: TaskResultOption[] = [
	{ value: "NOT_REACHED", label: "未接通" },
	{ value: "CONTACTED", label: "已联系" },
	{ value: "INTERESTED", label: "有意向" },
	{ value: "REPURCHASED", label: "已复购" },
];

/** 非 CUSTOMER 结果登记默认选项（契约） */
export const GENERIC_RESULT_OPTIONS: TaskResultOption[] = [
	{ value: "IN_PROGRESS", label: "进行中" },
	{ value: "COMPLETED", label: "已完成" },
	{ value: "CANCELLED", label: "已取消" },
];

export function defaultResultOptions(category: TaskCategory): TaskResultOption[] {
	const src = category === "CUSTOMER" ? CUSTOMER_RESULT_OPTIONS : GENERIC_RESULT_OPTIONS;
	return src.map((item) => ({ ...item }));
}

/** 归一 resultOptions：兼容 {value,label} 数组；缺失/空时按 category 回退默认项 */
export function normalizeResultOptions(raw: unknown, category: TaskCategory): TaskResultOption[] {
	const list: TaskResultOption[] = [];
	if (Array.isArray(raw)) {
		for (const item of raw) {
			if (!item || typeof item !== "object") continue;
			const src = item as Record<string, unknown>;
			const value = String(src.value ?? "").trim();
			const label = String(src.label ?? value).trim();
			if (!value || !label) continue;
			if (list.some((opt) => opt.value === value)) continue;
			list.push({ value, label });
		}
	}
	return list.length ? list : defaultResultOptions(category);
}

/** 归一 rows：兼容 {label,value} 对象、[label,value] 元组与 map 对象 */
export function normalizeTaskRows(raw: unknown): TaskRow[] {
	if (Array.isArray(raw)) {
		const rows: TaskRow[] = [];
		for (const item of raw) {
			if (Array.isArray(item)) {
				const label = String(item[0] ?? "").trim();
				const value = String(item[1] ?? "").trim();
				if (label || value) rows.push({ label, value });
				continue;
			}
			if (!item || typeof item !== "object") continue;
			const src = item as Record<string, any>;
			const label = String(src.label ?? src.key ?? src.name ?? src.k ?? "").trim();
			const value = String(src.value ?? src.v ?? src.text ?? "").trim();
			if (label || value) rows.push({ label, value });
		}
		return rows;
	}
	if (raw && typeof raw === "object") {
		return Object.entries(raw as Record<string, unknown>)
			.map(([label, value]) => ({
				label,
				value: value === undefined || value === null ? "" : String(value).trim(),
			}))
			.filter((row) => row.label || row.value);
	}
	return [];
}

/** payload 关键字段中文名（rows 缺失时的兜底明细） */
const PAYLOAD_ROW_LABELS: Record<string, string> = {
	productName: "商品",
	codeValue: "登记码",
	expiryDate: "到期日",
	orderNo: "单据号",
	transferOrderNumber: "流转单号",
	batchNo: "批次",
	quantity: "数量",
	spec: "规格",
	storeName: "门店",
	customerName: "顾客",
	remark: "备注",
	note: "说明",
};

/** 无 rows 时从 payload 里挑有值的关键字段拼明细 */
export function payloadFallbackRows(payload: unknown): TaskRow[] {
	if (!payload || typeof payload !== "object") return [];
	const src = payload as Record<string, unknown>;
	const rows: TaskRow[] = [];
	for (const [key, label] of Object.entries(PAYLOAD_ROW_LABELS)) {
		const value = src[key];
		if (value === undefined || value === null || value === "") continue;
		if (typeof value === "object") continue;
		const text = String(value).trim();
		if (!text) continue;
		rows.push({ label, value: text });
	}
	return rows;
}

/** 掩码手机号（演示/兜底展示用；真号只从 mallStaffCustomerPhone 取） */
export function maskPhone(phone: unknown): string {
	const raw = String(phone ?? "").trim();
	if (!raw) return "";
	if (raw.includes("*")) return raw;
	const digits = raw.replace(/\s+/g, "");
	if (digits.length < 7) return raw;
	return `${digits.slice(0, 3)} **** ${digits.slice(-4)}`;
}

/** 去处理/去登记路由（契约 actionKey 为小写语义键，同时兼容旧大写形态） */
const ACTION_ROUTE_MAP: Record<
	string,
	{ path: string; needsCustomer?: boolean; needsCode?: boolean }
> = {
	go_transfer: { path: "/pages/transfer/inBoundList" },
	go_receive_list: { path: "/pages/transfer/inBoundList" },
	go_exception: { path: "/pages/transfer/returnList" },
	go_return: { path: "/pages/transfer/returnList" },
	go_deliver_list: { path: "/pages/transfer/outBoundList" },
	go_stock: { path: "/pages/datapanel/index" },
	go_reception: { path: "/pages/customer/detail", needsCustomer: true },
	go_customer: { path: "/pages/customer/detail", needsCustomer: true },
	go_performance: { path: "/pages/performance/register", needsCode: true },
	go_performance_register: { path: "/pages/performance/register", needsCode: true },
	// 旧版大写白名单兼容
	receive: { path: "/pages/transfer/inBoundList" },
	transfer: { path: "/pages/transfer/outBoundList" },
	exception: { path: "/pages/transfer/returnList" },
	stock: { path: "/pages/datapanel/index" },
	store_visit: { path: "/pages/tools/store-visit" },
	performance: { path: "/pages/performance/register", needsCode: true },
};

export interface TaskActionRouteContext {
	customerId?: string;
	codeValue?: string;
	taskType?: string;
}

/** 业绩登记页地址（有 codeValue 时带 code 预填） */
export function performanceRegisterPath(codeValue?: string): string {
	const code = String(codeValue ?? "").trim();
	return code ? `/pages/performance/register?code=${encodeURIComponent(code)}` : "/pages/performance/register";
}

/** 解析 actionKey → 页面路径；无法映射返回空串（页面 toast 兜底） */
export function resolveTaskActionPath(
	actionKey: unknown,
	ctx: TaskActionRouteContext = {}
): string {
	const rawKey = String(actionKey ?? "").trim();
	const key = rawKey.toLowerCase();
	// 存量业绩登记到期任务 actionKey 可能仍是 go_customer，按 taskType 兜底
	if (String(ctx.taskType ?? "").trim().toUpperCase() === "PERFORMANCE_DEADLINE") {
		return performanceRegisterPath(ctx.codeValue);
	}
	const hit = ACTION_ROUTE_MAP[key];
	if (!hit) return "";
	if (hit.needsCustomer) {
		const id = String(ctx.customerId ?? "").trim();
		if (!id) return "";
		return `${hit.path}?id=${encodeURIComponent(id)}`;
	}
	if (hit.needsCode) return performanceRegisterPath(ctx.codeValue);
	return hit.path;
}

/** 顾客详情页地址（带顾客 id；无 id 返回空串） */
export function customerDetailPath(customerId: unknown): string {
	const id = String(customerId ?? "").trim();
	return id ? `/pages/customer/detail?id=${encodeURIComponent(id)}` : "";
}

/** 任务状态是否终态（已完成/已取消/已关闭/已过期） */
export function isTaskTerminal(status: unknown): boolean {
	const key = String(status ?? "")
		.trim()
		.toUpperCase();
	return key === "DONE" || key === "DISMISSED" || key === "CLOSED" || key === "EXPIRED";
}

/**
 * 非 CUSTOMER 任务结果是否已处理（已完成/已取消）：
 * 这类任务应展示已处理态并隐藏/禁用结果登记按钮；进行中则保持待办可再改。
 */
export function isResultProcessed(category: TaskCategory, outcome: unknown, status: unknown): boolean {
	if (category === "CUSTOMER") return false;
	const out = String(outcome ?? "")
		.trim()
		.toUpperCase();
	if (out === "COMPLETED" || out === "CANCELLED") return true;
	return isTaskTerminal(status);
}

/** 提交结果后的本地 status/outcome 预期（与服务端状态机对齐，便于即时展示） */
export function statusAfterResult(
	category: TaskCategory,
	value: string
): { status: string; outcome: string } {
	const v = String(value ?? "")
		.trim()
		.toUpperCase();
	if (category === "CUSTOMER") {
		return { status: "DONE", outcome: v };
	}
	if (v === "IN_PROGRESS") return { status: "PENDING", outcome: v };
	if (v === "COMPLETED") return { status: "DONE", outcome: v };
	if (v === "CANCELLED") return { status: "DISMISSED", outcome: v };
	return { status: "DONE", outcome: v };
}

/** 结果枚举 → 展示标签（优先 resultOptions 映射，其次内置中文映射，最后原样） */
export function resultLabelOf(
	category: TaskCategory,
	value: unknown,
	options?: TaskResultOption[]
): string {
	const raw = String(value ?? "").trim();
	if (!raw) return "";
	const hit = (options || []).find((opt) => opt.value === raw);
	if (hit) return hit.label;
	const defaults = category === "CUSTOMER" ? CUSTOMER_RESULT_OPTIONS : GENERIC_RESULT_OPTIONS;
	const builtin = defaults.find((opt) => opt.value === raw);
	if (builtin) return builtin.label;
	if (category === "CUSTOMER") {
		const mapped = outcomeLabel(raw);
		if (mapped) return mapped;
	}
	return raw;
}

/** 任务详情页进度/状态文案：按实际 status 与 outcome 展示 */
export function taskOutcomeSummary(
	category: TaskCategory,
	status: unknown,
	outcome: unknown,
	options?: TaskResultOption[]
): string {
	const outcomeText = resultLabelOf(category, outcome, options);
	if (outcomeText) return outcomeText;
	const key = String(status ?? "")
		.trim()
		.toUpperCase();
	if (key === "DONE") return "已完成";
	if (key === "DISMISSED") return "已取消";
	if (key === "CLOSED") return "已关闭";
	if (key === "EXPIRED") return "已过期";
	return "";
}

/** 话术接口请求体：shift=true 表示换一版 */
export function buildTaskScriptBody(opts?: { shift?: boolean }): { shift: boolean } {
	return { shift: !!opts?.shift };
}

/** 按 active 选当前应展示的话术（契约：script 恒主版、alt 恒备版） */
export function resolveActiveScript(res: {
	script?: unknown;
	alt?: unknown;
	active?: unknown;
}): string {
	const main = String(res?.script ?? "");
	const alt = String(res?.alt ?? "");
	const active = String(res?.active ?? "")
		.trim()
		.toLowerCase();
	return active === "alt" ? alt || main : main || alt;
}

/**
 * 任务详情初始话术：payload.suggestActive === "alt" 且 suggestAlt 非空取备版，
 * 否则取主版 suggestText（旧缓存无 suggestActive 走主版）。
 */
export function resolveInitialScript(payload: unknown): string {
	if (!payload || typeof payload !== "object") return "";
	const src = payload as Record<string, unknown>;
	const active = String(src.suggestActive ?? "")
		.trim()
		.toLowerCase();
	const main = String(src.suggestText ?? "").trim();
	const alt = String(src.suggestAlt ?? "").trim();
	if (active === "alt" && alt) return alt;
	return main;
}

/** 任务详情初始话术取数：payload 激活版本优先，缺省回退顶层 script 等旧字段 */
export function resolveTaskDetailScript(input: {
	payload?: unknown;
	script?: unknown;
	suggestedScript?: unknown;
	scriptText?: unknown;
}): string {
	const candidates = [
		resolveInitialScript(input.payload),
		input.script,
		input.suggestedScript,
		input.scriptText,
	];
	for (const value of candidates) {
		if (value === undefined || value === null) continue;
		const text = String(value);
		if (text) return text;
	}
	return "";
}

export interface TaskScriptResult {
	script: string;
	alt: string;
	active: "main" | "alt";
	cached: boolean;
	degraded: boolean;
}

/** 归一 POST /api/staff/tasks/:id/script 响应 */
export function normalizeTaskScriptResult(raw: any): TaskScriptResult {
	const data = raw && typeof raw === "object" ? raw : {};
	const active = String(data.active ?? "").trim().toLowerCase() === "alt" ? "alt" : "main";
	const script = String(data.script ?? data.scriptText ?? data.text ?? "");
	const alt = String(data.alt ?? data.scriptAlt ?? data.alternativeScript ?? "");
	return {
		script,
		alt,
		active,
		cached: data.cached === true,
		degraded: data.degraded === true,
	};
}

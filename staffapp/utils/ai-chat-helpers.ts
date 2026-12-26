import { resolveStaffForma, type StaffForma } from "/@/utils/staff-roles";
import {
	experience,
	getExperienceChatChips,
	getExperiencePersona,
	type ExperienceRoleKey,
} from "/@/mock/experience/state";

/**
 * 小芬对话助手纯辅助工具（角色配置、动作白名单、轻量 Markdown 解析、会话时间分组、路由隐藏判断）。
 * 保持纯函数与零 DOM/平台耦合，便于在 Pinia Store、组件与 Vitest 单测中直接复用。
 */

export type AiRoleKey = "hq" | "dealer" | "guide" | "manager" | "expert" | "default";

export interface AiRoleConfig {
	key: AiRoleKey;
	/** 顶部胶囊展示的角色视角标签 */
	roleBadge: string;
	/** 空态欢迎副标题/问候语 */
	greeting: string;
	/** 空态 3 条推荐提问（发出第一条消息即收起） */
	suggestions: string[];
}

export interface AiStaffIdentityLike {
	scope?: string | null;
	identities?: unknown;
	dealerId?: number | null;
	isStore?: number | null;
}

const ROLE_CONFIGS: Record<AiRoleKey, AiRoleConfig> = {
	hq: {
		key: "hq",
		roleBadge: "总部视角",
		greeting: "全国门店经营、重点待改善清单和辖区流转情况，随时问我。",
		suggestions: [
			"今天全国大盘怎么样？",
			"哪些门店需要重点关注？",
			"帮我看看最近的在途单",
		],
	},
	dealer: {
		key: "dealer",
		roleBadge: "经销商视角",
		greeting: "辖区门店健康、在途流转单和库存预警，直接问我就行。",
		suggestions: [
			"辖区哪些门店的货快没了？",
			"帮我看看最近的在途单",
			"辖区哪家店最需要关注？",
		],
	},
	guide: {
		key: "guide",
		roleBadge: "美导视角",
		greeting: "今日巡店安排、业绩登记和顾客跟进要点，都可以问我。",
		suggestions: [
			"我今天该跟进哪些顾客？",
			"我这个月登记了多少业绩？",
			"最近有哪些待办任务？",
		],
	},
	manager: {
		key: "manager",
		roleBadge: "店长视角",
		greeting: "店里任务进度、门店健康和库存收发货，问我就行。",
		suggestions: [
			"店里哪些货快没了？",
			"今天店里有哪些待办任务？",
			"最近有哪些待收货？",
		],
	},
	expert: {
		key: "expert",
		roleBadge: "美容师视角",
		greeting: "今天先回访哪位顾客、话术怎么聊、积分怎么查，问我就行。",
		suggestions: [
			"我今天先回访谁？",
			"我的销售积分有多少？",
			"帮我准备一段老客回访话术",
		],
	},
	default: {
		key: "default",
		roleBadge: "员工助手",
		greeting: "查任务、看门店、问库存收发货，随时告诉我。",
		suggestions: [
			"今天有哪些待办任务？",
			"帮我看看最近的在途单",
			"最近有哪些待收货？",
		],
	},
};

function mapFormaToRoleKey(forma: StaffForma, identity?: AiStaffIdentityLike | null): AiRoleKey {
	if (forma === "beautician") return "expert";
	if (forma === "trainer") return "guide";
	if (forma === "manager") return "manager";
	if (forma === "owner") return "dealer";

	const scope = String(identity?.scope || "").toUpperCase();
	if (scope === "HQ" || identity?.dealerId === 1) return "hq";
	if (scope === "STORE" || identity?.isStore === 1) return "manager";
	if (scope === "DEALER") return "dealer";
	return "default";
}

/**
 * 解析当前小芬角色配置：
 * - 体验模式：精确对应 5 个体验角色人设与预设推荐问
 * - 产线模式：接入 resolveStaffForma(scope × identities)，准确区分总部/经销商/美导/店长/美容师
 */
export function resolveAiRoleConfig(
	identity?: AiStaffIdentityLike | null,
	expOverride?: { active: boolean; role: ExperienceRoleKey | "" }
): AiRoleConfig {
	const expActive = expOverride ? expOverride.active : experience.active;
	const expRole = expOverride ? expOverride.role : experience.role;

	if (expActive && expRole) {
		const persona = getExperiencePersona(expRole);
		if (persona) {
			const base = ROLE_CONFIGS[persona.key] || ROLE_CONFIGS.default;
			const expChips = getExperienceChatChips();
			return {
				key: persona.key,
				roleBadge: `${persona.roleLabel} · 体验`,
				greeting: `我是小芬，当前处于${persona.roleLabel}（${persona.name}）体验视角。${base.greeting}`,
				suggestions: expChips.length ? expChips.slice(0, 3) : base.suggestions,
			};
		}
	}

	const forma = resolveStaffForma(identity);
	const key = mapFormaToRoleKey(forma, identity);
	return ROLE_CONFIGS[key];
}

/** 产线动作跳转白名单（对齐后端语义键；未知 key 静默忽略） */
export const ACTION_PATHS: Record<string, string> = {
	go_receive_list: "/pages/transfer/inBoundList",
	go_deliver_list: "/pages/transfer/outBoundList",
	go_store_health: "/pages/store/health",
	go_tasks: "/pages/index/tasks",
	go_customers: "/pages/customer/list",
	go_performance_register: "/pages/performance/register",
};

/** 体验模式动作跳转白名单（在产线键之上补充演示 fixtures 键） */
export const EXP_ACTION_PATHS: Record<string, string> = {
	...ACTION_PATHS,
	go_task_list: "/pages/index/tasks",
	go_customer_list: "/pages/customer/list",
	go_guide_list: "/pages/guide/list",
	go_performance: "/pages/performance/register",
	go_points: "/pages/points/index",
	go_customer_wyy: "/pages/customer/detail?id=wyy",
};

export function resolveAiActionPath(key: string, isExperience = false): string | null {
	if (!key) return null;
	const map = isExperience ? EXP_ACTION_PATHS : ACTION_PATHS;
	return map[key] || null;
}

/** 自动隐藏全局悬浮球的页面路径 */
const HIDDEN_FAB_ROUTES = new Set([
	"/pages/user/login",
	"/pages/experience/index",
	"/pages/ai/chat",
	"/pages/user/captcha",
	"/pages/user/noPerm",
]);

export function normalizeRoutePath(path?: string | null): string {
	if (!path) return "";
	const clean = String(path).split("?")[0].trim();
	if (!clean) return "";
	return clean.startsWith("/") ? clean : `/${clean}`;
}

export function isAiFabHiddenRoute(path?: string | null): boolean {
	const normalized = normalizeRoutePath(path);
	if (!normalized) return false;
	return HIDDEN_FAB_ROUTES.has(normalized);
}

/** 根据首条用户消息生成会话标题（最多 18 字） */
export function buildSessionTitle(firstUserMessage: string): string {
	const cleaned = String(firstUserMessage || "")
		.replace(/\s+/g, " ")
		.trim();
	if (!cleaned) return "新对话";
	return cleaned.length > 18 ? `${cleaned.slice(0, 18)}…` : cleaned;
}

/** 历史会话按「今天 / 近 7 天 / 更早」分组 */
export interface SessionGroup<T extends { updatedAt: number }> {
	label: "今天" | "近 7 天" | "更早";
	items: T[];
}

export function groupSessionsByTime<T extends { updatedAt: number }>(
	sessions: T[],
	now = Date.now()
): SessionGroup<T>[] {
	const d = new Date(now);
	const startOfToday = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const startOf7Days = startOfToday - 6 * 24 * 60 * 60 * 1000;

	const today: T[] = [];
	const recent: T[] = [];
	const earlier: T[] = [];

	const sorted = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
	for (const s of sorted) {
		if (s.updatedAt >= startOfToday) {
			today.push(s);
		} else if (s.updatedAt >= startOf7Days) {
			recent.push(s);
		} else {
			earlier.push(s);
		}
	}

	const groups: SessionGroup<T>[] = [];
	if (today.length) groups.push({ label: "今天", items: today });
	if (recent.length) groups.push({ label: "近 7 天", items: recent });
	if (earlier.length) groups.push({ label: "更早", items: earlier });
	return groups;
}

// ============================================
// 轻量 Markdown 解析器（支持加粗、行内代码、无序/有序列表、标题、分段换行）
// 输出纯数据结构，小程序流式增量渲染不卡顿不闪烁
// ============================================

export interface MdInlineSpan {
	type: "text" | "bold" | "code";
	text: string;
}

export interface MdBlock {
	type: "heading" | "paragraph" | "ul" | "ol";
	marker?: string;
	spans: MdInlineSpan[];
}

/** 解析行内 **bold** 与 `code` */
export function parseInlineMarkdown(line: string): MdInlineSpan[] {
	const spans: MdInlineSpan[] = [];
	const re = /(\*\*([^*]+)\*\*|`([^`]+)`)/g;
	let lastIndex = 0;
	let match: RegExpExecArray | null;

	while ((match = re.exec(line)) !== null) {
		if (match.index > lastIndex) {
			spans.push({ type: "text", text: line.slice(lastIndex, match.index) });
		}
		if (match[2] !== undefined) {
			spans.push({ type: "bold", text: match[2] });
		} else if (match[3] !== undefined) {
			spans.push({ type: "code", text: match[3] });
		}
		lastIndex = re.lastIndex;
	}

	if (lastIndex < line.length) {
		spans.push({ type: "text", text: line.slice(lastIndex) });
	}
	if (!spans.length) {
		spans.push({ type: "text", text: "" });
	}
	return spans;
}

/** 将文本按行解析为轻量 Markdown 块列表 */
export function parseLightMarkdown(raw: string): MdBlock[] {
	if (!raw) return [];
	const lines = String(raw).replace(/\r\n/g, "\n").split("\n");
	const blocks: MdBlock[] = [];

	for (const rawLine of lines) {
		const trimmed = rawLine.trim();
		if (!trimmed) continue;

		const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
		if (headingMatch) {
			blocks.push({
				type: "heading",
				spans: parseInlineMarkdown(headingMatch[1]),
			});
			continue;
		}

		const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
		if (ulMatch) {
			blocks.push({
				type: "ul",
				marker: "•",
				spans: parseInlineMarkdown(ulMatch[1]),
			});
			continue;
		}

		const olMatch = trimmed.match(/^(\d+[.)、])\s*(.+)$/);
		if (olMatch) {
			blocks.push({
				type: "ol",
				marker: olMatch[1],
				spans: parseInlineMarkdown(olMatch[2]),
			});
			continue;
		}

		blocks.push({
			type: "paragraph",
			spans: parseInlineMarkdown(trimmed),
		});
	}

	return blocks;
}

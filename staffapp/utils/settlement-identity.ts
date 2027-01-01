import { mapScopeLabel, resolveFormaRoleLabel, resolveStaffForma } from "./staff-roles";

/**
 * 分账推送链接身份契约（meiliclub 同步上线）：
 * pages/settlement/detail?id=<ledgerId>&as=DEALER|STORE|BEAUTICIAN
 *
 * 纯函数工具：角色解析 / 当前身份匹配 / 目标身份筛选 / 引导文案。
 */

export type SettlementRoleAs = "DEALER" | "STORE" | "BEAUTICIAN";

/** as 取值 → 中文角色名（与商城分账 viewerRole、员工端身份卡同口径） */
export const SETTLEMENT_ROLE_LABELS: Record<SettlementRoleAs, string> = {
	DEALER: "经销商负责人",
	STORE: "门店店长",
	BEAUTICIAN: "美容师",
};

/** 解析推送链接里的 as 参数：大小写/空白容错，只认 DEALER|STORE|BEAUTICIAN，非法返回 null */
export function parseRoleAs(raw: unknown): SettlementRoleAs | null {
	const key = String(raw ?? "").trim().toUpperCase();
	if (key === "DEALER" || key === "STORE" || key === "BEAUTICIAN") {
		return key;
	}
	return null;
}

/** as → 中文角色名；非法返回空串 */
export function settlementRoleAsLabel(as: SettlementRoleAs | string | null | undefined): string {
	const parsed = parseRoleAs(as);
	return parsed ? SETTLEMENT_ROLE_LABELS[parsed] : "";
}

/** 商城会话员工身份最小形态（MallSession.staff） */
export interface StaffIdentityLike {
	scope?: string | null;
	identities?: unknown;
}

/** 当前身份中文名（由会话 scope × identities 推导，未知回落 scope 中文 / 员工） */
export function resolveCurrentIdentityLabel(staff?: StaffIdentityLike | null): string {
	if (!staff) return "";
	const formaLabel = resolveFormaRoleLabel(resolveStaffForma(staff));
	if (formaLabel) return formaLabel;
	return mapScopeLabel(staff.scope) || "员工";
}

/**
 * 当前登录身份是否匹配推送要求的角色：
 * - DEALER ⇔ scope === 'DEALER'
 * - STORE ⇔ scope === 'STORE'
 * - BEAUTICIAN ⇔ scope === 'SELF' 且 identities 含 'expert'
 */
export function matchesCurrentIdentity(
	as: SettlementRoleAs | string | null | undefined,
	staff?: StaffIdentityLike | null
): boolean {
	const role = parseRoleAs(as);
	if (!role || !staff) return false;
	const scope = String(staff.scope || "").trim().toUpperCase();
	if (role === "DEALER") return scope === "DEALER";
	if (role === "STORE") return scope === "STORE";
	// BEAUTICIAN：SELF 且 identities 含 expert（guide 优先的会话下发 guide+expert 时也算美容师？
	// 口径按契约：identities 含 expert 即匹配；仅 guide 不匹配）
	const identities = Array.isArray(staff.identities)
		? staff.identities.map((x) => String(x).trim().toLowerCase())
		: [];
	return scope === "SELF" && identities.includes("expert");
}

/** 身份列表项最小形态（GET /app/staff/identity/list 返回 list 元素） */
export interface IdentityListItemLike {
	staffId?: number;
	name?: string;
	roleLabel?: string;
	scopeType?: string;
	orgName?: string;
	isCurrent?: boolean;
}

/** scopeType → 分账角色 as（美导 SELF_GUID 不匹配这三个角色） */
export function scopeTypeToRoleAs(scopeType: unknown): SettlementRoleAs | null {
	const key = String(scopeType ?? "").trim().toUpperCase();
	if (key === "SELF_EXPERT") return "BEAUTICIAN";
	if (key === "STORE") return "STORE";
	if (key === "DEALER") return "DEALER";
	return null;
}

/** 从身份列表里找匹配目标角色的身份（优先非当前身份；找不到返回 null） */
export function resolveTargetIdentity<T extends IdentityListItemLike>(
	list: T[] | null | undefined,
	as: SettlementRoleAs | string | null | undefined
): T | null {
	const role = parseRoleAs(as);
	if (!role || !Array.isArray(list)) return null;
	const matched = list.filter((item) => item && scopeTypeToRoleAs(item.scopeType) === role);
	return matched.find((item) => !item.isCurrent) || matched[0] || null;
}

export interface IdentityMismatchPrompt {
	/** 目标角色中文名 */
	targetLabel: string;
	/** 当前角色中文名 */
	currentLabel: string;
	/** 引导态正文 */
	message: string;
	/** 主按钮文案 */
	switchText: string;
	/** 次按钮文案 */
	continueText: string;
}

/**
 * 推送落地引导文案（as 角色与当前身份不匹配时展示）
 */
export function buildIdentityMismatchPrompt(
	as: SettlementRoleAs | string | null | undefined,
	staff?: StaffIdentityLike | null
): IdentityMismatchPrompt | null {
	const role = parseRoleAs(as);
	if (!role) return null;
	const targetLabel = SETTLEMENT_ROLE_LABELS[role];
	const currentLabel = resolveCurrentIdentityLabel(staff) || "员工";
	return {
		targetLabel,
		currentLabel,
		message: `这条消息属于你的『${targetLabel}』身份，当前正以〈${currentLabel}〉身份查看`,
		switchText: `切换为${targetLabel}并查看`,
		continueText: "继续以当前身份查看",
	};
}

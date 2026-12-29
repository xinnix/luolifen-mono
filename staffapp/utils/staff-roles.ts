/**
 * 角色键 → 中文显示名映射（单一来源，展示层专用）
 *
 * 后端口径：user.info.admin.roleName = base_sys_role 的 `label || name` 逗号拼接
 * （server base/service/sys/user.ts person()），签票 roles[] 与商城会话同口径。
 * label 列在两处自动建角色里语义相反：
 * - 种子与建店/建经销商自动分配：label 存机器键（admin / dealer_op / store_manager）
 * - 员工端自动供给（staff/service/provision.ts）：label 存中文（美导 / 美容师）
 * 演示库手工建的角色 label 是机器键，首页会把 dealer_op 等英文原样显示。
 * 因此按机器键统一映射；已是中文或未知键原样返回，保证不白屏、不 undefined。
 *
 * 角色键全集（代码常量 + base/db.json 种子 + docs/product/员工端角色任务与数据设计.md §二）：
 * - admin         超管（种子中文名「超管」，展示取中性「管理员」）
 * - dealer_op     经销商负责人（建经销商自动分配，dealer/service/dealer.ts）
 * - store_manager 门店店长（建店自动分配）
 * - self_guide    美导（provision.ts 自动供给）
 * - self_expert   美容师（provision.ts 自动供给）
 * - dealer_keeper 经销商库管（产品文档规划标签，暂未落地，预置兜底）
 */

/** 角色形态（与 meiliclub resolveForma 同规则的客户端镜像；null = 形态未知/总部） */
export type StaffForma = "beautician" | "trainer" | "manager" | "owner" | null;

/**
 * 由会话身份（scope × identities）推导角色形态：
 * 只用 scope + identities，不解析中文角色标签；guide 优先于 expert（与 mono 范围解析一致）。
 * 推导不出（会话缺失 / identities 缺省 / 新形态）一律返回 null，调用方按「形态未知」处理。
 */
export function resolveStaffForma(
	staff?: { scope?: string | null; identities?: unknown } | null
): StaffForma {
	if (!staff || !staff.scope) return null;
	const scope = String(staff.scope).toUpperCase();
	const identities = Array.isArray(staff.identities)
		? staff.identities.map((x) => String(x))
		: [];
	if (scope === "SELF") {
		if (identities.includes("guide")) return "trainer";
		if (identities.includes("expert")) return "beautician";
		return null;
	}
	if (scope === "STORE") return "manager";
	if (scope === "DEALER") return "owner";
	return null;
}

/** 角色形态 → 中文显示名（与 resolveStaffForma 同口径，首页身份卡徽标用） */
export function resolveFormaRoleLabel(forma: StaffForma): string {
	switch (forma) {
		case "beautician":
			return "美容师";
		case "trainer":
			return "美导";
		case "manager":
			return "门店店长";
		case "owner":
			return "经销商负责人";
		default:
			return "";
	}
}

/** 机器角色键 → 中文显示名 */
export const ROLE_LABELS: Record<string, string> = {
	admin: "管理员",
	dealer_op: "经销商负责人",
	store_manager: "门店店长",
	self_guide: "美导",
	self_expert: "美容师",
	dealer_keeper: "经销商库管",
};

/** 数据范围 scope → 中文（签票 scopeTypeMap 与商城会话 staff.scope） */
export const SCOPE_LABELS: Record<string, string> = {
	HQ: "总部",
	DEALER: "经销商",
	STORE: "门店",
	SELF: "美容师 / 美导",
	SELF_GUID: "美导",
	SELF_EXPERT: "美容师",
};

/**
 * 角色串 → 中文显示串。
 * 入参是后端逗号拼接的 roleName（机器键与中文可能混排）：
 * 逐段映射，已知键译中文，未知段原样保留，空段丢弃；
 * 空入参返回空串，由调用方落到各自的兜底文案。
 */
export function mapRoleLabel(raw?: string | null): string {
	if (!raw) {
		return "";
	}
	const parts = String(raw)
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
	if (!parts.length) {
		return "";
	}
	return parts.map((s) => ROLE_LABELS[s] || s).join("、");
}

/** scope 键 → 中文；未知键原样返回，空入参返回空串 */
export function mapScopeLabel(raw?: string | null): string {
	const key = String(raw || "").trim();
	return key ? SCOPE_LABELS[key.toUpperCase()] || key : "";
}

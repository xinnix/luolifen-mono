/**
 * 统一身份 P1（员工端）纯工具：
 * 登录响应里的身份列表判定（单身份直进 / 多身份去选身份页 / 强改密先去改密页）、
 * 选身份后签票入参（identityId 优先，legacy 回落 staffId）、改密初始旧密码提示。
 */

export interface StaffIdentityItem {
	/** 员工账号 id（staff_staff.id） */
	staffId: number;
	/** 关联管理员账号 id */
	adminId?: number;
	/** 展示姓名 */
	name?: string;
	/** 角色中文标签 */
	roleLabel?: string;
	/** 角色范围类型 */
	scopeType?: string;
	/** 所属组织/门店名 */
	orgName?: string;
	/** 是否当前身份 */
	isCurrent?: boolean;
	/** 业务身份 id（base_user_identity.id）；legacy 行为 null/缺失 */
	identityId?: number | null;
	/** 业务身份类型（HQ/DEALER/STORE/GUIDE/EXPERT）；legacy 行为 null/缺失 */
	identityType?: string | null;
	/** 身份展示名（label 优先，缺失回落 roleLabel） */
	label?: string;
}

export interface LoginFlowResult {
	mustChangePassword?: boolean;
	identityId?: number | null;
	identities?: unknown;
	phone?: string;
}

/** 身份展示名：label 优先，其次 roleLabel，兜底「员工」 */
export function identityLabel(item?: Partial<StaffIdentityItem> | null): string {
	if (!item) {
		return "员工";
	}
	return String(item.label || item.roleLabel || "员工");
}

/** 身份唯一键：业务身份用 identityId，legacy 用 staffId */
export function identityKey(item?: Partial<StaffIdentityItem> | null): string {
	if (!item) {
		return "";
	}
	const identityId = Number(item.identityId);
	if (Number.isFinite(identityId) && identityId > 0) {
		return `id:${identityId}`;
	}
	return `staff:${Number(item.staffId) || 0}`;
}

/** 过滤并规范化登录响应附带的 identities（兼容旧 server 无字段） */
export function normalizeLoginIdentities(res?: LoginFlowResult | null): StaffIdentityItem[] {
	const raw = res?.identities;
	if (!Array.isArray(raw)) {
		return [];
	}
	return raw.filter((item: any) => {
		if (!item || typeof item !== "object") {
			return false;
		}
		const staffId = Number(item.staffId);
		const identityId = Number(item.identityId);
		return (
			(Number.isFinite(staffId) && staffId > 0) ||
			(Number.isFinite(identityId) && identityId > 0)
		);
	}) as StaffIdentityItem[];
}

/**
 * 登录后是否需要进入选身份页：
 * - 强改密优先（先改密，再决定选身份）；
 * - 多身份且登录 token 未自动选中（identityId 为空）→ 需要选择；
 * - 单身份（后端已写入 token identityId）、legacy（identities 为空）、旧 server 无字段 → 不需要。
 */
export function needsIdentitySelection(res?: LoginFlowResult | null): boolean {
	if (res?.mustChangePassword) {
		return false;
	}
	const list = normalizeLoginIdentities(res);
	if (list.length <= 1) {
		return false;
	}
	const current = Number(res?.identityId);
	return !(Number.isFinite(current) && current > 0);
}

/** 改密成功后按身份列表判定是否需要选身份（token 尚未选中且多身份） */
export function needsSelectionAfterLogin(
	identities: StaffIdentityItem[],
	currentIdentityId?: number | string | null
): boolean {
	const list = Array.isArray(identities) ? identities : [];
	if (list.length <= 1) {
		return false;
	}
	const current = Number(currentIdentityId);
	return !(Number.isFinite(current) && current > 0);
}

/** 选身份签票入参：业务身份传 identityId，legacy 回落 staffId */
export function ticketTargetForIdentity(
	item?: Partial<StaffIdentityItem> | null
): { identityId: number } | { staffId: number } {
	const identityId = Number(item?.identityId);
	if (Number.isFinite(identityId) && identityId > 0) {
		return { identityId };
	}
	return { staffId: Number(item?.staffId) || 0 };
}

/** 强制改密页初始旧密码：手机号后六位（非手机号返回空串） */
export function defaultOldPassword(phone?: string | null): string {
	const digits = String(phone || "").replace(/\D/g, "");
	return digits.length >= 6 ? digits.slice(-6) : "";
}

/** 旧密码输入提示（初始密码为手机号后六位，仅作提示不强制） */
export function changePasswordTip(phone?: string | null): string {
	const hint = defaultOldPassword(phone);
	return hint ? `初始密码为手机号后六位（${hint}）` : "初始密码为手机号后六位";
}

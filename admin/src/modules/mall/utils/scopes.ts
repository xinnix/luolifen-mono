/**
 * 开放通道凭据页作用域纯逻辑：分组派生、旧字段兼容归一、默认勾选与缺失只读计算。
 * 后端 /admin/mall/credential/scopes 为单一权威（OPEN_SCOPE_OPTIONS）；
 * 这里只做前端展示/交互用的派生，不手写第二份 scope 清单。
 */

export type OpenScopeGroup = 'basic' | 'query' | 'write' | 'staff';

export interface ScopeOption {
	value: string;
	label: string;
	group: OpenScopeGroup;
	groupLabel: string;
}

export interface ScopeGroupSection {
	group: OpenScopeGroup;
	groupLabel: string;
	options: ScopeOption[];
}

/** 管理端分组展示顺序：基础接口 → 只读查询 → 写入 → 员工票 */
export const SCOPE_GROUP_ORDER: OpenScopeGroup[] = ['basic', 'query', 'write', 'staff'];

/** 分组中文名兜底（后端已下发 groupLabel，旧接口缺字段时使用） */
export const SCOPE_GROUP_LABELS: Record<OpenScopeGroup, string> = {
	basic: '基础接口',
	query: '只读查询',
	write: '写入',
	staff: '员工票',
};

function isScopeGroup(v: unknown): v is OpenScopeGroup {
	return v === 'basic' || v === 'query' || v === 'write' || v === 'staff';
}

/** 按 scope 前缀派生分组：query:* / write:* / staff:* / 其余为基础接口 */
export function deriveScopeGroup(value: string): OpenScopeGroup {
	if (value.startsWith('query:')) return 'query';
	if (value.startsWith('write:')) return 'write';
	if (value.startsWith('staff:')) return 'staff';
	return 'basic';
}

/**
 * 把后端字典项归一为前端选项：
 * - 保留旧字段 value/label（兼容旧后端）；
 * - group/groupLabel 缺省时按 value 前缀派生。
 */
export function normalizeScopeOption(raw: any): ScopeOption {
	const value = String(raw?.value ?? '');
	const group: OpenScopeGroup = isScopeGroup(raw?.group) ? raw.group : deriveScopeGroup(value);
	const groupLabel = String(raw?.groupLabel || SCOPE_GROUP_LABELS[group]);
	return {
		value,
		label: String(raw?.label ?? value),
		group,
		groupLabel,
	};
}

/** 按分组分区（保持后端 options 顺序，分组按 SCOPE_GROUP_ORDER 排列，空组不输出） */
export function groupScopeOptions(options: ScopeOption[]): ScopeGroupSection[] {
	const buckets = new Map<OpenScopeGroup, ScopeOption[]>();
	for (const option of options) {
		const group = option.group || deriveScopeGroup(option.value);
		const list = buckets.get(group);
		if (list) list.push(option);
		else buckets.set(group, [option]);
	}
	const ordered: OpenScopeGroup[] = [
		...SCOPE_GROUP_ORDER.filter(g => buckets.has(g)),
		...Array.from(buckets.keys()).filter(g => !SCOPE_GROUP_ORDER.includes(g)),
	];
	return ordered.map(group => {
		const list = buckets.get(group) || [];
		return {
			group,
			groupLabel: list[0]?.groupLabel || SCOPE_GROUP_LABELS[group] || group,
			options: list,
		};
	});
}

/** 签发凭据默认勾选：基础接口 + 只读查询（写入/员工票不默认勾，更安全） */
export function defaultAddScopes(options: ScopeOption[]): string[] {
	return options.filter(o => o.group === 'basic' || o.group === 'query').map(o => o.value);
}

/** simple-array 防御归一（数组或逗号分隔字符串） */
export function toScopeArray(v: unknown): string[] {
	if (Array.isArray(v)) return v.map(String).filter(Boolean);
	if (typeof v === 'string') return v ? v.split(',').filter(Boolean) : [];
	return [];
}

/** 编辑既有凭据时，当前表单缺少的已注册 query:* 只读 scope */
export function missingReadonlyScopes(current: unknown, options: ScopeOption[]): ScopeOption[] {
	const present = new Set(toScopeArray(current));
	return options.filter(o => o.group === 'query' && !present.has(o.value));
}

/**
 * 出站/签票三条链路硬编码要求凭据 remark 包含的关键字：
 * 员工票签发（staff/service/ticket.ts）、事件发件箱（mall/service/outbox.ts）、
 * 企微登录换 userid（staff/service/qywx.ts）都按 remark 含「美丽俱乐部」筛选启用凭据。
 */
export const MALL_CREDENTIAL_REMARK_KEYWORD = '美丽俱乐部';

/** 凭据备注是否包含出站链路要求的「美丽俱乐部」关键字 */
export function remarkHasMallKeyword(remark: unknown): boolean {
	return String(remark ?? '').includes(MALL_CREDENTIAL_REMARK_KEYWORD);
}

/**
 * 跨系统联调关键 scope：不勾选时接口可用但对应链路会 403 / 报错。
 * 仅用于提示，不改变默认勾选规则（写入与员工票仍按需手动授权）。
 */
export const CRITICAL_INTEGRATION_SCOPES = [
	'query:guide_stores',
	'write:guide_stores',
	'staff:ticket',
] as const;

/** 当前表单缺少的跨系统联调关键 scope（options 中已注册的项才提示） */
export function missingCriticalScopes(current: unknown, options: ScopeOption[]): ScopeOption[] {
	const present = new Set(toScopeArray(current));
	const known = new Map(options.map(o => [o.value, o]));
	return CRITICAL_INTEGRATION_SCOPES.filter(v => known.has(v) && !present.has(v)).map(
		v => known.get(v) as ScopeOption
	);
}

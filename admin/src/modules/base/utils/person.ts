/**
 * 人员主档 / 身份对账前端展示辅助（纯常量与格式化，无业务请求）。
 * 权限点与接口来自后端 EPS：service.base.person._permission.<method>。
 */

export interface PersonOption {
	personId: number;
	name?: string;
	phoneMasked?: string;
	status?: number;
	phoneKind?: string;
}

/** 人员主档状态（与 server BasePersonService PERSON_STATUS 对齐） */
export const PERSON_STATUS_OPTIONS = [
	{ value: '1', label: '在职' },
	{ value: '0', label: '离职/停用' },
	{ value: '2', label: '已合并' }
];

export const PERSON_STATUS_LABEL: Record<number, string> = {
	0: '离职/停用',
	1: '在职',
	2: '已合并'
};

export function personStatusTag(status: number): 'success' | 'danger' | 'info' {
	if (status === 1) return 'success';
	if (status === 0) return 'danger';
	return 'info';
}

export const PHONE_KIND_LABEL: Record<string, string> = {
	personal: '个人号',
	shared: '公用号',
	unknown: '未知'
};

export function phoneKindTag(kind?: string): 'success' | 'warning' | 'info' {
	if (kind === 'personal') return 'success';
	if (kind === 'shared') return 'warning';
	return 'info';
}

export const IDENTITY_TYPE_OPTIONS = [
	{ value: 'phone', label: '手机号' },
	{ value: 'wecom_userid', label: '企微 userid' },
	{ value: 'unionid', label: 'unionid' },
	{ value: 'staff_openid', label: '员工端 openid' },
	{ value: 'user_openid', label: '用户端 openid' }
];

export const IDENTITY_TYPE_LABEL: Record<string, string> = Object.fromEntries(
	IDENTITY_TYPE_OPTIONS.map(o => [o.value, o.label])
);

export const SOURCE_TABLE_OPTIONS = [
	{ value: 'manual', label: '人工录入（manual）' },
	{ value: 'base_sys_user', label: '后台账号 base_sys_user' },
	{ value: 'staff_staff', label: '员工端账号 staff_staff' },
	{ value: 'user_guide', label: '美导档案 user_guide' },
	{ value: 'user_expert', label: '美容师档案 user_expert' },
	{ value: 'user_info', label: 'C端用户 user_info' }
];

export const SOURCE_TABLE_LABEL: Record<string, string> = Object.fromEntries(
	SOURCE_TABLE_OPTIONS.map(o => [o.value, o.label])
);

export function sourceTableLabel(table?: string | null): string {
	if (!table) return '-';
	return SOURCE_TABLE_LABEL[table] || table;
}

export const SOURCE_TABLE_SHORT_LABEL: Record<string, string> = {
	manual: '人工',
	base_sys_user: '后台账号',
	staff_staff: '员工端',
	user_guide: '美导',
	user_expert: '美容师',
	user_info: 'C端用户'
};

export function sourceTableShortLabel(table?: string | null): string {
	if (!table) return '-';
	return SOURCE_TABLE_SHORT_LABEL[table] || table;
}

export function severityTag(severity?: string): 'danger' | 'warning' | 'info' {
	if (severity === 'high') return 'danger';
	if (severity === 'medium') return 'warning';
	return 'info';
}

export const SEVERITY_LABEL: Record<string, string> = {
	high: '高',
	medium: '中',
	low: '低'
};

/** 人工操作动作中文名（base_person_op_log.action） */
export const OP_ACTION_LABEL: Record<string, string> = {
	mergePersons: '合并主档',
	unbindIdentity: '解绑标识',
	bindIdentity: '绑定标识',
	setPhoneShared: '公用号设置',
	moveSourceRow: '改挂源表行',
	changeStatus: '状态变更'
};

export function opActionLabel(action?: string): string {
	return OP_ACTION_LABEL[String(action || '')] || String(action || '-');
}

/** 冲突建议动作类型中文名 */
export const ACTION_TYPE_LABEL: Record<string, string> = {
	merge: '合并主档',
	moveSource: '指定/新建主档',
	markShared: '标记公用号',
	unmarkShared: '恢复个人号',
	unbindIdentity: '解绑标识',
	bindIdentity: '绑定标识'
};

export function actionTypeLabel(action?: string): string {
	return ACTION_TYPE_LABEL[String(action || '')] || String(action || '-');
}

/** 手机号脱敏（仅前端兜底展示；后端通常已返回 phoneMasked / identityValueMasked） */
export function maskPhoneText(value: unknown): string {
	const text = String(value ?? '');
	if (/^\d{11}$/.test(text)) return `${text.slice(0, 3)}****${text.slice(7)}`;
	return text;
}

/** 按标识类型决定展示值：手机号脱敏，其它标识原样展示 */
export function maskIdentityValue(identityType: string | undefined, value: unknown): string {
	if (identityType === 'phone') return maskPhoneText(value);
	return String(value ?? '');
}

/** 来源表行来源文本 */
export function conflictSourceText(item: any): string {
	const table = sourceTableLabel(item?.sourceTable);
	const id = item?.sourceId != null ? `#${item.sourceId}` : '';
	const name = item?.sourceName ? ` ${item.sourceName}` : '';
	return `${table}${id}${name}`;
}

/** 主档摘要文本 */
export function personBrief(p?: PersonOption | null): string {
	if (!p) return '';
	return `#${p.personId} ${p.name || '（无姓名）'} ${p.phoneMasked || ''}`.trim();
}

/** 安全解析 JSON 摘要（审计日志 before/after） */
export function prettyJson(value: any): string {
	if (value === null || value === undefined || value === '') return '-';
	if (typeof value === 'string') return value;
	try {
		return JSON.stringify(value, null, 2);
	} catch {
		return String(value);
	}
}

/**
 * 判断冲突项是否允许某动作，并按动作类型给出按钮可用性。
 * 说明：merge 至少需要两个不同主档；moveSource 需要来源表行；
 * markShared/unmarkShared/unbindIdentity 需要存在涉及主档。
 */
export function conflictActionAvailable(item: any, action: string): boolean {
	const actionTypes: string[] = item?.actionTypes || [];
	if (!actionTypes.includes(action)) return false;
	const personIds: number[] = [
		...(item?.personIds || []),
		...(item?.candidatePersonIds || [])
	].map(Number);
	if (action === 'moveSource') {
		return Boolean(item?.sourceTable && item?.sourceId);
	}
	if (action === 'merge') {
		return new Set(personIds).size >= 2;
	}
	return personIds.length > 0;
}

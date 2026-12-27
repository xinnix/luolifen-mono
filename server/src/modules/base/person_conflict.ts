import {
  maskPhone,
  normalizePhone,
  planPersonBackfill,
} from './person_backfill';

/**
 * 人员主档「身份对账 / 冲突清单」纯逻辑（不依赖数据库，便于单测）。
 *
 * 口径与批 1 回填脚本（person_backfill.ts）对齐：
 * - 直接复用 planPersonBackfill 的人工清单原因码（同号异名/共用号/
 *   空手机号无 adminId/占位 unionid/无 person 的源表行/标识重复等）；
 * - 额外补充回填脚本不覆盖的「已挂接后」全局异常：同一手机号多主档、
 *   身份标识重复（含 verified=0）、占位 unionid、员工端孤儿行、
 *   源表行仍指向已合并/不存在的主档、主档无身份键等。
 */

export type ConflictSeverity = 'high' | 'medium' | 'low';

export interface ConflictReasonMeta {
  label: string;
  severity: ConflictSeverity;
  description: string;
  suggestedAction: string;
  actionTypes: string[];
}

export const CONFLICT_REASON_META: Record<string, ConflictReasonMeta> = {
  SAME_PHONE_DIFF_NAME: {
    label: '同号异名',
    severity: 'high',
    description: '同一手机号在多个来源行中出现不同姓名，疑似公用号或历史换人未改号',
    suggestedAction: '确认是否同一人：同人可合并主档；否则标记为公用号，不参与自动认领',
    actionTypes: ['merge', 'markShared', 'moveSource'],
  },
  SHARED_PHONE: {
    label: '共用手机号',
    severity: 'medium',
    description:
      '手机号被判定或标记为公用号（同一手机号对应多个不同人员主档，或同号异名，或人工标记），不参与自动认领',
    suggestedAction: '确认归属后可合并主档/改挂源表行，或恢复为个人号',
    actionTypes: ['unmarkShared', 'merge', 'moveSource'],
  },
  DEALER_PHONE_HINT: {
    label: '命中门店/经销商电话（提示）',
    severity: 'low',
    description:
      '手机号与门店/经销商联系电话重合，仅作提示，不影响公用号（shared）判定、不影响企微自动认领',
    suggestedAction:
      '确认是否门店共用号；如确需禁止自动认领，可人工标记为公用号',
    actionTypes: ['markShared'],
  },
  PHONE_MULTI_MATCH: {
    label: '手机号多主档命中',
    severity: 'high',
    description: '手机号命中多个人员主档，回填不会自动选择',
    suggestedAction: '人工指定归属人员主档（保持隔离或合并）',
    actionTypes: ['merge', 'moveSource', 'markShared'],
  },
  PHONE_MULTI_PERSON: {
    label: '同号多主档',
    severity: 'high',
    description: '同一手机号绑定到多个人员主档',
    suggestedAction: '确认是否为同一人：同人合并为主档，否则标记共用号',
    actionTypes: ['merge', 'markShared', 'unbindIdentity'],
  },
  IDENTITY_DUPLICATE: {
    label: '身份标识重复',
    severity: 'high',
    description: '同一身份标识（手机号/企微/unionid 等）绑定到多个人员主档',
    suggestedAction: '确认归属后合并主档或解绑错误标识',
    actionTypes: ['merge', 'unbindIdentity', 'bindIdentity'],
  },
  IDENTITY_DUPLICATE_UNVERIFIED: {
    label: '未验证标识重复',
    severity: 'high',
    description: '同一身份标识绑定到多个人员主档，且存在 verified=0 的未验证绑定',
    suggestedAction: '核对未验证标识来源，保留正确绑定并解绑/改挂其余记录',
    actionTypes: ['merge', 'unbindIdentity', 'bindIdentity'],
  },
  IDENTITY_MULTI_MATCH: {
    label: '身份标识多主档命中',
    severity: 'high',
    description: '企微 userid / unionid 等身份标识命中多个人员主档',
    suggestedAction: '人工核对身份标识与人员主档归属',
    actionTypes: ['merge', 'unbindIdentity', 'bindIdentity'],
  },
  IDENTITY_CONFLICT: {
    label: '身份绑定冲突',
    severity: 'high',
    description: '同一来源行的身份标识已绑定到其他人员主档',
    suggestedAction: '确认正确归属后改挂或合并人员主档',
    actionTypes: ['merge', 'moveSource', 'unbindIdentity'],
  },
  PLACEHOLDER_UNIONID: {
    label: '占位 unionid',
    severity: 'medium',
    description: '员工端账号 unionid 为 admin-/demo-/qywx- 占位值，不能作为真实微信身份匹配',
    suggestedAction: '保留 adminId 关联；补绑真实 unionid/企微后再挂接人员主档',
    actionTypes: ['bindIdentity', 'moveSource'],
  },
  STAFF_NO_PHONE_NO_ADMIN: {
    label: '空手机号且无后台账号',
    severity: 'high',
    description: '员工端账号既无手机号也无关联后台账号，无法自动归并',
    suggestedAction: '为其新建/指定人员主档，或补手机号后重新挂接',
    actionTypes: ['moveSource', 'bindIdentity'],
  },
  NO_PHONE_NO_ADMIN: {
    label: '空手机号且无后台账号',
    severity: 'high',
    description: '来源行既无手机号也无关联后台账号，无法自动归并',
    suggestedAction: '为其新建/指定人员主档，或补手机号后重新挂接',
    actionTypes: ['moveSource', 'bindIdentity'],
  },
  NO_PHONE: {
    label: '缺少手机号',
    severity: 'medium',
    description: '来源行没有可用手机号',
    suggestedAction: '补充手机号或人工指定/新建人员主档',
    actionTypes: ['moveSource', 'bindIdentity'],
  },
  INVALID_PHONE: {
    label: '手机号格式不合法',
    severity: 'medium',
    description: '来源行手机号非空但不是规范 11 位手机号，不参与匹配',
    suggestedAction: '修正为规范手机号后重跑，或人工指定归属',
    actionTypes: ['moveSource', 'bindIdentity'],
  },
  ORPHAN_ADMIN: {
    label: '后台账号缺失',
    severity: 'high',
    description: '员工端账号关联的后台账号不存在或已删除',
    suggestedAction: '改挂到正确人员主档或新建主档，必要时解绑无效 adminId',
    actionTypes: ['moveSource', 'bindIdentity'],
  },
  SYSTEM_ACCOUNT: {
    label: '系统/机器人账号',
    severity: 'low',
    description: '系统内置/机器人账号不纳入人员主档自动归并',
    suggestedAction: '确认是否保留为系统账号；确需纳入可人工指定人员主档',
    actionTypes: ['moveSource'],
  },
  UNBOUND_SOURCE: {
    label: '源表行未挂接主档',
    severity: 'medium',
    description: '来源表行 personId 为空或指向不存在的主档',
    suggestedAction: '指定已有人员主档，或为其新建人员主档',
    actionTypes: ['moveSource'],
  },
  DANGLING_PERSON: {
    label: '关联主档不存在',
    severity: 'high',
    description: '来源表行的 personId 指向不存在的人员主档',
    suggestedAction: '重新指定人员主档或为其新建主档',
    actionTypes: ['moveSource'],
  },
  MERGED_POINTER: {
    label: '指向已合并主档',
    severity: 'medium',
    description: '来源表行仍指向已合并的人员主档',
    suggestedAction: '改挂到合并后的保留主档',
    actionTypes: ['moveSource'],
  },
  PERSON_NO_IDENTITY: {
    label: '主档无身份键',
    severity: 'medium',
    description: '人员主档没有任何身份标识（手机号/企微/unionid/openid）',
    suggestedAction: '补充绑定身份标识，或与重复主档合并',
    actionTypes: ['bindIdentity', 'merge'],
  },
  PERSON_EMPTY: {
    label: '主档无关联记录',
    severity: 'low',
    description: '人员主档未关联任何来源表行',
    suggestedAction: '确认是否为多余主档；可与其他主档合并',
    actionTypes: ['merge'],
  },
  NO_MATCH: {
    label: '无匹配主档',
    severity: 'medium',
    description: '回填脚本未找到可自动匹配的人员主档',
    suggestedAction: '人工指定已有主档或新建人员主档',
    actionTypes: ['moveSource'],
  },
};

export interface ConflictSnapshot {
  persons?: any[];
  identities?: any[];
  baseUsers?: any[];
  guides?: any[];
  experts?: any[];
  staffs?: any[];
  userInfos?: any[];
  dealerPhones?: string[];
}

export interface ConflictItem {
  /** 稳定去重键 */
  id: string;
  reasonCode: string;
  reasonLabel: string;
  severity: ConflictSeverity;
  sourceTable: string | null;
  sourceId: number | null;
  sourceName: string | null;
  /** 规范化手机号（原始值；前端展示使用 phoneMasked） */
  phone: string | null;
  phoneMasked: string | null;
  personIds: number[];
  candidatePersonIds: number[];
  detail: string;
  suggestedAction: string;
  actionTypes: string[];
}

const SOURCE_TABLES = [
  'base_sys_user',
  'user_guide',
  'user_expert',
  'staff_staff',
] as const;

type SourceTableName = (typeof SOURCE_TABLES)[number];

function isActiveRow(row: any): boolean {
  return Number(row?.isDeleted) !== 1;
}

function rowName(table: SourceTableName, row: any): string {
  if (!row) return '';
  if (table === 'base_sys_user') {
    return String(row.name || row.nickName || row.username || '').trim();
  }
  if (table === 'staff_staff') {
    return String(row.nickname || '').trim();
  }
  return String(row.name || '').trim();
}

function isPlaceholderUnionid(raw: any): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  return /^(admin-|demo-|qywx-)/i.test(s);
}

function metaOf(reasonCode: string): ConflictReasonMeta {
  return (
    CONFLICT_REASON_META[reasonCode] || {
      label: reasonCode,
      severity: 'medium' as ConflictSeverity,
      description: reasonCode,
      suggestedAction: '人工核对处理',
      actionTypes: ['moveSource'],
    }
  );
}

function mapSourceTable(table: string): SourceTableName | null {
  return (SOURCE_TABLES as readonly string[]).includes(table)
    ? (table as SourceTableName)
    : null;
}

/**
 * 计算冲突/待人工清单。
 * 输入为全量快照（生产量级数千行，内存计算可接受）。
 */
export function detectPersonConflicts(
  snapshot: ConflictSnapshot
): ConflictItem[] {
  const persons = snapshot.persons ?? [];
  const identities = snapshot.identities ?? [];
  const baseUsers = snapshot.baseUsers ?? [];
  const guides = snapshot.guides ?? [];
  const experts = snapshot.experts ?? [];
  const staffs = snapshot.staffs ?? [];
  const userInfos = snapshot.userInfos ?? [];
  const dealerPhones = snapshot.dealerPhones ?? [];

  const items: ConflictItem[] = [];
  const seen = new Set<string>();
  const push = (item: ConflictItem) => {
    if (!item?.id || seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  const personsById = new Map<number, any>();
  for (const p of persons) {
    personsById.set(Number(p.id), p);
  }

  const rowsByTable: Record<SourceTableName, any[]> = {
    base_sys_user: baseUsers,
    user_guide: guides,
    user_expert: experts,
    staff_staff: staffs,
  };

  const lookupRow = (table: string, sourceId: number): any => {
    const t = mapSourceTable(table);
    if (!t) return null;
    return (rowsByTable[t] || []).find(r => Number(r.id) === Number(sourceId));
  };

  /** 手机号 → 来源行 */
  const rowsByPhone = new Map<
    string,
    Array<{ table: SourceTableName; row: any; name: string }>
  >();
  const addPhoneRow = (table: SourceTableName, row: any, name?: string) => {
    if (!isActiveRow(row)) return;
    const phone = normalizePhone(row?.phone);
    if (!phone) return;
    const list = rowsByPhone.get(phone) ?? [];
    list.push({
      table,
      row,
      name: String(name ?? rowName(table, row)).trim(),
    });
    rowsByPhone.set(phone, list);
  };
  for (const r of baseUsers) addPhoneRow('base_sys_user', r);
  for (const r of guides) addPhoneRow('user_guide', r);
  for (const r of experts) addPhoneRow('user_expert', r);
  // 员工端昵称不一定是真实姓名，但同号异名判断仍纳入（避免漏报）
  for (const r of staffs) addPhoneRow('staff_staff', r);

  /** 手机号 → 已绑定的 personId（主档 phone + 身份键） */
  const phoneToPersonIds = new Map<string, Set<number>>();
  const addPhonePerson = (phone: string, personId: number) => {
    if (!phone || !personId) return;
    if (!personsById.has(personId)) return;
    const p = personsById.get(personId);
    if (Number(p?.status) === 2) return; // 已合并主档不参与候选
    const set = phoneToPersonIds.get(phone) ?? new Set<number>();
    set.add(personId);
    phoneToPersonIds.set(phone, set);
  };
  for (const p of persons) {
    const phone = normalizePhone(p?.phone);
    if (phone) addPhonePerson(phone, Number(p.id));
  }
  for (const it of identities) {
    if (String(it?.identityType) !== 'phone') continue;
    const phone = normalizePhone(it?.identityValue);
    if (phone) addPhonePerson(phone, Number(it?.personId));
  }

  const dealerPhoneSet = new Set<string>();
  for (const raw of dealerPhones) {
    const p = normalizePhone(raw);
    if (p) dealerPhoneSet.add(p);
  }

  // ---------------- 1) 复用回填脚本人工清单分类 ----------------
  const plan = planPersonBackfill({
    baseUsers: baseUsers.map(u => ({ ...u, roleNames: u.roleNames ?? [] })),
    guides: guides.map(g => ({ ...g })),
    experts: experts.map(e => ({ ...e })),
    staffs: staffs.map(s => ({ ...s })),
    userInfos: userInfos.map(ui => ({ ...ui })),
    dealerPhones,
    persons: persons.map(p => ({
      id: Number(p.id),
      name: p.name,
      phone: p.phone,
      phoneKind: p.phoneKind,
      status: Number(p.status),
      mergedIntoId: p.mergedIntoId,
    })),
    identities: identities.map(it => ({
      id: it.id,
      personId: Number(it.personId),
      identityType: it.identityType,
      identityValue: it.identityValue,
      sourceTable: it.sourceTable,
      sourceId: Number(it.sourceId),
      isShared: Number(it.isShared ?? 0),
    })),
  });

  const coveredSource = new Set<string>();
  for (const m of plan.manual || []) {
    const row = lookupRow(m.sourceTable, m.sourceId);
    const meta = metaOf(m.reasonCode);
    const phone = normalizePhone(row?.phone);
    const candidateSet = new Set<number>();
    for (const id of m.candidatePersonIds || []) {
      const n = Number(id);
      if (Number.isFinite(n) && n > 0) candidateSet.add(n);
    }
    for (const ref of m.candidatePersonRefs || []) {
      const s = String(ref || '');
      if (s.startsWith('p:')) {
        const n = Number(s.slice(2));
        if (Number.isFinite(n) && n > 0) candidateSet.add(n);
      }
    }
    const sourcePersonIds =
      row?.personId && personsById.has(Number(row.personId))
        ? [Number(row.personId)]
        : [];
    coveredSource.add(`${m.sourceTable}:${m.sourceId}`);
    push({
      id: `${m.reasonCode}:${m.sourceTable}:${m.sourceId}`,
      reasonCode: m.reasonCode,
      reasonLabel: meta.label,
      severity: meta.severity,
      sourceTable: m.sourceTable,
      sourceId: Number(m.sourceId),
      sourceName: m.name || rowName(mapSourceTable(m.sourceTable) || 'base_sys_user', row),
      phone,
      phoneMasked: maskPhone(row?.phone ?? phone),
      personIds: sourcePersonIds,
      candidatePersonIds: Array.from(candidateSet),
      detail: `${m.sourceTable}#${m.sourceId} ${
        m.name ? `「${m.name}」` : ''
      }手机号 ${maskPhone(row?.phone ?? phone) || '-'}：${meta.description}`,
      suggestedAction: m.suggestedAction || meta.suggestedAction,
      actionTypes: meta.actionTypes,
    });
  }

  // ---------------- 2) 源表行挂接状态（未挂接 / 悬空 / 指向已合并） ----------------
  for (const table of SOURCE_TABLES) {
    for (const row of rowsByTable[table] || []) {
      if (!isActiveRow(row)) continue;
      const sourceId = Number(row.id);
      const key = `${table}:${sourceId}`;
      const phone = normalizePhone(row.phone);
      const masked = maskPhone(row.phone);
      const name = rowName(table, row);
      const pid =
        row.personId != null && Number(row.personId) > 0
          ? Number(row.personId)
          : null;
      const person = pid ? personsById.get(pid) : null;

      if (!pid) {
        if (!coveredSource.has(key)) {
          const meta = metaOf('UNBOUND_SOURCE');
          push({
            id: `UNBOUND_SOURCE:${key}`,
            reasonCode: 'UNBOUND_SOURCE',
            reasonLabel: meta.label,
            severity: meta.severity,
            sourceTable: table,
            sourceId,
            sourceName: name,
            phone,
            phoneMasked: masked,
            personIds: [],
            candidatePersonIds: Array.from(phoneToPersonIds.get(phone) ?? []),
            detail: `${table}#${sourceId} ${
              name ? `「${name}」` : ''
            }手机号 ${masked || '-'} 尚未挂接人员主档`,
            suggestedAction: meta.suggestedAction,
            actionTypes: meta.actionTypes,
          });
        }
        continue;
      }
      if (!person) {
        const meta = metaOf('DANGLING_PERSON');
        push({
          id: `DANGLING_PERSON:${key}`,
          reasonCode: 'DANGLING_PERSON',
          reasonLabel: meta.label,
          severity: meta.severity,
          sourceTable: table,
          sourceId,
          sourceName: name,
          phone,
          phoneMasked: masked,
          personIds: [pid],
          candidatePersonIds: Array.from(phoneToPersonIds.get(phone) ?? []),
          detail: `${table}#${sourceId} 指向不存在的人员主档 #${pid}`,
          suggestedAction: meta.suggestedAction,
          actionTypes: meta.actionTypes,
        });
      } else if (Number(person.status) === 2) {
        const meta = metaOf('MERGED_POINTER');
        const targetId = Number(person.mergedIntoId) || null;
        push({
          id: `MERGED_POINTER:${key}`,
          reasonCode: 'MERGED_POINTER',
          reasonLabel: meta.label,
          severity: meta.severity,
          sourceTable: table,
          sourceId,
          sourceName: name,
          phone,
          phoneMasked: masked,
          personIds: targetId ? [pid, targetId] : [pid],
          candidatePersonIds: targetId ? [targetId] : [],
          detail: `${table}#${sourceId} 仍指向已合并主档 #${pid}${
            targetId ? `（保留主档 #${targetId}）` : ''
          }`,
          suggestedAction: meta.suggestedAction,
          actionTypes: meta.actionTypes,
        });
      }
    }
  }

  // ---------------- 3) 同号异名 / 同号多主档 ----------------
  for (const [phone, list] of rowsByPhone.entries()) {
    const names = Array.from(
      new Set(list.map(x => x.name).filter(n => !!n))
    );
    const personIds = new Set<number>(phoneToPersonIds.get(phone) ?? []);
    for (const x of list) {
      if (x.row?.personId && personsById.has(Number(x.row.personId))) {
        personIds.add(Number(x.row.personId));
      }
    }
    if (names.length >= 2) {
      const meta = metaOf('SAME_PHONE_DIFF_NAME');
      push({
        id: `SAME_PHONE_DIFF_NAME:${phone}`,
        reasonCode: 'SAME_PHONE_DIFF_NAME',
        reasonLabel: meta.label,
        severity: meta.severity,
        sourceTable: null,
        sourceId: null,
        sourceName: names.join('、'),
        phone,
        phoneMasked: maskPhone(phone),
        personIds: Array.from(personIds),
        candidatePersonIds: Array.from(personIds),
        detail: `手机号 ${maskPhone(phone)} 出现 ${
          names.length
        } 个不同姓名：${names.join('、')}（${list.length} 条来源记录）${
          dealerPhoneSet.has(phone) ? '，且命中门店/经销商电话' : ''
        }`,
        suggestedAction: meta.suggestedAction,
        actionTypes: meta.actionTypes,
      });
    }
    if (personIds.size > 1) {
      const meta = metaOf('PHONE_MULTI_PERSON');
      push({
        id: `PHONE_MULTI_PERSON:${phone}`,
        reasonCode: 'PHONE_MULTI_PERSON',
        reasonLabel: meta.label,
        severity: meta.severity,
        sourceTable: null,
        sourceId: null,
        sourceName: names.join('、') || null,
        phone,
        phoneMasked: maskPhone(phone),
        personIds: Array.from(personIds),
        candidatePersonIds: Array.from(personIds),
        detail: `手机号 ${maskPhone(phone)} 绑定到 ${
          personIds.size
        } 个人员主档（#${Array.from(personIds).join('、#')}）`,
        suggestedAction: meta.suggestedAction,
        actionTypes: meta.actionTypes,
      });
    }
  }

  // ---------------- 4) 身份标识重复（含 verified=0） ----------------
  const identityGroups = new Map<string, any[]>();
  for (const it of identities) {
    const type = String(it?.identityType || '').trim();
    const rawValue = String(it?.identityValue ?? '').trim();
    if (!type || !rawValue) continue;
    const value =
      type === 'phone' ? normalizePhone(rawValue) || rawValue : rawValue;
    const key = `${type}:${value}`;
    const list = identityGroups.get(key) ?? [];
    list.push(it);
    identityGroups.set(key, list);
  }
  for (const [key, list] of identityGroups.entries()) {
    const personIds = Array.from(
      new Set(list.map(it => Number(it.personId)).filter(n => n > 0))
    );
    if (personIds.length <= 1) continue;
    const separator = key.indexOf(':');
    const type = key.slice(0, separator);
    const value = key.slice(separator + 1);
    const unverified = list.filter(it => Number(it.verified ?? 0) === 0);
    const reasonCode =
      unverified.length > 0
        ? 'IDENTITY_DUPLICATE_UNVERIFIED'
        : 'IDENTITY_DUPLICATE';
    const meta = metaOf(reasonCode);
    const maskedValue = type === 'phone' ? maskPhone(value) : value;
    const sourceTables = Array.from(
      new Set(list.map(it => `${it.sourceTable}#${it.sourceId}`))
    );
    push({
      id: `${reasonCode}:${key}`,
      reasonCode,
      reasonLabel: meta.label,
      severity: meta.severity,
      sourceTable: null,
      sourceId: null,
      sourceName: null,
      phone: type === 'phone' ? value : null,
      phoneMasked: type === 'phone' ? maskPhone(value) : null,
      personIds,
      candidatePersonIds: personIds,
      detail: `身份标识 ${type}=${maskedValue} 被 ${personIds.length} 个人员主档使用（#${personIds.join(
        '、#'
      )}）；来源 ${sourceTables.slice(0, 5).join('、')}${
        sourceTables.length > 5 ? ' 等' : ''
      }${unverified.length > 0 ? `；其中 verified=0 共 ${unverified.length} 行` : ''}`,
      suggestedAction: meta.suggestedAction,
      actionTypes: meta.actionTypes,
    });
  }

  // ---------------- 5) 已标 shared / 命中门店电话提示 ----------------
  const sharedSeenPhones = new Set<string>();
  for (const p of persons) {
    const pid = Number(p.id);
    if (Number(p.status) === 2) continue;
    const phone = normalizePhone(p.phone);
    const personIdentities = identities.filter(
      it => Number(it.personId) === pid
    );
    const identityShared = personIdentities.some(
      it => Number(it.isShared) === 1
    );
    if (p.phoneKind === 'shared' || identityShared) {
      const meta = metaOf('SHARED_PHONE');
      const key = phone || `person:${pid}`;
      sharedSeenPhones.add(key);
      push({
        id: `SHARED_PHONE:${pid}`,
        reasonCode: 'SHARED_PHONE',
        reasonLabel: meta.label,
        severity: meta.severity,
        sourceTable: null,
        sourceId: null,
        sourceName: p.name || null,
        phone,
        phoneMasked: maskPhone(phone),
        personIds: [pid],
        candidatePersonIds: phone
          ? Array.from(phoneToPersonIds.get(phone) ?? [])
          : [pid],
        detail: `主档 #${pid} ${
          p.name ? `「${p.name}」` : ''
        }手机号 ${maskPhone(phone) || '-'} 已标记为公用号，不参与自动认领`,
        suggestedAction: meta.suggestedAction,
        actionTypes: meta.actionTypes,
      });
      continue;
    }
    if (phone && dealerPhoneSet.has(phone)) {
      // 门店/经销商电话与账号手机号重叠：仅作提示/报表信息，不影响 shared 判定与认领
      const rows = rowsByPhone.get(phone) ?? [];
      if (rows.length >= 1 && sharedSeenPhones.has(phone)) continue;
      const meta = metaOf('DEALER_PHONE_HINT');
      sharedSeenPhones.add(phone);
      push({
        id: `DEALER_PHONE_HINT:dealer:${phone}`,
        reasonCode: 'DEALER_PHONE_HINT',
        reasonLabel: meta.label,
        severity: meta.severity,
        sourceTable: null,
        sourceId: null,
        sourceName: p.name || null,
        phone,
        phoneMasked: maskPhone(phone),
        personIds: [pid],
        candidatePersonIds: Array.from(phoneToPersonIds.get(phone) ?? []),
        detail: `提示：手机号 ${maskPhone(
          phone
        )} 命中门店/经销商联系电话（主档 #${pid}），仅作提示，不影响公用号判定与企微自动认领`,
        suggestedAction: meta.suggestedAction,
        actionTypes: meta.actionTypes,
      });
    }
  }

  // ---------------- 6) 占位 unionid / 员工端空手机号无 adminId ----------------
  for (const s of staffs) {
    if (!isActiveRow(s)) continue;
    const sourceId = Number(s.id);
    const phone = normalizePhone(s.phone);
    const masked = maskPhone(s.phone);
    const pid =
      s.personId != null && Number(s.personId) > 0
        ? Number(s.personId)
        : null;
    if (isPlaceholderUnionid(s.unionid)) {
      const meta = metaOf('PLACEHOLDER_UNIONID');
      push({
        id: `PLACEHOLDER_UNIONID:staff_staff:${sourceId}`,
        reasonCode: 'PLACEHOLDER_UNIONID',
        reasonLabel: meta.label,
        severity: meta.severity,
        sourceTable: 'staff_staff',
        sourceId,
        sourceName: s.nickname || null,
        phone,
        phoneMasked: masked,
        personIds: pid ? [pid] : [],
        candidatePersonIds: Array.from(phoneToPersonIds.get(phone) ?? []),
        detail: `staff_staff#${sourceId} unionid 为占位值 ${
          s.unionid
        }，不能用于微信身份匹配${pid ? `（当前主档 #${pid}）` : ''}`,
        suggestedAction: meta.suggestedAction,
        actionTypes: meta.actionTypes,
      });
    }
  }

  // ---------------- 7) 主档自身异常（无身份键/无关联记录） ----------------
  const rowCountByPerson = new Map<number, number>();
  for (const table of SOURCE_TABLES) {
    for (const row of rowsByTable[table] || []) {
      if (!isActiveRow(row)) continue;
      const pid = Number(row.personId);
      if (pid > 0) {
        rowCountByPerson.set(pid, (rowCountByPerson.get(pid) ?? 0) + 1);
      }
    }
  }
  const identityCountByPerson = new Map<number, number>();
  for (const it of identities) {
    const pid = Number(it.personId);
    if (pid > 0) {
      identityCountByPerson.set(pid, (identityCountByPerson.get(pid) ?? 0) + 1);
    }
  }
  for (const p of persons) {
    const pid = Number(p.id);
    if (Number(p.status) === 2) continue;
    if ((identityCountByPerson.get(pid) ?? 0) === 0) {
      const meta = metaOf('PERSON_NO_IDENTITY');
      push({
        id: `PERSON_NO_IDENTITY:${pid}`,
        reasonCode: 'PERSON_NO_IDENTITY',
        reasonLabel: meta.label,
        severity: meta.severity,
        sourceTable: null,
        sourceId: null,
        sourceName: p.name || null,
        phone: normalizePhone(p.phone),
        phoneMasked: maskPhone(p.phone),
        personIds: [pid],
        candidatePersonIds: [pid],
        detail: `人员主档 #${pid}${
          p.name ? `「${p.name}」` : ''
        } 没有任何身份标识绑定`,
        suggestedAction: meta.suggestedAction,
        actionTypes: meta.actionTypes,
      });
    }
    if (
      (rowCountByPerson.get(pid) ?? 0) === 0 &&
      (identityCountByPerson.get(pid) ?? 0) === 0
    ) {
      const meta = metaOf('PERSON_EMPTY');
      push({
        id: `PERSON_EMPTY:${pid}`,
        reasonCode: 'PERSON_EMPTY',
        reasonLabel: meta.label,
        severity: meta.severity,
        sourceTable: null,
        sourceId: null,
        sourceName: p.name || null,
        phone: normalizePhone(p.phone),
        phoneMasked: maskPhone(p.phone),
        personIds: [pid],
        candidatePersonIds: [pid],
        detail: `人员主档 #${pid} 未关联任何来源表行与身份标识`,
        suggestedAction: meta.suggestedAction,
        actionTypes: meta.actionTypes,
      });
    }
  }

  return items;
}

/** 某个 person 关联的冲突项（供详情页/列表标记使用） */
export function filterConflictsByPerson(
  items: ConflictItem[],
  personId: number
): ConflictItem[] {
  const pid = Number(personId);
  return items.filter(
    item =>
      item.personIds?.includes(pid) ||
      item.candidatePersonIds?.includes(pid) ||
      item.personIds?.some(id => Number(id) === pid)
  );
}

/** 冲突原因排序权重（严重级别高的在前，再按数量） */
export function conflictSeverityRank(severity: ConflictSeverity): number {
  if (severity === 'high') return 0;
  if (severity === 'medium') return 1;
  return 2;
}

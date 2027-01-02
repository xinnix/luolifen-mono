import { normalizePhone } from '../../base/person_backfill';
import type { OrgProjectionMember } from '../../mall/open_mall_contract';

/**
 * 组织/人员投影纯逻辑（item 232 P1，不依赖 DB / TypeORM / Midway，便于单测）
 *
 * 成员聚合口径：
 * - 以 base_person 为主（含 base_person_identity 身份键），把 user_expert /
 *   user_guide / staff_staff / base_sys_user 按 personId 归并到同一 member，
 *   一人多身份合并一条；
 * - 没有 personId（或 personId 指向不存在主档）的来源行：先按企微 userid /
 *   手机号唯一命中主档则并入该主档成员；否则按手机号/企微 userid 归并到
 *   personExtId=null 的成员（再无则单独成条），不丢人；
 * - wecomUserid 优先级对齐 P0 person_map：
 *   staff_staff.qywxUserId → base_sys_user.qywxUserId → base_person_identity(wecom_userid)；
 * - storeExternalIds 归属门店：expert.storeId / 来源 dealerId 且该 dealer 为门店 /
 *   管理员所属门店 / 启用 base_user_identity.dealerId（isStore=1）；
 *   dealerExternalIds 归属经销商：各来源 dealerId 及所属门店的上级经销商；
 * - wecomDeptIds：取成员归属部门（expert.storeId / admin.dealerId / guide.dealerId +
 *   全部启用 base_user_identity.dealerId，与 wecomorg 组织模型一致）经 wecom_org_dept_map
 *   映射成字符串数组；
 * - roles：来源行判断 + 启用 base_user_identity（HQ/DEALER/STORE→admin、GUIDE→guide、
 *   EXPERT→expert）并集去重。
 */

export interface OrgProjectionSnapshot {
  persons: any[];
  identities: any[];
  staffs: any[];
  baseUsers: any[];
  experts: any[];
  guides: any[];
  guideStores: any[];
  dealers: any[];
  deptMaps: any[];
  /** 业务身份行（base_user_identity，统一身份 P2）；缺省为空数组 */
  userIdentities?: any[];
}

interface SourceBucket {
  experts: any[];
  guides: any[];
  staffs: any[];
  admins: any[];
}

/** 增量脏标记集合（由 collectOrgProjectionDirty 生成，供 memberMatchesDirty 过滤） */
export interface OrgProjectionDirty {
  personIds: Set<number>;
  expertIds: Set<number>;
  guideIds: Set<number>;
  staffIds: Set<number>;
  baseUserIds: Set<number>;
  dealerIds: Set<number>;
  orphanPhones: Set<string>;
  orphanWecoms: Set<string>;
  orphanSourceKeys: Set<string>;
}

export function emptyDirty(): OrgProjectionDirty {
  return {
    personIds: new Set<number>(),
    expertIds: new Set<number>(),
    guideIds: new Set<number>(),
    staffIds: new Set<number>(),
    baseUserIds: new Set<number>(),
    dealerIds: new Set<number>(),
    orphanPhones: new Set<string>(),
    orphanWecoms: new Set<string>(),
    orphanSourceKeys: new Set<string>(),
  };
}

function cleanText(v: any): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

function positiveInt(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

/** 兼容 Date / 字符串时间，统一为 'YYYY-MM-DD HH:mm:ss'（本地时区） */
export function formatLocalTimestamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function normTimeStr(v: any): string {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? '' : formatLocalTimestamp(v);
  }
  return String(v).trim();
}

function uniqSortedIds(rows: any[]): number[] {
  const set = new Set<number>();
  for (const row of rows || []) {
    const id = positiveInt(row?.id);
    if (id) set.add(id);
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** 来源行是否启用：未删除且 status 不为 0（空状态按启用） */
export function isActiveSourceRow(row: any): boolean {
  if (!row) return false;
  if (Number(row.isDeleted || 0) === 1) return false;
  const status = row.status;
  if (status === null || status === undefined || status === '') return true;
  return Number(status) !== 0;
}

function sourceName(kind: string, row: any): string {
  if (kind === 'admin') {
    return (
      cleanText(row?.name) ||
      cleanText(row?.nickName) ||
      cleanText(row?.username)
    );
  }
  if (kind === 'staff') {
    return cleanText(row?.nickname) || cleanText(row?.name);
  }
  return cleanText(row?.name);
}

function sourceWecom(kind: string, row: any): string {
  // 企微 userid 只存在于 staff_staff / base_sys_user（专家/美导无该列）
  if (kind === 'staff' || kind === 'admin') return cleanText(row?.qywxUserId);
  return '';
}

function makeBucket(): SourceBucket {
  return { experts: [], guides: [], staffs: [], admins: [] };
}

function pushBucket(bucket: SourceBucket, kind: string, row: any): void {
  if (kind === 'expert') bucket.experts.push(row);
  else if (kind === 'guide') bucket.guides.push(row);
  else if (kind === 'staff') bucket.staffs.push(row);
  else if (kind === 'admin') bucket.admins.push(row);
}

/** 无主档来源行的归并键：规范手机号 > 企微 userid > 来源行自身 */
function orphanGroupKey(kind: string, row: any): string {
  const phone = normalizePhone(row?.phone);
  if (phone) return `phone:${phone}`;
  const wecom = sourceWecom(kind, row);
  if (wecom) return `wecom:${wecom}`;
  return `row:${kind}:${positiveInt(row?.id) ?? 0}`;
}

interface MemberInput {
  person: any | null;
  experts: any[];
  guides: any[];
  staffs: any[];
  admins: any[];
  identities: any[];
  /** 账号维度的业务身份行（base_user_identity） */
  userIdentities?: any[];
  dealerById: Map<number, any>;
  deptMapByDealer: Map<number, number>;
}

/** 身份类型 → 投影角色口径 */
const IDENTITY_ROLE_MAP: Record<string, 'admin' | 'expert' | 'guide'> = {
  HQ: 'admin',
  DEALER: 'admin',
  STORE: 'admin',
  GUIDE: 'guide',
  EXPERT: 'expert',
};

function buildMember(input: MemberInput): OrgProjectionMember {
  const { person, dealerById, deptMapByDealer } = input;
  const experts = [...(input.experts || [])].sort(
    (a, b) => (positiveInt(a?.id) ?? 0) - (positiveInt(b?.id) ?? 0)
  );
  const guides = [...(input.guides || [])].sort(
    (a, b) => (positiveInt(a?.id) ?? 0) - (positiveInt(b?.id) ?? 0)
  );
  const staffs = [...(input.staffs || [])].sort(
    (a, b) => (positiveInt(a?.id) ?? 0) - (positiveInt(b?.id) ?? 0)
  );
  const admins = [...(input.admins || [])].sort(
    (a, b) => (positiveInt(a?.id) ?? 0) - (positiveInt(b?.id) ?? 0)
  );
  const identities = [...(input.identities || [])].sort(
    (a, b) => (positiveInt(a?.id) ?? 0) - (positiveInt(b?.id) ?? 0)
  );

  const expertExtIds = uniqSortedIds(experts);
  const guideExtIds = uniqSortedIds(guides);
  const staffExtIds = uniqSortedIds(staffs);
  const baseUserIds = uniqSortedIds(admins);
  const sourceRows = [...admins, ...experts, ...guides, ...staffs];

  // 统一身份 P2：该成员名下账号的全部启用业务身份行（按身份表派生 roles / 归属）
  const adminIdSet = new Set<number>();
  for (const u of admins) {
    const id = positiveInt(u?.id);
    if (id) adminIdSet.add(id);
  }
  const activeUserIdentities = (input.userIdentities || [])
    .filter(row => {
      if (!row) return false;
      if (Number(row.status ?? 1) !== 1) return false;
      const uid = positiveInt(row.userId);
      return uid != null && adminIdSet.has(uid);
    })
    .sort((a, b) => {
      const sa = Number(a.sort || 0);
      const sb = Number(b.sort || 0);
      if (sa !== sb) return sa - sb;
      return (positiveInt(a.id) ?? 0) - (positiveInt(b.id) ?? 0);
    });

  // 角色（固定顺序 admin / expert / guide）：来源行 + 启用业务身份并集去重
  const roleSet = new Set<'admin' | 'expert' | 'guide'>();
  if (admins.length > 0) roleSet.add('admin');
  if (experts.length > 0) roleSet.add('expert');
  if (guides.length > 0) roleSet.add('guide');
  for (const it of activeUserIdentities) {
    const mapped = IDENTITY_ROLE_MAP[cleanText(it.identityType).toUpperCase()];
    if (mapped) roleSet.add(mapped);
  }
  const roles: Array<'admin' | 'expert' | 'guide'> = [];
  if (roleSet.has('admin')) roles.push('admin');
  if (roleSet.has('expert')) roles.push('expert');
  if (roleSet.has('guide')) roles.push('guide');

  // 岗位中文名：美容师 > 美导 > 管理员 > 员工（与 wecomorg 模型标题顺序一致）
  let title: string | null = null;
  if (experts.length > 0) title = '美容师';
  else if (guides.length > 0) title = '美导';
  else if (admins.length > 0) title = '管理员';
  else if (staffs.length > 0) title = '员工';

  // 姓名：主档优先，回落来源行（admin → expert → guide → staff）
  let name = cleanText(person?.name);
  if (!name) {
    const ordered: Array<[string, any]> = [
      ...admins.map(r => ['admin', r] as [string, any]),
      ...experts.map(r => ['expert', r] as [string, any]),
      ...guides.map(r => ['guide', r] as [string, any]),
      ...staffs.map(r => ['staff', r] as [string, any]),
    ];
    for (const [kind, row] of ordered) {
      const n = sourceName(kind, row);
      if (n) {
        name = n;
        break;
      }
    }
  }

  // 手机号：主档规范手机号 → 来源行规范手机号 → 主档原文 → 来源行原文
  let phone: string | null = normalizePhone(person?.phone);
  if (!phone) {
    for (const row of sourceRows) {
      const p = normalizePhone(row?.phone);
      if (p) {
        phone = p;
        break;
      }
    }
  }
  if (!phone) {
    const raw = cleanText(person?.phone);
    if (raw) phone = raw;
  }
  if (!phone) {
    for (const row of sourceRows) {
      const raw = cleanText(row?.phone);
      if (raw) {
        phone = raw;
        break;
      }
    }
  }

  // 首选企微 userid：staff → base_sys_user → base_person_identity
  let wecomUserid: string | null = null;
  for (const row of staffs) {
    const v = cleanText(row?.qywxUserId);
    if (v) {
      wecomUserid = v;
      break;
    }
  }
  if (!wecomUserid) {
    for (const row of admins) {
      const v = cleanText(row?.qywxUserId);
      if (v) {
        wecomUserid = v;
        break;
      }
    }
  }
  if (!wecomUserid) {
    for (const it of identities) {
      if (it?.identityType !== 'wecom_userid') continue;
      const v = cleanText(it?.identityValue);
      if (v) {
        wecomUserid = v;
        break;
      }
    }
  }

  // 归属门店 / 归属经销商
  const storeSet = new Set<number>();
  const dealerSet = new Set<number>();
  const addDealerId = (raw: any) => {
    const id = positiveInt(raw);
    if (!id) return;
    dealerSet.add(id);
    const dealer = dealerById.get(id);
    if (dealer && Number(dealer.isStore) === 1) storeSet.add(id);
  };
  for (const e of experts) {
    const storeId = positiveInt(e?.storeId);
    if (storeId) {
      storeSet.add(storeId);
      const store = dealerById.get(storeId);
      const parentId = positiveInt(store?.parentId);
      if (parentId) dealerSet.add(parentId);
    }
    addDealerId(e?.dealerId);
  }
  for (const g of guides) addDealerId(g?.dealerId);
  for (const u of admins) addDealerId(u?.dealerId);
  // 统一身份 P2：汇总全部启用身份行的 dealerId（按 dealer.isStore 区分门店/经销商）
  for (const it of activeUserIdentities) addDealerId(it?.dealerId);

  // 企微部门：与 wecomorg 组织模型一致的归属部门（expert.storeId / admin.dealerId / guide.dealerId）
  const deptSet = new Set<number>();
  const addDept = (raw: any) => {
    const id = positiveInt(raw);
    if (!id) return;
    deptSet.add(id);
  };
  for (const e of experts) addDept(e?.storeId);
  for (const g of guides) addDept(g?.dealerId);
  for (const u of admins) addDept(u?.dealerId);
  // 统一身份 P2：全部启用身份行的 dealerId 一并映射企微部门
  for (const it of activeUserIdentities) addDept(it?.dealerId);
  const wecomDeptIds: string[] = [];
  for (const dealerId of deptSet) {
    const wecomDeptId = deptMapByDealer.get(dealerId);
    if (wecomDeptId && !wecomDeptIds.includes(String(wecomDeptId))) {
      wecomDeptIds.push(String(wecomDeptId));
    }
  }
  wecomDeptIds.sort((a, b) => Number(a) - Number(b));

  // 状态：主档 1 在职且未合并，且（有来源行时）至少一条来源行启用
  let status: 0 | 1;
  if (person) {
    const merged =
      Number(person.status) === 2 ||
      (positiveInt(person.mergedIntoId) ?? 0) > 0;
    if (merged) status = 0;
    else if (Number(person.status ?? 1) !== 1) status = 0;
    else if (sourceRows.length > 0)
      status = sourceRows.some(isActiveSourceRow) ? 1 : 0;
    else status = 1;
  } else {
    status = sourceRows.some(isActiveSourceRow) ? 1 : 0;
  }

  return {
    personExtId: person ? positiveInt(person.id) : null,
    name,
    phone,
    wecomUserid,
    title,
    roles,
    status,
    expertExtIds,
    guideExtIds,
    staffExtIds,
    baseUserIds,
    storeExternalIds: Array.from(storeSet).sort((a, b) => a - b),
    dealerExternalIds: Array.from(dealerSet).sort((a, b) => a - b),
    wecomDeptIds,
  };
}

/**
 * 纯聚合：把人员主档 + 各来源行 + 部门映射快照拼成投影成员列表。
 * 主档成员按 personExtId 升序在前，无主档成员按归并键升序在后。
 */
export function buildOrgProjectionMembers(
  snapshot: OrgProjectionSnapshot
): OrgProjectionMember[] {
  const persons = snapshot.persons || [];
  const identities = snapshot.identities || [];
  const staffs = snapshot.staffs || [];
  const baseUsers = snapshot.baseUsers || [];
  const experts = snapshot.experts || [];
  const guides = snapshot.guides || [];
  const dealers = snapshot.dealers || [];
  const deptMaps = snapshot.deptMaps || [];
  const userIdentities = snapshot.userIdentities || [];

  const dealerById = new Map<number, any>();
  for (const d of dealers) {
    const id = positiveInt(d?.id);
    if (id) dealerById.set(id, d);
  }
  const deptMapByDealer = new Map<number, number>();
  for (const m of deptMaps) {
    const dealerId = positiveInt(m?.dealerId);
    const wecomDeptId = positiveInt(m?.wecomDeptId);
    if (dealerId && wecomDeptId) deptMapByDealer.set(dealerId, wecomDeptId);
  }

  const personById = new Map<number, any>();
  for (const p of persons) {
    const id = positiveInt(p?.id);
    if (id) personById.set(id, p);
  }

  const bound = new Map<number, SourceBucket>();
  const ensureBucket = (pid: number): SourceBucket => {
    let b = bound.get(pid);
    if (!b) {
      b = makeBucket();
      bound.set(pid, b);
    }
    return b;
  };
  const identitiesByPerson = new Map<number, any[]>();
  for (const it of identities) {
    const pid = positiveInt(it?.personId);
    if (!pid || !personById.has(pid)) continue;
    if (!identitiesByPerson.has(pid)) identitiesByPerson.set(pid, []);
    (identitiesByPerson.get(pid) as any[]).push(it);
  }

  const orphanRows: Array<{ kind: string; row: any }> = [];
  const assignSource = (kind: string, rows: any[]) => {
    for (const row of rows) {
      const pid = positiveInt(row?.personId);
      if (pid && personById.has(pid)) {
        pushBucket(ensureBucket(pid), kind, row);
      } else {
        orphanRows.push({ kind, row });
      }
    }
  };
  assignSource('expert', experts);
  assignSource('guide', guides);
  assignSource('staff', staffs);
  assignSource('admin', baseUsers);

  // 主档匹配索引（唯一命中才把无主档来源行并入主档成员）
  const personPhoneIndex = new Map<string, Set<number>>();
  const personWecomIndex = new Map<string, Set<number>>();
  const addIndex = (
    index: Map<string, Set<number>>,
    value: string,
    pid: number
  ) => {
    if (!value) return;
    if (!index.has(value)) index.set(value, new Set<number>());
    (index.get(value) as Set<number>).add(pid);
  };
  for (const p of persons) {
    const pid = positiveInt(p?.id);
    if (!pid) continue;
    addIndex(personPhoneIndex, normalizePhone(p?.phone) || '', pid);
  }
  for (const it of identities) {
    const pid = positiveInt(it?.personId);
    if (!pid || !personById.has(pid)) continue;
    if (it?.identityType === 'phone') {
      addIndex(personPhoneIndex, normalizePhone(it?.identityValue) || '', pid);
    } else if (it?.identityType === 'wecom_userid') {
      addIndex(personWecomIndex, cleanText(it?.identityValue), pid);
    }
  }
  for (const [pid, b] of bound) {
    for (const s of b.staffs) {
      addIndex(personWecomIndex, cleanText(s?.qywxUserId), pid);
    }
    for (const u of b.admins) {
      addIndex(personWecomIndex, cleanText(u?.qywxUserId), pid);
    }
  }
  const uniqueMatch = (index: Map<string, Set<number>>, value: string) => {
    if (!value) return null;
    const hit = index.get(value);
    if (hit && hit.size === 1) return Array.from(hit)[0];
    return null;
  };

  const orphanBuckets = new Map<string, SourceBucket>();
  for (const { kind, row } of orphanRows) {
    const phone = normalizePhone(row?.phone) || '';
    const wecom = sourceWecom(kind, row);
    let matchedPid = uniqueMatch(personWecomIndex, wecom);
    if (!matchedPid) matchedPid = uniqueMatch(personPhoneIndex, phone);
    if (matchedPid) {
      pushBucket(ensureBucket(matchedPid), kind, row);
      continue;
    }
    const key = orphanGroupKey(kind, row);
    let b = orphanBuckets.get(key);
    if (!b) {
      b = makeBucket();
      orphanBuckets.set(key, b);
    }
    pushBucket(b, kind, row);
  }

  const members: OrgProjectionMember[] = [];
  const personIds = Array.from(personById.keys()).sort((a, b) => a - b);
  for (const pid of personIds) {
    const bucket = bound.get(pid) || makeBucket();
    members.push(
      buildMember({
        person: personById.get(pid),
        experts: bucket.experts,
        guides: bucket.guides,
        staffs: bucket.staffs,
        admins: bucket.admins,
        identities: identitiesByPerson.get(pid) || [],
        userIdentities,
        dealerById,
        deptMapByDealer,
      })
    );
  }
  const orphanKeys = Array.from(orphanBuckets.keys()).sort();
  for (const key of orphanKeys) {
    const bucket = orphanBuckets.get(key) as SourceBucket;
    members.push(
      buildMember({
        person: null,
        experts: bucket.experts,
        guides: bucket.guides,
        staffs: bucket.staffs,
        admins: bucket.admins,
        identities: [],
        userIdentities,
        dealerById,
        deptMapByDealer,
      })
    );
  }
  return members;
}

/**
 * 从全量快照按水位收集脏标记：任一被跟踪表 updateTime >= watermark 的行。
 * 返回脏标记及因 user_guide_store 变更受影响的 guideId 集合。
 */
export function collectOrgProjectionDirty(
  snapshot: OrgProjectionSnapshot,
  watermark: string
): OrgProjectionDirty & { guideStoreChangedGuideIds: Set<number> } {
  const dirty = emptyDirty() as OrgProjectionDirty & {
    guideStoreChangedGuideIds: Set<number>;
  };
  dirty.guideStoreChangedGuideIds = new Set<number>();
  const wm = normTimeStr(watermark);
  if (!wm) return dirty;
  const changed = (row: any) => {
    const t = normTimeStr(row?.updateTime ?? row?.updatedAt);
    return t !== '' && t >= wm;
  };
  const markSource = (kind: string, row: any, idSet: Set<number>) => {
    const id = positiveInt(row?.id);
    if (id) {
      idSet.add(id);
      dirty.orphanSourceKeys.add(`${kind}:${id}`);
    }
    const pid = positiveInt(row?.personId);
    if (pid) dirty.personIds.add(pid);
    const phone = normalizePhone(row?.phone);
    if (phone) dirty.orphanPhones.add(phone);
    const wecom = sourceWecom(kind, row);
    if (wecom) dirty.orphanWecoms.add(wecom);
  };

  for (const p of snapshot.persons || []) {
    if (!changed(p)) continue;
    const id = positiveInt(p?.id);
    if (id) dirty.personIds.add(id);
  }
  for (const it of snapshot.identities || []) {
    if (!changed(it)) continue;
    const pid = positiveInt(it?.personId);
    if (pid) dirty.personIds.add(pid);
    if (it?.identityType === 'wecom_userid') {
      const v = cleanText(it?.identityValue);
      if (v) dirty.orphanWecoms.add(v);
    } else if (it?.identityType === 'phone') {
      const p = normalizePhone(it?.identityValue);
      if (p) dirty.orphanPhones.add(p);
    }
  }
  for (const row of snapshot.experts || []) {
    if (changed(row)) markSource('expert', row, dirty.expertIds);
  }
  for (const row of snapshot.guides || []) {
    if (changed(row)) markSource('guide', row, dirty.guideIds);
  }
  for (const row of snapshot.staffs || []) {
    if (changed(row)) markSource('staff', row, dirty.staffIds);
  }
  for (const row of snapshot.baseUsers || []) {
    if (changed(row)) markSource('admin', row, dirty.baseUserIds);
  }
  // 统一身份 P2：业务身份行变化（新增/停用/改 dealerId）→ 对应账号/人员/经销商脏标记
  const adminPersonIdByUserId = new Map<number, number>();
  for (const row of snapshot.baseUsers || []) {
    const uid = positiveInt(row?.id);
    const pid = positiveInt(row?.personId);
    if (uid && pid) adminPersonIdByUserId.set(uid, pid);
  }
  for (const row of snapshot.userIdentities || []) {
    if (!changed(row)) continue;
    const uid = positiveInt(row?.userId);
    if (uid) {
      dirty.baseUserIds.add(uid);
      dirty.orphanSourceKeys.add(`admin:${uid}`);
      const pid = adminPersonIdByUserId.get(uid);
      if (pid) dirty.personIds.add(pid);
    }
    const did = positiveInt(row?.dealerId);
    if (did) dirty.dealerIds.add(did);
  }
  for (const row of snapshot.guideStores || []) {
    if (!changed(row)) continue;
    const gid = positiveInt(row?.guideId);
    if (gid) dirty.guideStoreChangedGuideIds.add(gid);
  }
  // user_guide_store 变更 → 对应美导（及按手机号/企微归并的成员）重算
  for (const gid of dirty.guideStoreChangedGuideIds) {
    dirty.guideIds.add(gid);
    dirty.orphanSourceKeys.add(`guide:${gid}`);
    const guide = (snapshot.guides || []).find(g => positiveInt(g?.id) === gid);
    if (!guide) continue;
    const pid = positiveInt(guide?.personId);
    if (pid) dirty.personIds.add(pid);
    const phone = normalizePhone(guide?.phone);
    if (phone) dirty.orphanPhones.add(phone);
  }
  for (const row of snapshot.dealers || []) {
    if (!changed(row)) continue;
    const id = positiveInt(row?.id);
    if (id) dirty.dealerIds.add(id);
  }
  for (const row of snapshot.deptMaps || []) {
    if (!changed(row)) continue;
    const id = positiveInt(row?.dealerId);
    if (id) dirty.dealerIds.add(id);
  }
  return dirty;
}

/** 成员是否命中脏标记（增量事件过滤） */
export function memberMatchesDirty(
  member: OrgProjectionMember,
  dirty: OrgProjectionDirty
): boolean {
  if (member.personExtId && dirty.personIds.has(member.personExtId)) {
    return true;
  }
  for (const id of member.expertExtIds) {
    if (dirty.expertIds.has(id) || dirty.orphanSourceKeys.has(`expert:${id}`)) {
      return true;
    }
  }
  for (const id of member.guideExtIds) {
    if (dirty.guideIds.has(id) || dirty.orphanSourceKeys.has(`guide:${id}`)) {
      return true;
    }
  }
  for (const id of member.staffExtIds) {
    if (dirty.staffIds.has(id) || dirty.orphanSourceKeys.has(`staff:${id}`)) {
      return true;
    }
  }
  for (const id of member.baseUserIds) {
    if (
      dirty.baseUserIds.has(id) ||
      dirty.orphanSourceKeys.has(`admin:${id}`)
    ) {
      return true;
    }
  }
  for (const id of member.storeExternalIds) {
    if (dirty.dealerIds.has(id)) return true;
  }
  for (const id of member.dealerExternalIds) {
    if (dirty.dealerIds.has(id)) return true;
  }
  if (member.phone && dirty.orphanPhones.has(member.phone)) return true;
  if (member.wecomUserid && dirty.orphanWecoms.has(member.wecomUserid)) {
    return true;
  }
  return false;
}

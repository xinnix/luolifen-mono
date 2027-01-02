import { normalizePhone } from './person_backfill';

/**
 * 存量身份回填纯逻辑（scripts/identity-backfill.mjs 加载 dist 产物执行）
 *
 * 对每个有效 base_person（status=1 且未合并）：
 * - 主账号：该 person 关联 base_sys_user（isDeleted!=1）中 id 最小；没有则按手机号唯一命中；
 * - 为主账号生成 base_user_identity 计划行：
 *   1) 该 person 名下全部 base_sys_user（含旧多账号）的 base_sys_user_role × dealerId/brandIds 展开；
 *   2) user_expert（EXPERT，归属 storeId/dealerId）；
 *   3) user_guide（GUIDE，dealerId/brandId）；
 * - 不改动/不停用旧重复账号（legacy 行为保持可用），并输出同一 person 多条账号的重复清单。
 */

export type PlanIdentityType = 'HQ' | 'DEALER' | 'STORE' | 'GUIDE' | 'EXPERT';

export interface BackfillIdentityRow {
  personId: number;
  primaryUserId: number;
  identityType: PlanIdentityType;
  roleId: number | null;
  dealerId: number;
  brandId: number;
  sourceTable: string;
  sourceId: number;
  label: string;
  status: number;
  sort: number;
  /** 与现有 base_user_identity 比对：insert / update / unchanged */
  action: 'insert' | 'update' | 'unchanged';
  /** update 时的现有行 id */
  existingId?: number;
}

export interface DuplicateAccountInfo {
  id: number;
  username: string;
  name: string;
  phone: string;
  status: number;
  dealerId: number;
  dealerName: string;
  roleIdList: number[];
  roleLabels: string[];
}

export interface DuplicatePersonGroup {
  personId: number;
  name: string;
  phone: string;
  accounts: DuplicateAccountInfo[];
}

export interface IdentityBackfillSnapshot {
  persons: any[];
  users: any[];
  userRoles: any[];
  experts: any[];
  guides: any[];
  dealers: any[];
  existingIdentities: any[];
}

export interface IdentityBackfillPlan {
  stats: {
    validPersons: number;
    personsWithAccount: number;
    personsWithoutAccount: number;
    personsNoPrimaryAccount: number;
    primaryByPersonId: number;
    primaryByPhone: number;
    identitiesPlanned: number;
    identitiesInsert: number;
    identitiesUpdate: number;
    identitiesUnchanged: number;
    duplicatePersons: number;
    duplicateAccounts: number;
    identitiesByType: Record<string, number>;
  };
  identities: BackfillIdentityRow[];
  duplicates: DuplicatePersonGroup[];
  skipped: Array<{
    personId: number;
    name: string;
    phone: string;
    reason: string;
  }>;
}

const ACTIVE_PERSON_STATUS = 1;

function clean(raw: any): string {
  return String(raw ?? '').trim();
}

function firstBrandIdOf(raw: any): number {
  const list = Array.isArray(raw)
    ? raw.map(String)
    : String(raw ?? '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
  for (const v of list) {
    const n = parseInt(v, 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

/** 角色名/标签 → 业务身份类型（无法识别时归 HQ） */
export function mapRoleToIdentityType(role: any): PlanIdentityType {
  const name = clean(role?.roleName || role?.name).toLowerCase();
  const label = clean(role?.roleLabel || role?.label).toLowerCase();
  const texts = [name, label].filter(Boolean);
  if (texts.some(t => t === 'self_guide' || t === '美导' || t === 'guide')) {
    return 'GUIDE';
  }
  if (
    texts.some(
      t => t === 'self_expert' || t === '美容师' || t === 'expert'
    )
  ) {
    return 'EXPERT';
  }
  if (
    texts.some(
      t =>
        t === 'dealer_op' ||
        t === 'store_manager' ||
        t === '经销商管理员' ||
        t === '经销商负责人' ||
        t === '店长' ||
        t === '门店店长'
    )
  ) {
    if (texts.some(t => t === 'store_manager' || t === '店长' || t === '门店店长')) {
      return 'STORE';
    }
    return 'DEALER';
  }
  return 'HQ';
}

function roleDisplayName(role: any): string {
  // label 是机器键（admin/dealer_op/store_manager），name 是中文显示名优先
  return clean(role?.roleName || role?.name) || clean(role?.roleLabel || role?.label);
}

function isNotDeleted(row: any): boolean {
  return Number(row?.isDeleted) !== 1;
}

function isValidPerson(person: any): boolean {
  if (Number(person?.status) !== ACTIVE_PERSON_STATUS) return false;
  if (person?.mergedIntoId != null && Number(person.mergedIntoId) > 0) {
    return false;
  }
  return true;
}

/** 从快照规划身份回填（纯函数，不写库） */
export function planIdentityBackfill(
  snapshot: IdentityBackfillSnapshot
): IdentityBackfillPlan {
  const persons = snapshot?.persons || [];
  const users = snapshot?.users || [];
  const userRoles = snapshot?.userRoles || [];
  const experts = snapshot?.experts || [];
  const guides = snapshot?.guides || [];
  const dealers = snapshot?.dealers || [];
  const existingIdentities = snapshot?.existingIdentities || [];

  const dealerMap = new Map<number, any>();
  for (const d of dealers) dealerMap.set(Number(d.id), d);

  const roleById = new Map<number, any>();
  for (const r of userRoles) {
    if (r?.roleId != null) roleById.set(Number(r.roleId), r);
  }
  const rolesByUser = new Map<number, any[]>();
  for (const r of userRoles) {
    const uid = Number(r.userId);
    if (!rolesByUser.has(uid)) rolesByUser.set(uid, []);
    rolesByUser.get(uid).push(r);
  }

  const usersByPerson = new Map<number, any[]>();
  const usersByPhone = new Map<string, any[]>();
  for (const u of users) {
    if (!isNotDeleted(u)) continue;
    const pid = Number(u.personId);
    if (Number.isFinite(pid) && pid > 0) {
      if (!usersByPerson.has(pid)) usersByPerson.set(pid, []);
      usersByPerson.get(pid).push(u);
    }
    const phone = normalizePhone(u.phone);
    if (phone) {
      if (!usersByPhone.has(phone)) usersByPhone.set(phone, []);
      usersByPhone.get(phone).push(u);
    }
  }
  for (const list of usersByPerson.values()) {
    list.sort((a, b) => Number(a.id) - Number(b.id));
  }

  const expertsByPerson = new Map<number, any[]>();
  const expertsByAdmin = new Map<number, any[]>();
  for (const e of experts) {
    if (!isNotDeleted(e)) continue;
    const pid = Number(e.personId);
    if (Number.isFinite(pid) && pid > 0) {
      if (!expertsByPerson.has(pid)) expertsByPerson.set(pid, []);
      expertsByPerson.get(pid).push(e);
    }
    const aid = Number(e.adminUserId);
    if (Number.isFinite(aid) && aid > 0) {
      if (!expertsByAdmin.has(aid)) expertsByAdmin.set(aid, []);
      expertsByAdmin.get(aid).push(e);
    }
  }
  const guidesByPerson = new Map<number, any[]>();
  const guidesByAdmin = new Map<number, any[]>();
  for (const g of guides) {
    if (!isNotDeleted(g)) continue;
    const pid = Number(g.personId);
    if (Number.isFinite(pid) && pid > 0) {
      if (!guidesByPerson.has(pid)) guidesByPerson.set(pid, []);
      guidesByPerson.get(pid).push(g);
    }
    const aid = Number(g.adminUserId);
    if (Number.isFinite(aid) && aid > 0) {
      if (!guidesByAdmin.has(aid)) guidesByAdmin.set(aid, []);
      guidesByAdmin.get(aid).push(g);
    }
  }

  // 供给角色 id（self_guide / self_expert）
  let selfGuideRoleId: number | null = null;
  let selfExpertRoleId: number | null = null;
  for (const r of userRoles) {
    const key = `${clean(r.roleName).toLowerCase()}|${clean(r.roleLabel).toLowerCase()}`;
    if (key.includes('self_guide')) selfGuideRoleId = Number(r.roleId);
    if (key.includes('self_expert')) selfExpertRoleId = Number(r.roleId);
  }

  const existingByKey = new Map<string, any>();
  for (const it of existingIdentities) {
    const key = [
      Number(it.userId || 0),
      clean(it.identityType),
      clean(it.sourceTable),
      Number(it.sourceId || 0),
      Number(it.dealerId || 0),
    ].join('|');
    existingByKey.set(key, it);
  }

  const identities: BackfillIdentityRow[] = [];
  const duplicates: DuplicatePersonGroup[] = [];
  const skipped: IdentityBackfillPlan['skipped'] = [];
  const stats: IdentityBackfillPlan['stats'] = {
    validPersons: 0,
    personsWithAccount: 0,
    personsWithoutAccount: 0,
    personsNoPrimaryAccount: 0,
    primaryByPersonId: 0,
    primaryByPhone: 0,
    identitiesPlanned: 0,
    identitiesInsert: 0,
    identitiesUpdate: 0,
    identitiesUnchanged: 0,
    duplicatePersons: 0,
    duplicateAccounts: 0,
    identitiesByType: {},
  };

  const sortedPersons = [...persons].sort(
    (a, b) => Number(a.id) - Number(b.id)
  );
  for (const person of sortedPersons) {
    if (!isValidPerson(person)) continue;
    const personId = Number(person.id);
    stats.validPersons++;

    const linkedAccounts = (usersByPerson.get(personId) || []).slice();
    const accountIds = new Set(linkedAccounts.map(u => Number(u.id)));
    let primary: any = null;
    let primarySource: 'personId' | 'phone' | null = null;
    let accounts: any[] = linkedAccounts;
    const personPhone = normalizePhone(person.phone);

    if (linkedAccounts.length > 0) {
      primary = linkedAccounts[0];
      primarySource = 'personId';
    } else if (personPhone) {
      const phoneUsers = usersByPhone.get(personPhone) || [];
      if (phoneUsers.length === 1) {
        primary = phoneUsers[0];
        primarySource = 'phone';
        accounts = [primary];
        accountIds.add(Number(primary.id));
      } else if (phoneUsers.length > 1) {
        stats.personsNoPrimaryAccount++;
        skipped.push({
          personId,
          name: clean(person.name),
          phone: personPhone,
          reason: `手机号命中多个账号(${phoneUsers
            .map(u => u.id)
            .join(',')})，未自动指定主账号`,
        });
        continue;
      }
    }

    if (!primary) {
      stats.personsWithoutAccount++;
      stats.personsNoPrimaryAccount++;
      skipped.push({
        personId,
        name: clean(person.name),
        phone: personPhone || '',
        reason: '无关联 base_sys_user 且手机号无唯一命中',
      });
      continue;
    }
    stats.personsWithAccount++;
    if (primarySource === 'personId') stats.primaryByPersonId++;
    else stats.primaryByPhone++;
    const primaryUserId = Number(primary.id);

    // 重复账号清单（同 person 多条 base_sys_user）
    if (linkedAccounts.length > 1) {
      stats.duplicatePersons++;
      stats.duplicateAccounts += linkedAccounts.length;
      duplicates.push({
        personId,
        name: clean(person.name),
        phone: personPhone || '',
        accounts: linkedAccounts.map(u => ({
          id: Number(u.id),
          username: clean(u.username),
          name: clean(u.name),
          phone: clean(u.phone),
          status: Number(u.status),
          dealerId: Number(u.dealerId || 0),
          dealerName: clean(u.dealerName),
          roleIdList: (rolesByUser.get(Number(u.id)) || []).map(r =>
            Number(r.roleId)
          ),
          roleLabels: (rolesByUser.get(Number(u.id)) || []).map(r =>
            roleDisplayName(r)
          ),
        })),
      });
    }

    const personIdentities: Omit<
      BackfillIdentityRow,
      'personId' | 'primaryUserId' | 'action' | 'existingId'
    >[] = [];

    // 1) base_sys_user_role × dealerId/brandIds 展开（所有名下账号，含旧多账号）
    for (const account of accounts) {
      const accountId = Number(account.id);
      const dealerIdRaw = Number(account.dealerId || 0);
      const dealer = dealerMap.get(dealerIdRaw);
      const brandId = firstBrandIdOf(
        dealer?.brandIds ?? account.brandIds ?? ''
      );
      const roles = rolesByUser.get(accountId) || [];
      for (const role of roles) {
        const identityType = mapRoleToIdentityType(role);
        const isDealerScoped =
          identityType === 'DEALER' || identityType === 'STORE';
        const dealerId = isDealerScoped ? dealerIdRaw : 0;
        const roleName = roleDisplayName(role) || '管理员';
        const dealerName =
          clean(dealer?.name) ||
          clean(account.dealerName) ||
          (dealerIdRaw === 1 ? '总部' : '');
        let label: string;
        if (identityType === 'HQ') {
          label = ['总部', roleName].filter(Boolean).join('·');
        } else if (identityType === 'GUIDE') {
          label = '美导';
        } else if (identityType === 'EXPERT') {
          label = '美容师';
        } else {
          label = [dealerName, roleName].filter(Boolean).join('·');
        }
        personIdentities.push({
          identityType,
          roleId: role.roleId != null ? Number(role.roleId) : null,
          dealerId,
          brandId: isDealerScoped ? brandId : 0,
          sourceTable: 'base_sys_user_role',
          sourceId: Number(role.id || 0),
          label,
          status: Number(account.status) === 0 ? 0 : 1,
          sort: 0,
        });
      }
    }

    // 2) user_expert（EXPERT，归属 storeId 优先，其次 dealerId）：personId 或 adminUserId 命中
    const personExperts = new Map<number, any>();
    for (const e of expertsByPerson.get(personId) || []) {
      personExperts.set(Number(e.id), e);
    }
    for (const aid of accountIds) {
      for (const e of expertsByAdmin.get(aid) || []) {
        personExperts.set(Number(e.id), e);
      }
    }
    for (const expert of personExperts.values()) {
      const storeId = Number(expert.storeId || 0);
      const dealerId = storeId > 0 ? storeId : Number(expert.dealerId || 0);
      const dealer = dealerMap.get(dealerId);
      personIdentities.push({
        identityType: 'EXPERT',
        roleId: selfExpertRoleId,
        dealerId,
        brandId: firstBrandIdOf(dealer?.brandIds ?? ''),
        sourceTable: 'user_expert',
        sourceId: Number(expert.id),
        label: '美容师',
        status: Number(expert.status) === 0 ? 0 : 1,
        sort: 0,
      });
    }

    // 3) user_guide（GUIDE，dealerId/brandId）：personId 或 adminUserId 命中
    const personGuides = new Map<number, any>();
    for (const g of guidesByPerson.get(personId) || []) {
      personGuides.set(Number(g.id), g);
    }
    for (const aid of accountIds) {
      for (const g of guidesByAdmin.get(aid) || []) {
        personGuides.set(Number(g.id), g);
      }
    }
    for (const guide of personGuides.values()) {
      personIdentities.push({
        identityType: 'GUIDE',
        roleId: selfGuideRoleId,
        dealerId: Number(guide.dealerId || 0),
        brandId: Number(guide.brandId || 0),
        sourceTable: 'user_guide',
        sourceId: Number(guide.id),
        label: '美导',
        status: Number(guide.status) === 0 ? 0 : 1,
        sort: 0,
      });
    }

    // 按来源稳定排序并写 plan（同键去重：保留先出现的一条）
    const seenKeys = new Set<string>();
    personIdentities.sort((a, b) => {
      if (a.identityType !== b.identityType) {
        return a.identityType.localeCompare(b.identityType);
      }
      if (a.sourceTable !== b.sourceTable) {
        return a.sourceTable.localeCompare(b.sourceTable);
      }
      return a.sourceId - b.sourceId;
    });
    let sortIdx = 0;
    for (const it of personIdentities) {
      const key = [
        primaryUserId,
        it.identityType,
        it.sourceTable,
        it.sourceId,
        it.dealerId,
      ].join('|');
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const existing = existingByKey.get(key) || null;
      let action: BackfillIdentityRow['action'] = 'insert';
      if (existing) {
        const same =
          (existing.roleId ?? null) === (it.roleId ?? null) &&
          Number(existing.brandId || 0) === it.brandId &&
          clean(existing.label) === it.label &&
          Number(existing.status ?? 1) === it.status &&
          Number(existing.sort || 0) === sortIdx;
        action = same ? 'unchanged' : 'update';
      }
      identities.push({
        personId,
        primaryUserId,
        ...it,
        sort: sortIdx++,
        action,
        existingId: existing ? Number(existing.id) : undefined,
      });
      stats.identitiesPlanned++;
      stats.identitiesByType[it.identityType] =
        (stats.identitiesByType[it.identityType] || 0) + 1;
      if (action === 'insert') stats.identitiesInsert++;
      else if (action === 'update') stats.identitiesUpdate++;
      else stats.identitiesUnchanged++;
    }
  }

  return { stats, identities, duplicates, skipped };
}

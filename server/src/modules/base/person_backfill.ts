/**
 * 人员主档（批 1）回填纯逻辑
 *
 * 不依赖数据库 / TypeORM / Midway：输入各人员源表与已有 base_person /
 * base_person_identity 快照，输出可幂等执行的计划（新建 person、回填 personId、
 * 写身份键、人工清单）。实际读写由 scripts-debug/person-master-backfill.mjs 执行。
 *
 * 口径（设计已与 owner 定稿，详见调研报告 §5）：
 *  - 手机号规范化：trim、去空白/连字符、去掉 +86/0086 前缀，校验 ^1[3-9]\d{9}$；
 *  - 公用号（shared）判定：仅由「同一规范化手机号对应多个不同 person」决定
 *    （例如跨来源/同表同号异名形成多个主档，或同号命中多条已有主档）；
 *    同号同名归并到同一 person 的不算 shared；无手机号 phoneKind=unknown；
 *    命中 dealer_dealer.phone 仅作为提示/报表信息（dealerPhones），
 *    不影响 phoneKind/isShared，也不影响自动绑定与企微认领；
 *  - 占位 unionid（admin-* / demo-* / qywx-* / 空）不参与 unionid 匹配；
 *  - 系统内置/机器人账号（username=admin、超管角色、robot/bot/system 前缀、
 *    名称含机器人、备注系统内置）打标排除，不建主档并进清单；
 *    注意 guide_ / expert_ 前缀是员工端自动供给的真实员工账号，不排除；
 *  - 只处理 personId IS NULL 的来源行，不覆盖已有值；
 *  - 种子顺序：base_sys_user → user_guide/user_expert → staff_staff → user_info；
 *  - user_info 仅 identity=expert/guide 或真实 unionid 对上已有 person 时回填，
 *    普通 C 端顾客不建 person。
 */
export type SourceTable =
  | 'base_sys_user'
  | 'user_guide'
  | 'user_expert'
  | 'staff_staff'
  | 'user_info';

export type IdentityType =
  | 'phone'
  | 'wecom_userid'
  | 'unionid'
  | 'staff_openid'
  | 'user_openid';

export type PhoneKind = 'personal' | 'shared' | 'unknown';

export type MatchRule =
  | 'phone_unique'
  | 'new_person_phone'
  | 'new_person_no_phone'
  | 'new_person_shared_phone'
  | 'shared_phone_seed'
  | 'admin_user_id'
  | 'admin_id'
  | 'qywx_unique'
  | 'wecom_unique'
  | 'unionid_unique'
  | 'identity_id';

export type ManualReasonCode =
  | 'SYSTEM_ACCOUNT'
  | 'SHARED_PHONE'
  | 'PHONE_MULTI_MATCH'
  | 'IDENTITY_MULTI_MATCH'
  | 'IDENTITY_CONFLICT'
  | 'INVALID_PHONE'
  | 'NO_PHONE'
  | 'NO_PHONE_NO_ADMIN'
  | 'ORPHAN_ADMIN'
  | 'NO_MATCH';

export interface RawBaseUser {
  id: number;
  username?: string | null;
  name?: string | null;
  phone?: string | null;
  qywxUserId?: string | null;
  remark?: string | null;
  status?: number | null;
  isDeleted?: number | null;
  /** 角色 name/label 列表（用于判定系统内置角色） */
  roleNames?: string[] | null;
  personId?: number | null;
}

export interface RawGuideRow {
  id: number;
  name?: string | null;
  phone?: string | null;
  adminUserId?: number | null;
  isDeleted?: number | null;
  personId?: number | null;
}

export interface RawExpertRow {
  id: number;
  name?: string | null;
  phone?: string | null;
  openid?: string | null;
  adminUserId?: number | null;
  isDeleted?: number | null;
  personId?: number | null;
}

export interface RawStaffRow {
  id: number;
  phone?: string | null;
  adminId?: number | null;
  qywxUserId?: string | null;
  unionid?: string | null;
  openid?: string | null;
  nickname?: string | null;
  isDeleted?: number | null;
  personId?: number | null;
}

export interface RawUserInfoRow {
  id: number;
  phone?: string | null;
  unionid?: string | null;
  identity?: string | null;
  identityId?: number | null;
  realName?: string | null;
  nickName?: string | null;
  personId?: number | null;
}

export interface ExistingPerson {
  id: number;
  name?: string | null;
  phone?: string | null;
  phoneKind?: string | null;
  status?: number | null;
  mergedIntoId?: number | null;
}

export interface ExistingIdentity {
  id?: number;
  personId: number;
  identityType: string;
  identityValue: string;
  sourceTable: string;
  sourceId: number;
  isShared?: number | null;
}

export interface BackfillInput {
  baseUsers?: RawBaseUser[];
  guides?: RawGuideRow[];
  experts?: RawExpertRow[];
  staffs?: RawStaffRow[];
  userInfos?: RawUserInfoRow[];
  /** dealer_dealer.phone（全部非空值；仅作命中提示/报表，不参与 shared 判定） */
  dealerPhones?: Array<string | null | undefined>;
  /** 现有 base_person 快照 */
  persons?: ExistingPerson[];
  /** 现有 base_person_identity 快照 */
  identities?: ExistingIdentity[];
}

export interface PlannedPerson {
  /** 临时引用 new:<序号>，apply 时插入后映射为真实 id */
  key: string;
  name: string | null;
  phone: string | null;
  phoneKind: PhoneKind;
  status: number;
  mergedIntoId: number | null;
  remark: string | null;
}

export interface PersonBinding {
  sourceTable: SourceTable;
  sourceId: number;
  /** p:<现有id> 或 new:<序号> */
  personRef: string;
  rule: MatchRule;
}

export interface PlannedIdentity {
  personRef: string;
  identityType: IdentityType;
  identityValue: string;
  sourceTable: SourceTable;
  sourceId: number;
  isPrimary: number;
  isShared: number;
  verified: number;
}

export interface ManualItem {
  sourceTable: SourceTable;
  sourceId: number;
  name: string;
  phone: string;
  reasonCode: ManualReasonCode;
  /** 已存在的 personId 候选 */
  candidatePersonIds: number[];
  /** 候选引用（含本次计划新建的 new:<序号>） */
  candidatePersonRefs: string[];
  suggestedAction: string;
}

export interface BackfillStats {
  personsCreated: number;
  personsCreatedByPhoneKind: Record<PhoneKind, number>;
  sourceTotal: number;
  bound: number;
  skippedAlreadyBound: number;
  manualCount: number;
  excludedSystem: number;
  skippedOther: number;
  byRule: Record<string, number>;
  byReason: Record<string, number>;
  manualBySource: Record<string, number>;
  /** 计划写入的 identity 行数（同一来源行可多条） */
  identityRowsPlanned: number;
  /** 计划写入的 identity 行按身份键类型分布 */
  identityByType: Record<string, number>;
}

export interface BackfillPlan {
  newPersons: PlannedPerson[];
  bindings: PersonBinding[];
  identities: PlannedIdentity[];
  manual: ManualItem[];
  stats: BackfillStats;
  /** 存量标记刷新计划（对已有 base_person / phone 身份行的 phoneKind 与 isShared 重算） */
  refresh: PersonRefreshPlan;
}

/** 已有 base_person.phoneKind 的刷新项 */
export interface PersonPhoneKindUpdate {
  personId: number;
  /** 规范化后的手机号（无有效手机号为 null） */
  phone: string | null;
  from: string;
  to: PhoneKind;
}

/** 已有 base_person_identity（phone 行）isShared 的刷新项；其他字段保持不动 */
export interface IdentitySharedUpdate {
  identityId?: number;
  personId: number;
  identityType: string;
  identityValue: string;
  sourceTable: string;
  sourceId: number;
  from: number;
  to: number;
}

export interface PersonRefreshStats {
  /** 判定为公用号的规范化手机号数量（同号多主档或同号异名） */
  sharedPhoneCount: number;
  /** 命中 dealer_dealer.phone 的已有主档数量（仅提示，不影响标记） */
  dealerHintPersons: number;
  personPhoneKindChanged: number;
  personPhoneKindBefore: Record<string, number>;
  personPhoneKindAfter: Record<string, number>;
  phoneIdentitySharedChanged: number;
  phoneIdentitySharedBefore: Record<string, number>;
  phoneIdentitySharedAfter: Record<string, number>;
}

export interface PersonRefreshPlan {
  personPhoneKind: PersonPhoneKindUpdate[];
  identityShared: IdentitySharedUpdate[];
  stats: PersonRefreshStats;
}

// ---------------------------------------------------------------------------
// 纯工具函数
// ---------------------------------------------------------------------------

/**
 * 手机号规范化：trim、去空白与连字符、去掉 +86 / 0086 前缀，
 * 校验 ^1[3-9]\d{9}$；不合法返回 null。
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let s = String(raw)
    .trim()
    .replace(/[\s\u3000\-－]/g, '');
  if (s.startsWith('+86')) {
    s = s.slice(3);
  } else if (s.startsWith('0086')) {
    s = s.slice(4);
  }
  return /^1[3-9]\d{9}$/.test(s) ? s : null;
}

/** 是否有非空手机号输入（用于区分“空”与“非空但不合法”） */
export function hasPhoneInput(raw: string | null | undefined): boolean {
  return raw != null && String(raw).trim() !== '';
}

/** 手机号脱敏：138****1234；无法识别时只保留首尾少量字符 */
export function maskPhone(raw: string | null | undefined): string {
  const s = normalizePhone(raw);
  if (s) return `${s.slice(0, 3)}****${s.slice(-4)}`;
  const t = String(raw ?? '').replace(/\s/g, '');
  if (!t) return '';
  if (t.length >= 7) return `${t.slice(0, 3)}****${t.slice(-4)}`;
  if (t.length >= 3) return `${t.slice(0, 1)}****${t.slice(-1)}`;
  return '****';
}

/** 占位 unionid（admin-* / demo-* / qywx-* / 空）不参与 unionid 匹配 */
export function isRealUnionid(raw: string | null | undefined): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  return !/^(admin-|demo-|qywx-)/i.test(s);
}

/**
 * 系统内置 / 机器人账号判定（返回原因文案；非系统账号返回 null）。
 * 仓库内没有“机器人”专用字段/角色，这里基于实际可判定字段收口；
 * 未识别的疑似内部账号会在人工清单里以 POLICY_CONFIRM 备注留给下一批口径。
 */
export function detectSystemAccount(user: RawBaseUser): string | null {
  const username = String(user.username ?? '')
    .trim()
    .toLowerCase();
  if (username === 'admin') return '内置超级管理员(username=admin)';
  if (/^(robot|bot|system|sys_bot|ai_bot)([_-]|$)/.test(username)) {
    return '机器人/系统账号(username 前缀)';
  }
  const roles = (user.roleNames ?? []).map(r => String(r ?? '').trim());
  if (
    roles.some(
      r => r === 'admin' || r === '超管' || r.toLowerCase() === 'admin'
    )
  ) {
    return '系统内置角色(超管/admin)';
  }
  if (String(user.remark ?? '').includes('系统内置')) return '备注标记系统内置';
  if (String(user.name ?? '').includes('机器人')) return '名称含机器人';
  return null;
}

function cleanText(raw: string | null | undefined): string {
  return String(raw ?? '').trim();
}

function cleanName(raw: string | null | undefined): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizePhoneKind(
  raw: string | null | undefined,
  phone: string | null
): PhoneKind {
  if (raw === 'personal' || raw === 'shared' || raw === 'unknown') return raw;
  return phone ? 'personal' : 'unknown';
}

function normalizeIdentityValue(
  type: IdentityType,
  raw: string | null | undefined
): string | null {
  if (type === 'phone') return normalizePhone(raw);
  const s = cleanText(raw);
  if (!s) return null;
  if (type === 'unionid' && !isRealUnionid(s)) return null;
  return s;
}

interface PersonView {
  name: string | null;
  phone: string | null;
  phoneKind: PhoneKind;
  status: number;
}

interface KeySpec {
  type: IdentityType;
  value: string;
  isShared?: boolean;
}

// ---------------------------------------------------------------------------
// 计划器
// ---------------------------------------------------------------------------

interface PendingSharedItem {
  table: SourceTable;
  id: number;
  name: string;
  phoneRaw: string | null | undefined;
  phone: string;
  ref: string;
}

class PersonBackfillPlanner {
  private input: BackfillInput;
  private dealerPhones = new Set<string>();
  private phoneNameSets = new Map<string, Set<string>>();
  /** 按新口径判定为公用号的规范化手机号（同号多主档或同号异名） */
  private sharedPhones = new Set<string>();
  /** 已有主档刷新后的 phoneKind（供匹配阶段使用，避免沿用旧 shared 标记） */
  private refreshedPhoneKindById = new Map<number, PhoneKind>();
  private refreshPlan: PersonRefreshPlan = {
    personPhoneKind: [],
    identityShared: [],
    stats: {
      sharedPhoneCount: 0,
      dealerHintPersons: 0,
      personPhoneKindChanged: 0,
      personPhoneKindBefore: {},
      personPhoneKindAfter: {},
      phoneIdentitySharedChanged: 0,
      phoneIdentitySharedBefore: {},
      phoneIdentitySharedAfter: {},
    },
  };

  private newPersons: PlannedPerson[] = [];
  private bindings: PersonBinding[] = [];
  private identities: PlannedIdentity[] = [];
  private manual: ManualItem[] = [];
  private stats: BackfillStats;

  /** ref -> 主档视图（含已有 p:<id> 与本次新建 new:<n>） */
  private persons = new Map<string, PersonView>();
  /** 非公用手机号 -> 候选 person refs（自动匹配用） */
  private phoneIndex = new Map<string, Set<string>>();
  /** 任意手机号 -> person refs（候选清单用） */
  private phoneAll = new Map<string, Set<string>>();
  /** `${type}:${value}` -> person refs（自动匹配用） */
  private identityIndex = new Map<string, Set<string>>();
  /** `${sourceTable}:${sourceId}` -> person ref（已绑定来源行） */
  private sourcePerson = new Map<string, string>();
  /** 已写入 identity 的去重键 `${sourceTable}:${sourceId}:${type}:${value}`（同一来源行可多条） */
  private identityRecorded = new Set<string>();

  private baseUserRef = new Map<number, string>();
  private guideRef = new Map<number, string>();
  private expertRef = new Map<number, string>();

  constructor(input: BackfillInput) {
    this.input = input;
    this.stats = {
      personsCreated: 0,
      personsCreatedByPhoneKind: { personal: 0, shared: 0, unknown: 0 },
      sourceTotal:
        (input.baseUsers?.length ?? 0) +
        (input.guides?.length ?? 0) +
        (input.experts?.length ?? 0) +
        (input.staffs?.length ?? 0) +
        (input.userInfos?.length ?? 0),
      bound: 0,
      skippedAlreadyBound: 0,
      manualCount: 0,
      excludedSystem: 0,
      skippedOther: 0,
      byRule: {},
      byReason: {},
      manualBySource: {},
      identityRowsPlanned: 0,
      identityByType: {},
    };
    this.buildSharedPhoneSets();
    this.computeRefreshPlan();
    this.initExistingPersons();
    this.initExistingIdentities();
    this.initBoundSources();
  }

  // ---------------- 初始化 ----------------

  /**
   * 计算公用号手机号集合：
   * 1) 同一规范化手机号出现 ≥2 个不同姓名（跨来源/同表同号异名，回填会形成多主档）；
   * 2) 同一规范化手机号对应 ≥2 个不同 person（主档 phone、phone 身份行、已绑定来源行）。
   * dealer_dealer.phone 不参与 shared 判定，只做提示统计。
   */
  private buildSharedPhoneSets() {
    for (const raw of this.input.dealerPhones ?? []) {
      const p = normalizePhone(raw);
      if (p) this.dealerPhones.add(p);
    }
    const addName = (phoneRaw: string | null | undefined, nameRaw: any) => {
      const p = normalizePhone(phoneRaw);
      const n = cleanName(nameRaw);
      if (!p || !n) return;
      let set = this.phoneNameSets.get(p);
      if (!set) {
        set = new Set();
        this.phoneNameSets.set(p, set);
      }
      set.add(n);
    };
    for (const u of this.input.baseUsers ?? []) {
      if (Number(u.isDeleted) === 1) continue;
      addName(u.phone, u.name);
    }
    for (const g of this.input.guides ?? []) {
      if (Number(g.isDeleted) === 1) continue;
      addName(g.phone, g.name);
    }
    for (const e of this.input.experts ?? []) {
      if (Number(e.isDeleted) === 1) continue;
      addName(e.phone, e.name);
    }
    for (const ui of this.input.userInfos ?? []) {
      const n = cleanName(ui.realName);
      if (n) addName(ui.phone, n);
    }

    // 同号对应的不同 person 集合（排除已合并主档 status=2）
    const mergedStatus = new Map<number, number>();
    for (const p of this.input.persons ?? []) {
      mergedStatus.set(Number(p.id), Number(p.status ?? 1));
    }
    const phonePersons = new Map<string, Set<number>>();
    const addPersonPhone = (
      phoneRaw: string | null | undefined,
      personId: number | null | undefined
    ) => {
      const pid = Number(personId);
      if (!Number.isFinite(pid) || pid <= 0) return;
      if (mergedStatus.get(pid) === 2) return;
      const phone = normalizePhone(phoneRaw);
      if (!phone) return;
      let set = phonePersons.get(phone);
      if (!set) {
        set = new Set();
        phonePersons.set(phone, set);
      }
      set.add(pid);
    };
    for (const p of this.input.persons ?? []) {
      if (Number(p.status ?? 1) === 2) continue;
      addPersonPhone(p.phone, p.id);
    }
    for (const it of this.input.identities ?? []) {
      if (String(it.identityType || '').trim() !== 'phone') continue;
      addPersonPhone(it.identityValue, it.personId);
    }
    const bindSources: Array<{
      personId?: number | null;
      phone?: string | null;
      isDeleted?: number | null;
    }> = [
      ...(this.input.baseUsers ?? []),
      ...(this.input.guides ?? []),
      ...(this.input.experts ?? []),
      ...(this.input.staffs ?? []),
      ...(this.input.userInfos ?? []),
    ];
    for (const row of bindSources) {
      if (Number(row.isDeleted) === 1) continue;
      addPersonPhone(row.phone, row.personId);
    }

    this.sharedPhones = new Set<string>();
    for (const [phone, names] of this.phoneNameSets) {
      if (names.size >= 2) this.sharedPhones.add(phone);
    }
    for (const [phone, ids] of phonePersons) {
      if (ids.size >= 2) this.sharedPhones.add(phone);
    }
  }

  private isSharedPhone(phone: string): boolean {
    return this.sharedPhones.has(phone);
  }

  /**
   * 计算存量标记刷新计划（纯逻辑，不写库）：
   * - 已有 base_person（跳过已合并 status=2）：按新口径重算 phoneKind；
   * - 已有 base_person_identity 的 phone 行：按新口径重算 isShared；
   *   其他身份类型与其他字段（verified/isPrimary 等）保持不动。
   */
  private computeRefreshPlan() {
    const beforeKind: Record<string, number> = {};
    const afterKind: Record<string, number> = {};
    const kindUpdates: PersonPhoneKindUpdate[] = [];
    let dealerHintPersons = 0;

    for (const p of this.input.persons ?? []) {
      const pid = Number(p.id);
      const phone = normalizePhone(p.phone);
      const rawKind = String(p.phoneKind ?? '').trim();
      const currentKind = rawKind || (phone ? 'personal' : 'unknown');
      beforeKind[currentKind] = (beforeKind[currentKind] ?? 0) + 1;
      if (Number(p.status ?? 1) === 2) {
        // 已合并主档不参与标记刷新
        afterKind[currentKind] = (afterKind[currentKind] ?? 0) + 1;
        this.refreshedPhoneKindById.set(
          pid,
          normalizePhoneKind(p.phoneKind, phone)
        );
        continue;
      }
      if (phone && this.dealerPhones.has(phone)) dealerHintPersons++;
      const nextKind: PhoneKind = !phone
        ? 'unknown'
        : this.sharedPhones.has(phone)
        ? 'shared'
        : 'personal';
      afterKind[nextKind] = (afterKind[nextKind] ?? 0) + 1;
      this.refreshedPhoneKindById.set(pid, nextKind);
      if (currentKind !== nextKind) {
        kindUpdates.push({
          personId: pid,
          phone,
          from: currentKind,
          to: nextKind,
        });
      }
    }

    const beforeShared: Record<string, number> = {};
    const afterShared: Record<string, number> = {};
    const identityUpdates: IdentitySharedUpdate[] = [];
    for (const it of this.input.identities ?? []) {
      if (String(it.identityType || '').trim() !== 'phone') continue;
      const value = normalizePhone(it.identityValue);
      const from = Number(it.isShared ?? 0) === 1 ? 1 : 0;
      beforeShared[String(from)] = (beforeShared[String(from)] ?? 0) + 1;
      if (!value) {
        // 非法手机号身份行无法按手机号判定，保持原值
        afterShared[String(from)] = (afterShared[String(from)] ?? 0) + 1;
        continue;
      }
      const to = this.sharedPhones.has(value) ? 1 : 0;
      afterShared[String(to)] = (afterShared[String(to)] ?? 0) + 1;
      if (from !== to) {
        identityUpdates.push({
          identityId: it.id,
          personId: Number(it.personId),
          identityType: 'phone',
          identityValue: value,
          sourceTable: String(it.sourceTable || ''),
          sourceId: Number(it.sourceId),
          from,
          to,
        });
      }
    }

    this.refreshPlan = {
      personPhoneKind: kindUpdates,
      identityShared: identityUpdates,
      stats: {
        sharedPhoneCount: this.sharedPhones.size,
        dealerHintPersons,
        personPhoneKindChanged: kindUpdates.length,
        personPhoneKindBefore: beforeKind,
        personPhoneKindAfter: afterKind,
        phoneIdentitySharedChanged: identityUpdates.length,
        phoneIdentitySharedBefore: beforeShared,
        phoneIdentitySharedAfter: afterShared,
      },
    };
  }

  private initExistingPersons() {
    for (const p of this.input.persons ?? []) {
      const ref = `p:${p.id}`;
      const phone = normalizePhone(p.phone) ?? (cleanText(p.phone) || null);
      // 使用刷新后的 phoneKind，避免存量旧 shared 标记影响本次匹配
      const phoneKind =
        this.refreshedPhoneKindById.get(Number(p.id)) ??
        normalizePhoneKind(p.phoneKind, phone);
      const status = Number(p.status ?? 1);
      this.persons.set(ref, {
        name: cleanText(p.name) || null,
        phone,
        phoneKind,
        status,
      });
      if (status === 2) continue; // 已合并主档不参与匹配
      if (phone) {
        this.addPhoneAll(phone, ref);
        if (phoneKind !== 'shared') this.addPhoneIndex(phone, ref);
      }
    }
  }

  private initExistingIdentities() {
    for (const it of this.input.identities ?? []) {
      const ref = `p:${it.personId}`;
      const p = this.persons.get(ref);
      if (!p || p.status === 2) continue;
      const type = cleanText(it.identityType) as IdentityType;
      if (!isKnownIdentityType(type)) continue;
      const value = normalizeIdentityValue(type, it.identityValue);
      if (!value) continue;
      if (
        type === 'phone' &&
        (p.phoneKind === 'shared' || this.isSharedPhone(value))
      ) {
        this.addPhoneAll(value, ref);
        continue;
      }
      this.registerIndexKey(type, value, ref);
    }
  }

  private initBoundSources() {
    const markBound = (
      table: SourceTable,
      id: number,
      personId: number | null | undefined
    ): string | null => {
      if (personId == null || Number(personId) <= 0) return null;
      const ref = `p:${Number(personId)}`;
      const srcKey = `${table}:${id}`;
      this.sourcePerson.set(srcKey, ref);
      return ref;
    };
    const indexIfActive = (ref: string | null, keys: KeySpec[]) => {
      if (!ref) return;
      const p = this.persons.get(ref);
      if (!p || p.status === 2) return;
      for (const k of keys) {
        const v = normalizeIdentityValue(k.type, k.value);
        if (!v) continue;
        if (k.type === 'phone') {
          if (k.isShared || this.isSharedPhone(v)) {
            this.addPhoneAll(v, ref);
            continue;
          }
        }
        this.registerIndexKey(k.type, v, ref);
      }
    };

    for (const u of this.input.baseUsers ?? []) {
      const ref = markBound('base_sys_user', u.id, u.personId);
      if (!ref) continue;
      this.baseUserRef.set(u.id, ref);
      indexIfActive(ref, [
        { type: 'phone', value: u.phone || '' },
        { type: 'wecom_userid', value: u.qywxUserId || '' },
      ]);
    }
    for (const g of this.input.guides ?? []) {
      const ref = markBound('user_guide', g.id, g.personId);
      if (!ref) continue;
      this.guideRef.set(g.id, ref);
      indexIfActive(ref, [{ type: 'phone', value: g.phone || '' }]);
    }
    for (const e of this.input.experts ?? []) {
      const ref = markBound('user_expert', e.id, e.personId);
      if (!ref) continue;
      this.expertRef.set(e.id, ref);
      indexIfActive(ref, [
        { type: 'phone', value: e.phone || '' },
        { type: 'user_openid', value: e.openid || '' },
      ]);
    }
    for (const s of this.input.staffs ?? []) {
      const ref = markBound('staff_staff', s.id, s.personId);
      if (!ref) continue;
      indexIfActive(ref, [
        { type: 'phone', value: s.phone || '' },
        { type: 'wecom_userid', value: s.qywxUserId || '' },
        { type: 'unionid', value: s.unionid || '' },
        { type: 'staff_openid', value: s.openid || '' },
      ]);
    }
    for (const ui of this.input.userInfos ?? []) {
      const ref = markBound('user_info', ui.id, ui.personId);
      if (!ref) continue;
      indexIfActive(ref, [
        { type: 'phone', value: ui.phone || '' },
        { type: 'unionid', value: ui.unionid || '' },
      ]);
    }
  }

  // ---------------- 索引与基础操作 ----------------

  private addPhoneAll(phone: string, ref: string) {
    let set = this.phoneAll.get(phone);
    if (!set) {
      set = new Set();
      this.phoneAll.set(phone, set);
    }
    set.add(ref);
  }

  private addPhoneIndex(phone: string, ref: string) {
    if (this.isSharedPhone(phone)) {
      this.addPhoneAll(phone, ref);
      return;
    }
    let set = this.phoneIndex.get(phone);
    if (!set) {
      set = new Set();
      this.phoneIndex.set(phone, set);
    }
    set.add(ref);
  }

  private addIdentityIndex(type: IdentityType, value: string, ref: string) {
    const k = `${type}:${value}`;
    let set = this.identityIndex.get(k);
    if (!set) {
      set = new Set();
      this.identityIndex.set(k, set);
    }
    set.add(ref);
  }

  private registerIndexKey(type: IdentityType, value: string, ref: string) {
    if (type === 'phone') {
      const p = this.persons.get(ref);
      if ((p && p.phoneKind === 'shared') || this.isSharedPhone(value)) {
        this.addPhoneAll(value, ref);
        return;
      }
      this.addPhoneAll(value, ref);
      this.addPhoneIndex(value, ref);
      this.addIdentityIndex('phone', value, ref);
      return;
    }
    this.addIdentityIndex(type, value, ref);
  }

  private getPhoneCandidates(phone: string): string[] {
    return Array.from(this.phoneIndex.get(phone) ?? []);
  }

  private getIndexCandidates(type: IdentityType, value: string): string[] {
    if (type === 'phone') return this.getPhoneCandidates(value);
    return Array.from(this.identityIndex.get(`${type}:${value}`) ?? []);
  }

  private createPerson(
    table: SourceTable,
    sourceId: number,
    name: string,
    phone: string | null,
    phoneKind: PhoneKind,
    rule: MatchRule
  ): string {
    const key = `new:${this.newPersons.length + 1}`;
    this.newPersons.push({
      key,
      name: name || null,
      phone: phone || null,
      phoneKind,
      status: 1,
      mergedIntoId: null,
      remark: `人员主档回填 来源:${table}#${sourceId} 规则:${rule}`,
    });
    this.persons.set(key, {
      name: name || null,
      phone: phone || null,
      phoneKind,
      status: 1,
    });
    if (phone) {
      this.addPhoneAll(phone, key);
      if (phoneKind !== 'shared') this.addPhoneIndex(phone, key);
    }
    this.stats.personsCreated++;
    this.stats.personsCreatedByPhoneKind[phoneKind]++;
    return key;
  }

  private bind(
    table: SourceTable,
    sourceId: number,
    ref: string,
    rule: MatchRule
  ) {
    this.sourcePerson.set(`${table}:${sourceId}`, ref);
    this.bindings.push({ sourceTable: table, sourceId, personRef: ref, rule });
    this.stats.bound++;
    this.stats.byRule[rule] = (this.stats.byRule[rule] ?? 0) + 1;
    if (table === 'base_sys_user') this.baseUserRef.set(sourceId, ref);
    if (table === 'user_guide') this.guideRef.set(sourceId, ref);
    if (table === 'user_expert') this.expertRef.set(sourceId, ref);
  }

  private recordIdentity(
    table: SourceTable,
    sourceId: number,
    ref: string,
    type: IdentityType,
    value: string,
    isShared = false,
    verified = true
  ) {
    const norm = normalizeIdentityValue(type, value);
    if (!norm) return;
    const dedupeKey = `${table}:${sourceId}:${type}:${norm}`;
    if (this.identityRecorded.has(dedupeKey)) return;
    this.identityRecorded.add(dedupeKey);
    this.identities.push({
      personRef: ref,
      identityType: type,
      identityValue: norm,
      sourceTable: table,
      sourceId,
      isPrimary: type === 'phone' ? 1 : 0,
      isShared: isShared ? 1 : 0,
      verified: verified ? 1 : 0,
    });
    this.stats.identityRowsPlanned++;
    this.stats.identityByType[type] =
      (this.stats.identityByType[type] ?? 0) + 1;
  }

  /**
   * 绑定后挂接身份键：同一来源行的所有适用外部标识都各写一条 identity
   * （phone / wecom_userid / unionid / openid 等，按 (sourceTable, sourceId,
   * identityType, identityValue) 去重）；先查冲突（指向其他 person 则进人工清单、
   * 不写索引，identity 以 verified=0 记录以便审计显性化冲突）。
   */
  private attachKeys(
    table: SourceTable,
    sourceId: number,
    ref: string,
    keys: KeySpec[],
    name: string,
    phoneRaw: string | null | undefined
  ) {
    const seen = new Set<string>();
    for (const spec of keys) {
      const value = normalizeIdentityValue(spec.type, spec.value);
      if (!value) continue;
      const dedupe = `${spec.type}:${value}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);

      if (spec.type === 'phone' && spec.isShared) {
        // 公用号：不进自动匹配索引，仅保留候选清单可见并记录身份（isShared=1）
        this.addPhoneAll(value, ref);
        this.recordIdentity(table, sourceId, ref, 'phone', value, true);
        continue;
      }

      const others = this.getIndexCandidates(spec.type, value).filter(
        r => r !== ref
      );
      if (others.length > 0) {
        this.addManual(
          table,
          sourceId,
          name,
          phoneRaw,
          'IDENTITY_CONFLICT',
          [ref, ...others],
          `人工核对 ${spec.type} 身份键归属（已指向其他人员主档，本键未写入索引）`
        );
        this.recordIdentity(
          table,
          sourceId,
          ref,
          spec.type,
          value,
          false,
          false
        );
        continue;
      }
      this.registerIndexKey(spec.type, value, ref);
      this.recordIdentity(table, sourceId, ref, spec.type, value, false);
    }
  }

  private refsToIds(refs: string[]): number[] {
    const ids: number[] = [];
    for (const r of refs) {
      const m = /^p:(\d+)$/.exec(r);
      if (m) ids.push(Number(m[1]));
    }
    return ids;
  }

  private addManual(
    table: SourceTable,
    sourceId: number,
    name: string,
    phoneRaw: string | null | undefined,
    reasonCode: ManualReasonCode,
    candidateRefs: string[],
    suggestedAction: string
  ) {
    const refs = Array.from(new Set(candidateRefs));
    this.manual.push({
      sourceTable: table,
      sourceId,
      name: name || '',
      phone: maskPhone(phoneRaw),
      reasonCode,
      candidatePersonIds: this.refsToIds(refs),
      candidatePersonRefs: refs,
      suggestedAction,
    });
    this.stats.manualCount++;
    this.stats.byReason[reasonCode] =
      (this.stats.byReason[reasonCode] ?? 0) + 1;
    this.stats.manualBySource[table] =
      (this.stats.manualBySource[table] ?? 0) + 1;
  }

  // ---------------- 各来源回填 ----------------

  run(): BackfillPlan {
    this.processBaseUsers();
    this.processProfiles('user_guide', this.input.guides ?? []);
    this.processProfiles('user_expert', this.input.experts ?? []);
    this.processStaffs();
    this.processUserInfos();

    const order: Record<string, number> = {
      base_sys_user: 0,
      user_guide: 1,
      user_expert: 2,
      staff_staff: 3,
      user_info: 4,
    };
    this.manual.sort(
      (a, b) =>
        (order[a.sourceTable] ?? 9) - (order[b.sourceTable] ?? 9) ||
        a.sourceId - b.sourceId
    );

    return {
      newPersons: this.newPersons,
      bindings: this.bindings,
      identities: this.identities,
      manual: this.manual,
      stats: this.stats,
      refresh: this.refreshPlan,
    };
  }

  private processBaseUsers() {
    const table: SourceTable = 'base_sys_user';
    const pendingShared: PendingSharedItem[] = [];

    for (const u of this.input.baseUsers ?? []) {
      const srcKey = `${table}:${u.id}`;
      if (this.sourcePerson.has(srcKey)) {
        this.stats.skippedAlreadyBound++;
        continue;
      }
      const displayName = cleanName(u.name) || cleanText(u.username);

      const systemReason = detectSystemAccount(u);
      if (systemReason) {
        this.stats.excludedSystem++;
        this.addManual(
          table,
          u.id,
          displayName,
          u.phone,
          'SYSTEM_ACCOUNT',
          [],
          `跳过（${systemReason}，不建人员主档）`
        );
        continue;
      }

      const phone = normalizePhone(u.phone);
      const hasPhone = hasPhoneInput(u.phone);
      const qywx = cleanText(u.qywxUserId);
      let ref: string | null = null;

      if (phone) {
        if (this.isSharedPhone(phone)) {
          // 公用号：同号异名或同号对应多个主档，不跨账号合并；各账号独立建共享主档并进人工清单
          ref = this.createPerson(
            table,
            u.id,
            displayName,
            phone,
            'shared',
            'new_person_shared_phone'
          );
          this.bind(table, u.id, ref, 'shared_phone_seed');
          this.attachKeys(
            table,
            u.id,
            ref,
            [
              { type: 'phone', value: phone, isShared: true },
              { type: 'wecom_userid', value: qywx },
            ],
            displayName,
            u.phone
          );
          pendingShared.push({
            table,
            id: u.id,
            name: displayName,
            phoneRaw: u.phone,
            phone,
            ref,
          });
          continue;
        }

        const cands = this.getPhoneCandidates(phone);
        if (cands.length > 1) {
          this.addManual(
            table,
            u.id,
            displayName,
            u.phone,
            'PHONE_MULTI_MATCH',
            cands,
            '人工指定归属人员主档（同手机号命中多个主档）'
          );
          continue;
        }
        if (cands.length === 1) {
          ref = cands[0];
          this.bind(table, u.id, ref, 'phone_unique');
        } else {
          ref = this.createPerson(
            table,
            u.id,
            displayName,
            phone,
            'personal',
            'new_person_phone'
          );
          this.bind(table, u.id, ref, 'new_person_phone');
        }
        this.attachKeys(
          table,
          u.id,
          ref,
          [
            { type: 'phone', value: phone },
            { type: 'wecom_userid', value: qywx },
          ],
          displayName,
          u.phone
        );
        continue;
      }

      if (hasPhone) {
        // 非空但手机号不合法：优先按企微 userid 唯一命中，其余留人工修正
        if (qywx) {
          const wc = this.getIndexCandidates('wecom_userid', qywx);
          if (wc.length === 1) {
            ref = wc[0];
            this.bind(table, u.id, ref, 'wecom_unique');
            this.attachKeys(
              table,
              u.id,
              ref,
              [{ type: 'wecom_userid', value: qywx }],
              displayName,
              u.phone
            );
          } else if (wc.length > 1) {
            this.addManual(
              table,
              u.id,
              displayName,
              u.phone,
              'IDENTITY_MULTI_MATCH',
              wc,
              '人工核对企微 userid 与人员主档归属'
            );
            continue;
          }
        }
        this.addManual(
          table,
          u.id,
          displayName,
          u.phone,
          'INVALID_PHONE',
          ref ? [ref] : [],
          '修正为规范 11 位手机号后重跑（当前手机号不参与匹配）'
        );
        continue;
      }

      // 无手机号：有企微 userid 先按企微唯一命中，否则建未知手机号主档
      if (qywx) {
        const wc = this.getIndexCandidates('wecom_userid', qywx);
        if (wc.length > 1) {
          this.addManual(
            table,
            u.id,
            displayName,
            u.phone,
            'IDENTITY_MULTI_MATCH',
            wc,
            '人工核对企微 userid 与人员主档归属'
          );
          continue;
        }
        if (wc.length === 1) {
          ref = wc[0];
          this.bind(table, u.id, ref, 'wecom_unique');
        } else {
          ref = this.createPerson(
            table,
            u.id,
            displayName,
            null,
            'unknown',
            'new_person_no_phone'
          );
          this.bind(table, u.id, ref, 'new_person_no_phone');
        }
        this.attachKeys(
          table,
          u.id,
          ref,
          [{ type: 'wecom_userid', value: qywx }],
          displayName,
          u.phone
        );
      } else {
        ref = this.createPerson(
          table,
          u.id,
          displayName,
          null,
          'unknown',
          'new_person_no_phone'
        );
        this.bind(table, u.id, ref, 'new_person_no_phone');
      }
    }

    // 公用号分组人工清单：列出同手机号的所有主档候选（含刚新建的）
    for (const item of pendingShared) {
      const cands = Array.from(this.phoneAll.get(item.phone) ?? []);
      this.addManual(
        item.table,
        item.id,
        item.name,
        item.phoneRaw,
        'SHARED_PHONE',
        cands,
        '确认公用手机号归属（同号异名或同号对应多个主档，未自动跨账号绑定）'
      );
    }
  }

  private processProfiles(
    table: 'user_guide' | 'user_expert',
    rows: Array<RawGuideRow | RawExpertRow>
  ) {
    for (const row of rows) {
      const srcKey = `${table}:${row.id}`;
      if (this.sourcePerson.has(srcKey)) {
        this.stats.skippedAlreadyBound++;
        continue;
      }
      const displayName = cleanName(row.name);
      const phone = normalizePhone(row.phone);
      const hasPhone = hasPhoneInput(row.phone);
      let ref: string | null = null;

      // 1) 直接外键 adminUserId → base_sys_user.personId
      if (row.adminUserId) {
        const adminRef = this.baseUserRef.get(Number(row.adminUserId));
        if (adminRef) {
          ref = adminRef;
          this.bind(table, row.id, ref, 'admin_user_id');
        }
      }

      // 2) 手机号唯一命中 / 新建 person
      if (!ref) {
        if (phone) {
          if (this.isSharedPhone(phone)) {
            this.addManual(
              table,
              row.id,
              displayName,
              row.phone,
              'SHARED_PHONE',
              Array.from(this.phoneAll.get(phone) ?? []),
              '人工确认公用手机号归属（公用号不自动绑定）'
            );
            continue;
          }
          const cands = this.getPhoneCandidates(phone);
          if (cands.length > 1) {
            this.addManual(
              table,
              row.id,
              displayName,
              row.phone,
              'PHONE_MULTI_MATCH',
              cands,
              '人工指定归属人员主档（同手机号命中多个主档）'
            );
            continue;
          }
          if (cands.length === 1) {
            ref = cands[0];
            this.bind(table, row.id, ref, 'phone_unique');
          } else {
            ref = this.createPerson(
              table,
              row.id,
              displayName,
              phone,
              'personal',
              'new_person_phone'
            );
            this.bind(table, row.id, ref, 'new_person_phone');
          }
        } else if (hasPhone) {
          this.addManual(
            table,
            row.id,
            displayName,
            row.phone,
            'INVALID_PHONE',
            [],
            '修正为规范 11 位手机号后重跑（当前手机号不参与匹配）'
          );
          continue;
        } else {
          this.addManual(
            table,
            row.id,
            displayName,
            row.phone,
            'NO_PHONE',
            [],
            '补充手机号或在管理端人工指认管理员账号'
          );
          continue;
        }
      }

      const keys: KeySpec[] = [];
      if (phone) {
        keys.push({
          type: 'phone',
          value: phone,
          isShared: this.isSharedPhone(phone),
        });
      }
      if (table === 'user_expert') {
        const openid = cleanText((row as RawExpertRow).openid);
        if (openid) keys.push({ type: 'user_openid', value: openid });
      }
      if (keys.length > 0) {
        this.attachKeys(table, row.id, ref, keys, displayName, row.phone);
      }
    }
  }

  private processStaffs() {
    const table: SourceTable = 'staff_staff';
    for (const s of this.input.staffs ?? []) {
      const srcKey = `${table}:${s.id}`;
      if (this.sourcePerson.has(srcKey)) {
        this.stats.skippedAlreadyBound++;
        continue;
      }
      const displayName = cleanName(s.nickname);
      const phone = normalizePhone(s.phone);
      const hasPhone = hasPhoneInput(s.phone);
      const qywx = cleanText(s.qywxUserId);
      const unionidRaw = cleanText(s.unionid);
      const unionid = isRealUnionid(unionidRaw) ? unionidRaw : '';
      const openid = cleanText(s.openid);

      let ref: string | null = null;
      let rule: MatchRule | null = null;
      let matchedKey: KeySpec | null = null;

      // adminId 直接键
      if (s.adminId != null && Number(s.adminId) > 0) {
        const adminRef = this.baseUserRef.get(Number(s.adminId));
        if (adminRef) {
          ref = adminRef;
          rule = 'admin_id';
        } else {
          // 指向不存在/已豁免系统账号的管理员：记录异常但仍继续走后续匹配
          this.addManual(
            table,
            s.id,
            displayName,
            s.phone,
            'ORPHAN_ADMIN',
            [],
            '人工核对 adminId（对应管理员不存在、为系统账号或未建主档）'
          );
        }
      }

      // 企微 userid
      if (!ref && qywx) {
        const cands = this.getIndexCandidates('wecom_userid', qywx);
        if (cands.length > 1) {
          this.addManual(
            table,
            s.id,
            displayName,
            s.phone,
            'IDENTITY_MULTI_MATCH',
            cands,
            '人工核对企微 userid 与人员主档归属'
          );
          continue;
        }
        if (cands.length === 1) {
          ref = cands[0];
          rule = 'qywx_unique';
          matchedKey = { type: 'wecom_userid', value: qywx };
        }
      }

      // 真实 unionid（占位值不参与）
      if (!ref && unionid) {
        const cands = this.getIndexCandidates('unionid', unionid);
        if (cands.length > 1) {
          this.addManual(
            table,
            s.id,
            displayName,
            s.phone,
            'IDENTITY_MULTI_MATCH',
            cands,
            '人工核对 unionid 与人员主档归属'
          );
          continue;
        }
        if (cands.length === 1) {
          ref = cands[0];
          rule = 'unionid_unique';
          matchedKey = { type: 'unionid', value: unionid };
        }
      }

      // 手机号唯一命中 / 新建 person
      if (!ref) {
        if (phone) {
          if (this.isSharedPhone(phone)) {
            this.addManual(
              table,
              s.id,
              displayName,
              s.phone,
              'SHARED_PHONE',
              Array.from(this.phoneAll.get(phone) ?? []),
              '人工确认公用手机号归属（公用号不自动绑定）'
            );
            continue;
          }
          const cands = this.getPhoneCandidates(phone);
          if (cands.length > 1) {
            this.addManual(
              table,
              s.id,
              displayName,
              s.phone,
              'PHONE_MULTI_MATCH',
              cands,
              '人工指定归属人员主档（同手机号命中多个主档）'
            );
            continue;
          }
          if (cands.length === 1) {
            ref = cands[0];
            rule = 'phone_unique';
          } else {
            ref = this.createPerson(
              table,
              s.id,
              displayName,
              phone,
              'personal',
              'new_person_phone'
            );
            rule = 'new_person_phone';
          }
        } else if (hasPhone) {
          this.addManual(
            table,
            s.id,
            displayName,
            s.phone,
            'INVALID_PHONE',
            [],
            '修正为规范 11 位手机号后重跑（当前手机号不参与匹配）'
          );
          continue;
        } else {
          const hasAdminId = s.adminId != null && Number(s.adminId) > 0;
          this.addManual(
            table,
            s.id,
            displayName,
            s.phone,
            hasAdminId ? 'NO_PHONE' : 'NO_PHONE_NO_ADMIN',
            [],
            '空手机号且无法自动命中，人工建档或绑定人员主档'
          );
          continue;
        }
      }

      this.bind(table, s.id, ref, rule as MatchRule);

      const keys: KeySpec[] = [];
      if (matchedKey) keys.push(matchedKey);
      if (phone) {
        keys.push({
          type: 'phone',
          value: phone,
          isShared: this.isSharedPhone(phone),
        });
      }
      if (qywx) keys.push({ type: 'wecom_userid', value: qywx });
      if (unionid) keys.push({ type: 'unionid', value: unionid });
      if (openid) keys.push({ type: 'staff_openid', value: openid });
      this.attachKeys(table, s.id, ref, keys, displayName, s.phone);
    }
  }

  private processUserInfos() {
    const table: SourceTable = 'user_info';
    for (const ui of this.input.userInfos ?? []) {
      const srcKey = `${table}:${ui.id}`;
      if (this.sourcePerson.has(srcKey)) {
        this.stats.skippedAlreadyBound++;
        continue;
      }
      const ident = cleanText(ui.identity) || 'user';
      const isStaffIdentity = ident === 'expert' || ident === 'guide';
      const unionidRaw = cleanText(ui.unionid);
      const unionid = isRealUnionid(unionidRaw) ? unionidRaw : '';
      const phone = normalizePhone(ui.phone);
      const hasPhone = hasPhoneInput(ui.phone);
      const displayName = cleanName(ui.realName) || cleanText(ui.nickName);

      let ref: string | null = null;
      let rule: MatchRule | null = null;
      let matchedKey: KeySpec | null = null;

      // 1) identity=expert/guide 且 identityId 指向已回填的专家/美导档案
      if (isStaffIdentity && ui.identityId) {
        const target =
          ident === 'expert'
            ? this.expertRef.get(Number(ui.identityId))
            : this.guideRef.get(Number(ui.identityId));
        if (target) {
          ref = target;
          rule = 'identity_id';
        }
      }

      // 2) 真实 unionid 唯一命中已存在 person（员工与普通顾客都适用）
      if (!ref && unionid) {
        const cands = this.getIndexCandidates('unionid', unionid);
        if (cands.length > 1) {
          this.addManual(
            table,
            ui.id,
            displayName,
            ui.phone,
            'IDENTITY_MULTI_MATCH',
            cands,
            '人工核对 unionid 与人员主档归属'
          );
          continue;
        }
        if (cands.length === 1) {
          ref = cands[0];
          rule = 'unionid_unique';
          matchedKey = { type: 'unionid', value: unionid };
        }
      }

      // 3) 员工/导购身份：按手机号唯一命中（公用号不自动绑定）
      if (!ref && isStaffIdentity) {
        if (phone) {
          if (!this.isSharedPhone(phone)) {
            const cands = this.getPhoneCandidates(phone);
            if (cands.length > 1) {
              this.addManual(
                table,
                ui.id,
                displayName,
                ui.phone,
                'PHONE_MULTI_MATCH',
                cands,
                '人工指定归属人员主档（同手机号命中多个主档）'
              );
              continue;
            }
            if (cands.length === 1) {
              ref = cands[0];
              rule = 'phone_unique';
              matchedKey = { type: 'phone', value: phone };
            }
          }
        } else if (hasPhone) {
          this.addManual(
            table,
            ui.id,
            displayName,
            ui.phone,
            'INVALID_PHONE',
            [],
            '修正为规范 11 位手机号后重跑（当前手机号不参与匹配）'
          );
          continue;
        }
      }

      if (!ref) {
        if (isStaffIdentity) {
          this.addManual(
            table,
            ui.id,
            displayName,
            ui.phone,
            'NO_MATCH',
            [],
            '人工核对 user_info.identity/identityId 与人员主档对应关系'
          );
        } else {
          // 普通 C 端顾客不建 person
          this.stats.skippedOther++;
        }
        continue;
      }

      this.bind(table, ui.id, ref, rule as MatchRule);

      const keys: KeySpec[] = [];
      if (matchedKey) keys.push(matchedKey);
      if (phone) {
        keys.push({
          type: 'phone',
          value: phone,
          isShared: this.isSharedPhone(phone),
        });
      }
      if (unionid) keys.push({ type: 'unionid', value: unionid });
      this.attachKeys(table, ui.id, ref, keys, displayName, ui.phone);
    }
  }
}

function isKnownIdentityType(type: string): type is IdentityType {
  return (
    type === 'phone' ||
    type === 'wecom_userid' ||
    type === 'unionid' ||
    type === 'staff_openid' ||
    type === 'user_openid'
  );
}

/**
 * 入口：根据快照生成可幂等执行的回填计划（不写库）。
 */
export function planPersonBackfill(input: BackfillInput): BackfillPlan {
  return new PersonBackfillPlanner(input).run();
}

// ---------------------------------------------------------------------------
// 人员映射导出（供 meiliclub 侧批 2 回填消费）
// ---------------------------------------------------------------------------

/** 导出文件中的单个人员映射条目（字段顺序固定，便于 diff 与消费） */
export interface PersonExportEntry {
  /** base_person.id；dry-run 模式下本次计划新建人员尚未入库，为 null */
  personId: number | null;
  personName: string;
  /** 主手机号（规范化 11 位；无则为 null） */
  phone: string | null;
  /** 企微成员 userid；取值优先级见 PersonExportDocument.fields */
  wecomUserid: string | null;
  /** 绑定到该 person 的 user_expert.id 列表（升序） */
  expertIds: number[];
  guideIds: number[];
  staffIds: number[];
  baseUserIds: number[];
}

/** 导出文档（UTF-8 JSON，顶层含格式/编码/字段说明元数据） */
export interface PersonExportDocument {
  format: 'luolifen-person-map';
  version: 1;
  encoding: 'UTF-8';
  generatedAt: string;
  mode: 'apply' | 'dry-run';
  source: 'luolifen-mono base_person';
  note: string;
  fields: Record<string, string>;
  persons: PersonExportEntry[];
}

export interface PersonExportOptions {
  /** apply：已写库并带 refToId 解析；dry-run：仅预览，计划新建人员 personId=null */
  mode?: 'apply' | 'dry-run';
  /** 临时引用（new:<序号> / p:<id>）→ 真实 personId；apply 后传入 insertId 映射 */
  refToId?: Map<string, number> | Record<string, number>;
  /** 生成时间 'YYYY-MM-DD HH:mm:ss'（默认调用时当前时间） */
  generatedAt?: string;
}

const PERSON_EXPORT_FIELDS: Record<string, string> = {
  personId: '人员主档ID（base_person.id）；dry-run 模式下计划新建人员为 null',
  personName: '姓名（base_person.name，空串表示无姓名）',
  phone: '主手机号（base_person.phone，规范化 11 位；无则为 null）',
  wecomUserid:
    '企微成员 userid：优先 staff_staff.qywxUserId（staffIds 升序首个非空），其次 base_sys_user.qywxUserId（baseUserIds 升序首个非空），再次 base_person_identity.identityType=wecom_userid；无则为 null',
  expertIds:
    '绑定的 user_expert.id 列表（升序，含停用/软删来源行，便于历史映射）',
  guideIds: '绑定的 user_guide.id 列表（升序）',
  staffIds: '绑定的 staff_staff.id 列表（升序）',
  baseUserIds: '绑定的 base_sys_user.id 列表（升序）',
};

function formatLocalTimestamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/**
 * 构建人员映射导出文档（纯函数，不依赖数据库）。
 *
 * 只包含在职/有效 person：base_person.status = 1（排除 0 离职、2 已合并）；
 * 来源 ID 列表取已绑定（personId 非空或本次 plan.bindings）的全部来源行。
 * 排序：已有 personId 升序在前，计划新建（personId=null）按计划顺序在后；
 * 各 ID 列表升序去重，字段顺序固定，输出稳定。
 */
export function buildPersonExport(
  input: BackfillInput,
  plan: BackfillPlan,
  options: PersonExportOptions = {}
): PersonExportDocument {
  const mode = options.mode ?? 'apply';
  const generatedAt = options.generatedAt ?? formatLocalTimestamp(new Date());
  const refToId = new Map<string, number>();
  if (options.refToId instanceof Map) {
    for (const [k, v] of options.refToId) refToId.set(k, Number(v));
  } else if (options.refToId) {
    for (const [k, v] of Object.entries(options.refToId))
      refToId.set(k, Number(v));
  }

  const entries = new Map<string, PersonExportEntry>();
  for (const p of input.persons ?? []) {
    const status = Number(p.status ?? 1);
    const merged = p.mergedIntoId != null && Number(p.mergedIntoId) > 0;
    if (status !== 1 || merged) continue;
    const ref = `p:${p.id}`;
    if (entries.has(ref)) continue;
    entries.set(ref, {
      personId: Number(p.id),
      personName: cleanText(p.name),
      phone: normalizePhone(p.phone) ?? (cleanText(p.phone) || null),
      wecomUserid: null,
      expertIds: [],
      guideIds: [],
      staffIds: [],
      baseUserIds: [],
    });
  }
  for (const p of plan.newPersons) {
    if (Number(p.status ?? 1) !== 1) continue;
    if (entries.has(p.key)) continue;
    const resolved = refToId.get(p.key);
    entries.set(p.key, {
      personId:
        resolved != null && Number.isFinite(resolved) ? Number(resolved) : null,
      personName: cleanText(p.name),
      phone: normalizePhone(p.phone) ?? (cleanText(p.phone) || null),
      wecomUserid: null,
      expertIds: [],
      guideIds: [],
      staffIds: [],
      baseUserIds: [],
    });
  }

  // ref -> 各来源表 id 集合
  const idSets = new Map<
    string,
    Record<'expert' | 'guide' | 'staff' | 'base', Set<number>>
  >();
  const ensureSets = (ref: string) => {
    let s = idSets.get(ref);
    if (!s) {
      s = {
        expert: new Set<number>(),
        guide: new Set<number>(),
        staff: new Set<number>(),
        base: new Set<number>(),
      };
      idSets.set(ref, s);
    }
    return s;
  };
  const collectExisting = (
    rows: Array<{ id: number; personId?: number | null }> | undefined,
    kind: 'expert' | 'guide' | 'staff' | 'base'
  ) => {
    for (const row of rows ?? []) {
      if (row.personId == null || Number(row.personId) <= 0) continue;
      const ref = `p:${Number(row.personId)}`;
      if (!entries.has(ref)) continue;
      ensureSets(ref)[kind].add(Number(row.id));
    }
  };
  collectExisting(input.baseUsers, 'base');
  collectExisting(input.guides, 'guide');
  collectExisting(input.experts, 'expert');
  collectExisting(input.staffs, 'staff');

  const kindByTable: Record<
    SourceTable,
    'expert' | 'guide' | 'staff' | 'base' | null
  > = {
    base_sys_user: 'base',
    user_guide: 'guide',
    user_expert: 'expert',
    staff_staff: 'staff',
    user_info: null,
  };
  for (const b of plan.bindings) {
    const kind = kindByTable[b.sourceTable];
    if (!kind) continue;
    if (!entries.has(b.personRef)) continue;
    ensureSets(b.personRef)[kind].add(Number(b.sourceId));
  }

  // 来源行索引，用于解析 wecomUserid
  const staffById = new Map<number, RawStaffRow>();
  for (const s of input.staffs ?? []) staffById.set(Number(s.id), s);
  const baseById = new Map<number, RawBaseUser>();
  for (const u of input.baseUsers ?? []) baseById.set(Number(u.id), u);
  const identityWecomByPerson = new Map<number, string[]>();
  for (const it of input.identities ?? []) {
    if (it.identityType !== 'wecom_userid') continue;
    const value = cleanText(it.identityValue);
    if (!value) continue;
    const pid = Number(it.personId);
    const arr = identityWecomByPerson.get(pid) ?? [];
    arr.push(value);
    identityWecomByPerson.set(pid, arr);
  }

  const result: PersonExportEntry[] = [];
  for (const [ref, entry] of entries) {
    const sets = idSets.get(ref);
    const expertIds = sets ? Array.from(sets.expert).sort((a, b) => a - b) : [];
    const guideIds = sets ? Array.from(sets.guide).sort((a, b) => a - b) : [];
    const staffIds = sets ? Array.from(sets.staff).sort((a, b) => a - b) : [];
    const baseUserIds = sets ? Array.from(sets.base).sort((a, b) => a - b) : [];

    let wecom: string | null = null;
    for (const id of staffIds) {
      const v = cleanText(staffById.get(id)?.qywxUserId);
      if (v) {
        wecom = v;
        break;
      }
    }
    if (!wecom) {
      for (const id of baseUserIds) {
        const v = cleanText(baseById.get(id)?.qywxUserId);
        if (v) {
          wecom = v;
          break;
        }
      }
    }
    if (!wecom && entry.personId != null) {
      const arr = identityWecomByPerson.get(entry.personId);
      if (arr && arr.length) wecom = arr[0];
    }

    result.push({
      personId: entry.personId,
      personName: entry.personName,
      phone: entry.phone,
      wecomUserid: wecom,
      expertIds,
      guideIds,
      staffIds,
      baseUserIds,
    });
  }

  result.sort((a, b) => {
    if (a.personId != null && b.personId != null)
      return a.personId - b.personId;
    if (a.personId != null) return -1;
    if (b.personId != null) return 1;
    return 0;
  });

  return {
    format: 'luolifen-person-map',
    version: 1,
    encoding: 'UTF-8',
    generatedAt,
    mode,
    source: 'luolifen-mono base_person',
    note:
      '仅包含有效/在职人员主档（base_person.status=1 且未合并）。' +
      '来源 ID 列表包含绑定到该 person 的全部来源行（含停用/软删行，用于历史映射）。' +
      'dry-run 模式下计划新建人员 personId 为 null，仅作预览；正式消费请使用 --apply 后导出的文件。',
    fields: { ...PERSON_EXPORT_FIELDS },
    persons: result,
  };
}

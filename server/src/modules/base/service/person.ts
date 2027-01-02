import { Inject, InjectClient, Logger, ILogger, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import { BasePersonEntity } from '../entity/person';
import { BasePersonIdentityEntity } from '../entity/person_identity';
import { BasePersonOpLogEntity } from '../entity/person_op_log';
import { BaseSysUserEntity } from '../entity/sys/user';
import { StaffStaffEntity } from '../../staff/entity/staff';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserInfoEntity } from '../../user/entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { MallOutboxService } from '../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../mall/open_mall_contract';
import { WecomMemberDisableService } from '../../wecomorg/service/member_disable';
import { isRealUnionid, normalizePhone } from '../person_backfill';

/** 人员主档状态：1 在职 / 0 离职(停用) / 2 已合并 */
export const PERSON_STATUS = {
  ACTIVE: 1,
  INACTIVE: 0,
  MERGED: 2,
} as const;

/** 身份键类型（与 base_person_identity.identityType 一致） */
export type PersonIdentityType =
  | 'phone'
  | 'wecom_userid'
  | 'unionid'
  | 'staff_openid'
  | 'user_openid';

export type PersonResolveReason =
  | 'ok'
  | 'invalid'
  | 'not_found'
  | 'shared'
  | 'multi'
  | 'inactive';

export interface PersonResolveResult {
  person: BasePersonEntity | null;
  reason: PersonResolveReason;
  /** 命中/冲突时涉及的 personId 列表（multi 时多于一个） */
  personIds?: number[];
}

export interface BindIdentityInput {
  personId: number;
  identityType: string;
  identityValue: string;
  sourceTable: string;
  sourceId: number;
  isPrimary?: number;
  isShared?: number;
  verified?: number;
}

export interface BindIdentityResult {
  ok: boolean;
  reason?: 'INVALID' | 'CONFLICT';
  identity?: BasePersonIdentityEntity;
  /** 冲突时已被其他 person 占用的 personId */
  conflictPersonIds?: number[];
}

export interface SetPersonStatusResult {
  personId: number;
  status: number;
  adminIds: number[];
  staffIds: number[];
  emittedStaffIds: number[];
  /** 离职时已成功停用（enable=0）的企微成员 userid（可选汇总） */
  wecomDisabledUserids?: string[];
  /** 离职时停用失败的企微成员明细（可选汇总，失败不阻断离职） */
  wecomDisableFailures?: Array<{
    userid: string;
    reason: string;
    errcode?: number | string;
  }>;
}

/** 微信身份（openid + 真实 unionid；无真实 unionid 时为 null） */
export interface StaffWxIdentity {
  openid?: string | null;
  unionid?: string | null;
}

export interface RepointEmptyStaffPersonResult {
  repointed: boolean;
  personId?: number;
  reason?: string;
}

/**
 * staff_staff.unionid 是否为真实 unionid：排除空、占位（admin-/demo-/qywx-）
 * 以及历史用 openid 顶替的值（unionid 与 openid 相同）
 */
export function isRealStaffUnionid(
  unionid: any,
  openid?: any
): boolean {
  const u = String(unionid ?? '').trim();
  if (!isRealUnionid(u)) {
    return false;
  }
  const o = String(openid ?? '').trim();
  return !(o && u === o);
}

/**
 * 查询人员名下未删除的一物一码美容师 user_expert.id（去重升序）。
 * 口径：user_expert.personId = personId 或 user_expert.adminUserId in adminIds，
 * 且 isDeleted 为空或 0（库中字段实际语义：NULL 与 0 均视为未删除）。
 */
export async function queryActiveExpertExtIds(
  expertRepo: Repository<UserExpertEntity>,
  opts: { personId?: number | null; adminIds?: number[] }
): Promise<number[]> {
  if (!expertRepo) {
    return [];
  }
  const pid = Number(opts.personId);
  const conds: any[] = [];
  if (Number.isFinite(pid) && pid > 0) {
    conds.push({ personId: pid });
  }
  const adminIds = Array.from(
    new Set(
      (opts.adminIds || [])
        .map(id => Number(id))
        .filter(id => Number.isFinite(id) && id > 0)
    )
  );
  for (const adminId of adminIds) {
    conds.push({ adminUserId: adminId });
  }
  if (conds.length === 0) {
    return [];
  }
  const rows =
    ((await expertRepo.find({ where: conds })) || []) as UserExpertEntity[];
  return Array.from(
    new Set(
      rows
        .filter(
          row => row.isDeleted === null || row.isDeleted === undefined || Number(row.isDeleted) === 0
        )
        .map(row => Number(row.id))
        .filter(id => Number.isFinite(id) && id > 0)
    )
  ).sort((a, b) => a - b);
}

/**
 * 收集 staff.deactivated 载荷的 wecomUserids：
 * staff_staff.qywxUserId 与对应 base_sys_user.qywxUserId 的非空去重值
 * （先 staff 行后管理员行，保持稳定顺序）。
 */
export function collectStaffDeactivatedWecomUserids(
  staffRows: any[],
  admins: any[]
): string[] {
  const set = new Set<string>();
  for (const row of [...(staffRows || []), ...(admins || [])]) {
    const id = String(row?.qywxUserId ?? '').trim();
    if (id) {
      set.add(id);
    }
  }
  return Array.from(set);
}

/**
 * 离职/停用联动：把该人员关联的 user_expert（美容师）与 user_guide（美导）
 * 字典状态置 0 并刷新 updateTime（字典开放接口按 updateTime 增量下发，
 * 必须刷新才能让消费方看到 status 变化）。按 personId 或 adminUserId 命中，
 * 仅处理未删除行（isDeleted 为空或 0）；统一 update 保证幂等，不物理删除。
 * 失败只记 warn，不向外抛错（不阻断离职）。
 */
export async function disableExpertAndGuideStatus(
  expertRepo: Repository<UserExpertEntity> | undefined,
  guideRepo: Repository<UserGuideEntity> | undefined,
  opts: {
    personId?: number | null;
    adminIds?: number[];
    warn?: (message: string) => void;
  }
): Promise<{ expertIds: number[]; guideIds: number[] }> {
  const result: { expertIds: number[]; guideIds: number[] } = {
    expertIds: [],
    guideIds: [],
  };
  const pid = Number(opts?.personId);
  const conds: any[] = [];
  if (Number.isFinite(pid) && pid > 0) {
    conds.push({ personId: pid });
  }
  const adminIds = Array.from(
    new Set(
      (opts?.adminIds || [])
        .map(id => Number(id))
        .filter(id => Number.isFinite(id) && id > 0)
    )
  );
  for (const adminId of adminIds) {
    conds.push({ adminUserId: adminId });
  }
  if (conds.length === 0) {
    return result;
  }

  const disableRepo = async (
    repo: any,
    key: 'expertIds' | 'guideIds',
    label: string
  ): Promise<void> => {
    if (!repo) {
      return;
    }
    try {
      const rows = ((await repo.find({ where: conds })) || []) as any[];
      const ids = Array.from(
        new Set(
          rows
            .filter(
              row =>
                row?.isDeleted === null ||
                row?.isDeleted === undefined ||
                Number(row.isDeleted) === 0
            )
            .map(row => Number(row.id))
            .filter(id => Number.isFinite(id) && id > 0)
        )
      ).sort((a, b) => a - b);
      if (ids.length === 0) {
        return;
      }
      await repo.update({ id: In(ids) }, { status: 0, updateTime: new Date() });
      result[key] = ids;
    } catch (err: any) {
      opts?.warn?.(
        `停用 ${label} 字典状态失败（不阻断停用）: ${err?.message || err}`
      );
    }
  };

  await disableRepo(expertRepo, 'expertIds', 'user_expert');
  await disableRepo(guideRepo, 'guideIds', 'user_guide');
  return result;
}

/**
 * 从管理员行对应的经销商 brandIds 取首个数字品牌 id；取不到返回 undefined。
 * （仅用于无 staff_staff 行的 staff.deactivated 事件 brandId 尽力解析）
 */
export async function resolveAdminBrandId(
  admin: any,
  dealerRepo: Repository<DealerDealerEntity>
): Promise<number | undefined> {
  if (!admin?.dealerId || !dealerRepo) {
    return undefined;
  }
  try {
    const dealer = await dealerRepo.findOneBy({ id: admin.dealerId });
    const brandIds = Array.isArray(dealer?.brandIds) ? dealer.brandIds : [];
    return brandIds
      .map((e: any) => parseInt(String(e), 10))
      .find((e: number) => !isNaN(e));
  } catch {
    return undefined;
  }
}

const KNOWN_IDENTITY_TYPES: PersonIdentityType[] = [
  'phone',
  'wecom_userid',
  'unionid',
  'staff_openid',
  'user_openid',
];

/**
 * 人员主档服务（批 3）
 *
 * 统一维护 base_person（人员主档）与 base_person_identity（身份键绑定）：
 * - 手机号规范化、按身份键解析唯一有效 person（公用号/多命中/已合并/离职不猜）；
 * - bindIdentity 带唯一性校验（同 type+value 已绑定其他 person 则冲突返回，不覆盖）；
 * - ensureStaffPerson / ensurePersonForBaseUser 幂等挂接 personId；
 * - setPersonStatus 离职/停用联动停用 staff_staff、base_sys_user 并发送
 *   staff.deactivated 事件（与 base/service/sys/user.ts 既有逻辑一致）。
 */
@Provide()
export class BasePersonService extends BaseService {
  @InjectEntityModel(BasePersonEntity)
  personEntity: Repository<BasePersonEntity>;

  @InjectEntityModel(BasePersonIdentityEntity)
  identityEntity: Repository<BasePersonIdentityEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(BasePersonOpLogEntity)
  personOpLogEntity: Repository<BasePersonOpLogEntity>;

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Inject()
  wecomMemberDisableService: WecomMemberDisableService;

  @Logger()
  logger: ILogger;

  /** 手机号规范化（复用批 1 纯函数口径） */
  normalizePhone(raw: any): string | null {
    return normalizePhone(raw);
  }

  /** 按身份键类型规范化取值；不合法/空返回 null */
  normalizeIdentity(identityType: string, raw: any): string | null {
    const type = String(identityType || '').trim();
    if (!KNOWN_IDENTITY_TYPES.includes(type as PersonIdentityType)) {
      return null;
    }
    if (type === 'phone') {
      return normalizePhone(raw);
    }
    const s = String(raw ?? '').trim();
    if (!s) {
      return null;
    }
    if (type === 'unionid' && !isRealUnionid(s)) {
      return null;
    }
    return s;
  }

  /** 某身份键（type+value）当前绑定到的全部 personId（去重） */
  async getIdentityPersonIds(
    identityType: string,
    rawValue: any
  ): Promise<number[]> {
    const type = String(identityType || '').trim();
    const value = this.normalizeIdentity(type, rawValue);
    if (!value) {
      return [];
    }
    const rows = await this.identityEntity.find({
      where: { identityType: type, identityValue: value },
    });
    return Array.from(
      new Set(
        (rows || [])
          .map(item => Number(item.personId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
  }

  private isPersonMerged(person: BasePersonEntity): boolean {
    return (
      Number(person.status) === PERSON_STATUS.MERGED ||
      (person.mergedIntoId != null && Number(person.mergedIntoId) > 0)
    );
  }

  /**
   * 按手机号在人员主档解析唯一可认领 person：
   * - 手机号不合法/无身份 → 不命中；
   * - 任意身份行 isShared=1、person.phoneKind=shared → 公用号不命中；
   * - 命中多个 person → 不猜；
   * - person 已合并/非在职(1) → 不命中；
   * - 唯一有效 person → ok。
   */
  async resolvePersonByPhone(rawPhone: any): Promise<PersonResolveResult> {
    const phone = normalizePhone(rawPhone);
    if (!phone) {
      return { person: null, reason: 'invalid' };
    }
    const rows = await this.identityEntity.find({
      where: { identityType: 'phone', identityValue: phone },
    });
    if (!rows || rows.length === 0) {
      return { person: null, reason: 'not_found' };
    }
    if (rows.some(item => Number(item.isShared) === 1)) {
      return { person: null, reason: 'shared' };
    }
    const personIds = Array.from(
      new Set(
        rows
          .map(item => Number(item.personId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    if (personIds.length === 0) {
      return { person: null, reason: 'not_found' };
    }
    if (personIds.length > 1) {
      return { person: null, reason: 'multi', personIds };
    }
    const person = await this.personEntity.findOneBy({ id: personIds[0] });
    if (!person) {
      return { person: null, reason: 'not_found' };
    }
    if (person.phoneKind === 'shared') {
      return { person: null, reason: 'shared', personIds };
    }
    if (this.isPersonMerged(person) || Number(person.status) !== 1) {
      return { person: null, reason: 'inactive', personIds };
    }
    return { person, reason: 'ok', personIds };
  }

  /** 按任意身份键解析唯一有效 person（用于 unionid 等；手机号请走 resolvePersonByPhone） */
  async resolvePersonByIdentity(
    identityType: string,
    rawValue: any
  ): Promise<PersonResolveResult> {
    const type = String(identityType || '').trim();
    const value = this.normalizeIdentity(type, rawValue);
    if (!type || !value) {
      return { person: null, reason: 'invalid' };
    }
    const rows = await this.identityEntity.find({
      where: { identityType: type, identityValue: value },
    });
    if (!rows || rows.length === 0) {
      return { person: null, reason: 'not_found' };
    }
    if (rows.some(item => Number(item.isShared) === 1)) {
      return { person: null, reason: 'shared' };
    }
    const personIds = Array.from(
      new Set(
        rows
          .map(item => Number(item.personId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    if (personIds.length === 0) {
      return { person: null, reason: 'not_found' };
    }
    if (personIds.length > 1) {
      return { person: null, reason: 'multi', personIds };
    }
    const person = await this.personEntity.findOneBy({ id: personIds[0] });
    if (!person) {
      return { person: null, reason: 'not_found' };
    }
    if (this.isPersonMerged(person) || Number(person.status) !== 1) {
      return { person: null, reason: 'inactive', personIds };
    }
    return { person, reason: 'ok', personIds };
  }

  /**
   * 写身份键（幂等 + 唯一性校验）：
   * - 同一 (sourceTable, sourceId, identityType, identityValue) 已存在：
   *   同 person → 幂等返回（必要时补齐标记）；不同 person → 冲突不覆盖；
   * - 同 (identityType, identityValue) 已被其他 person 绑定 → 冲突返回，不写不覆盖；
   * - 否则写入，记录 verified / isShared / isPrimary 与来源。
   */
  async bindIdentity(input: BindIdentityInput): Promise<BindIdentityResult> {
    const personId = Number(input?.personId);
    const sourceId = Number(input?.sourceId);
    const type = String(input?.identityType || '').trim();
    const sourceTable = String(input?.sourceTable || '').trim();
    if (
      !Number.isFinite(personId) ||
      personId <= 0 ||
      !Number.isFinite(sourceId) ||
      sourceId <= 0 ||
      !sourceTable
    ) {
      return { ok: false, reason: 'INVALID' };
    }
    const value = this.normalizeIdentity(type, input?.identityValue);
    if (!value) {
      return { ok: false, reason: 'INVALID' };
    }

    const rows = await this.identityEntity.find({
      where: { identityType: type, identityValue: value },
    });
    const sameKey = (rows || []).find(
      row =>
        row.sourceTable === sourceTable && Number(row.sourceId) === sourceId
    );
    if (sameKey) {
      if (Number(sameKey.personId) !== personId) {
        return {
          ok: false,
          reason: 'CONFLICT',
          conflictPersonIds: [Number(sameKey.personId)],
        };
      }
      const wantPrimary = input.isPrimary ?? Number(sameKey.isPrimary) ?? 0;
      const wantShared = input.isShared ?? Number(sameKey.isShared) ?? 0;
      const wantVerified = input.verified ?? Number(sameKey.verified) ?? 0;
      if (
        Number(sameKey.isPrimary ?? 0) !== Number(wantPrimary ?? 0) ||
        Number(sameKey.isShared ?? 0) !== Number(wantShared ?? 0) ||
        Number(sameKey.verified ?? 0) !== Number(wantVerified ?? 0)
      ) {
        try {
          await this.identityEntity.save({
            ...sameKey,
            isPrimary: Number(wantPrimary ?? 0),
            isShared: Number(wantShared ?? 0),
            verified: Number(wantVerified ?? 0),
          });
        } catch (err: any) {
          this.logger?.warn?.(
            `人员主档身份键更新失败 type=${type} source=${sourceTable}#${sourceId}: ${
              err?.message || err
            }`
          );
        }
      }
      return { ok: true, identity: sameKey };
    }

    const otherPersonIds = Array.from(
      new Set(
        (rows || [])
          .map(row => Number(row.personId))
          .filter(id => Number.isFinite(id) && id > 0 && id !== personId)
      )
    );
    if (otherPersonIds.length > 0) {
      return {
        ok: false,
        reason: 'CONFLICT',
        conflictPersonIds: otherPersonIds,
      };
    }

    const entity = {
      personId,
      identityType: type,
      identityValue: value,
      sourceTable,
      sourceId,
      isPrimary: Number(input.isPrimary ?? (type === 'phone' ? 1 : 0)),
      isShared: Number(input.isShared ?? 0),
      verified: Number(input.verified ?? 1),
    };
    try {
      const saved = await this.identityEntity.save(entity as any);
      return { ok: true, identity: saved };
    } catch (err: any) {
      // 并发兜底：唯一键冲突时重查同一来源键，同 person 视为幂等成功
      const again = await this.identityEntity.find({
        where: { identityType: type, identityValue: value },
      });
      const hit = (again || []).find(
        row =>
          row.sourceTable === sourceTable && Number(row.sourceId) === sourceId
      );
      if (hit && Number(hit.personId) === personId) {
        return { ok: true, identity: hit };
      }
      if (hit) {
        return {
          ok: false,
          reason: 'CONFLICT',
          conflictPersonIds: [Number(hit.personId)],
        };
      }
      const others = (again || [])
        .map(row => Number(row.personId))
        .filter(id => Number.isFinite(id) && id > 0 && id !== personId);
      if (others.length > 0) {
        return {
          ok: false,
          reason: 'CONFLICT',
          conflictPersonIds: Array.from(new Set(others)),
        };
      }
      throw err;
    }
  }

  /** 新建人员主档 */
  private async createPerson(input: {
    name?: string | null;
    phone?: string | null;
    phoneKind?: string;
    remark?: string;
  }): Promise<BasePersonEntity> {
    const phone = normalizePhone(input.phone);
    const phoneKind = input.phoneKind || (phone ? 'personal' : 'unknown');
    const entity = {
      name: String(input.name ?? '').trim() || null,
      phone: phone || null,
      phoneKind,
      status: PERSON_STATUS.ACTIVE,
      mergedIntoId: null,
      remark: input.remark || null,
    };
    return await this.personEntity.save(entity as any);
  }

  /** 给已有 staff_staff 行挂接 personId（只写空值） */
  private async attachStaffPersonId(
    staffId: number,
    personId: number
  ): Promise<void> {
    if (!staffId || !personId) {
      return;
    }
    try {
      await this.staffStaffEntity.update({ id: staffId }, { personId });
    } catch (err: any) {
      this.logger?.warn?.(
        `人员主档挂接 staff_staff#${staffId} → person#${personId} 失败: ${
          err?.message || err
        }`
      );
    }
  }

  /**
   * 幂等确保 base_sys_user 行挂接 personId，并在唯一命中/新建时写 phone 身份键。
   * 手机号公用号/多命中时不自动合并，返回 null（记录日志，不阻断旧流程）。
   */
  async ensurePersonForBaseUser(
    admin: Partial<BaseSysUserEntity> & { id: number },
    rawPhone?: string | null
  ): Promise<number | null> {
    if (!admin?.id) {
      return null;
    }
    const phone = normalizePhone(rawPhone ?? admin.phone);
    let personId: number | null =
      admin.personId && Number(admin.personId) > 0
        ? Number(admin.personId)
        : null;

    if (!personId && phone) {
      const resolved = await this.resolvePersonByPhone(phone);
      if (resolved.reason === 'ok' && resolved.person) {
        personId = Number(resolved.person.id);
      } else if (resolved.reason === 'not_found') {
        const created = await this.createPerson({
          name: admin.name || admin.nickName || admin.username || '',
          phone,
          phoneKind: 'personal',
          remark: `人员主档自动建 来源:base_sys_user#${admin.id}`,
        });
        personId = Number(created.id);
      } else {
        this.logger?.warn?.(
          `人员主档挂接 base_sys_user#${admin.id} 跳过：手机号 ${phone} 解析结果 ${resolved.reason}`
        );
        return null;
      }
    }

    if (!personId) {
      const created = await this.createPerson({
        name: admin.name || admin.nickName || admin.username || '',
        phone: null,
        phoneKind: 'unknown',
        remark: `人员主档自动建 来源:base_sys_user#${admin.id}`,
      });
      personId = Number(created.id);
    }

    if (!admin.personId) {
      try {
        await this.baseSysUserEntity.update({ id: admin.id }, { personId });
      } catch (err: any) {
        this.logger?.warn?.(
          `人员主档挂接 base_sys_user#${admin.id} → person#${personId} 失败: ${
            err?.message || err
          }`
        );
      }
    }

    if (phone) {
      const res = await this.bindIdentity({
        personId,
        identityType: 'phone',
        identityValue: phone,
        sourceTable: 'base_sys_user',
        sourceId: Number(admin.id),
        isPrimary: 1,
        verified: 1,
      });
      if (!res.ok) {
        this.logger?.warn?.(
          `base_sys_user#${admin.id} 写 phone 身份键失败: ${res.reason} ${(
            res.conflictPersonIds || []
          ).join(',')}`
        );
      }
    }
    return personId;
  }

  /**
   * 写 staff 来源的微信身份键到其人员主档：staff_openid（有 openid 即写）+
   * unionid（仅真实 unionid，空/占位/openid 顶替值不写）；复用 bindIdentity 唯一性与冲突日志，
   * 冲突不覆盖只记 warn。无 personId 时不写（由调用方先挂接）。
   */
  async bindStaffWxIdentity(
    staff: Partial<StaffStaffEntity> & { id?: number; personId?: number },
    wxIdentity?: StaffWxIdentity | null
  ): Promise<void> {
    const staffId = Number(staff?.id);
    const personId = Number(staff?.personId);
    if (
      !Number.isFinite(staffId) ||
      staffId <= 0 ||
      !Number.isFinite(personId) ||
      personId <= 0
    ) {
      return;
    }
    const openid = String(wxIdentity?.openid ?? staff.openid ?? '').trim();
    const wxUnionid = wxIdentity?.unionid;
    const rawUnionid = isRealStaffUnionid(wxUnionid, openid)
      ? wxUnionid
      : staff.unionid;
    const unionid = isRealStaffUnionid(rawUnionid, openid)
      ? String(rawUnionid).trim()
      : null;

    if (openid) {
      try {
        const res = await this.bindIdentity({
          personId,
          identityType: 'staff_openid',
          identityValue: openid,
          sourceTable: 'staff_staff',
          sourceId: staffId,
          verified: 1,
        });
        if (!res.ok) {
          this.logger?.warn?.(
            `staff_staff#${staffId} 写 staff_openid 身份键失败: ${res.reason} ${(
              res.conflictPersonIds || []
            ).join(',')}`
          );
        }
      } catch (err: any) {
        this.logger?.warn?.(
          `staff_staff#${staffId} 写 staff_openid 身份键异常: ${
            err?.message || err
          }`
        );
      }
    }
    if (unionid) {
      try {
        const res = await this.bindIdentity({
          personId,
          identityType: 'unionid',
          identityValue: unionid,
          sourceTable: 'staff_staff',
          sourceId: staffId,
          verified: 1,
        });
        if (!res.ok) {
          this.logger?.warn?.(
            `staff_staff#${staffId} 写 unionid 身份键失败: ${res.reason} ${(
              res.conflictPersonIds || []
            ).join(',')}`
          );
        }
      } catch (err: any) {
        this.logger?.warn?.(
          `staff_staff#${staffId} 写 unionid 身份键异常: ${err?.message || err}`
        );
      }
    }
  }

  /**
   * 判断人员主档是否为「仅因该员工自动创建的空主档」：
   * - 在职未合并；
   * - 无手机号（phone 为空且 phoneKind 为 unknown/空）；
   * - remark 为 ensureStaffPerson 自动建档且来源指向该 staff；
   * - 无其他来源行引用（其他 staff_staff / base_sys_user / user_guide / user_expert / user_info）；
   * - 身份行仅允许属于该 staff 的非 phone 身份（如 staff_openid/unionid），其余一律视为非空。
   */
  async isEmptyAutoCreatedStaffPerson(
    person: Partial<BasePersonEntity> & { id?: number },
    staffId: number
  ): Promise<boolean> {
    const pid = Number(person?.id);
    const sid = Number(staffId);
    if (
      !Number.isFinite(pid) ||
      pid <= 0 ||
      !Number.isFinite(sid) ||
      sid <= 0 ||
      !person
    ) {
      return false;
    }
    if (
      this.isPersonMerged(person as BasePersonEntity) ||
      Number(person.status) !== PERSON_STATUS.ACTIVE
    ) {
      return false;
    }
    const phone =
      normalizePhone(person.phone) || String(person.phone ?? '').trim();
    if (phone) {
      return false;
    }
    const kind = String(person.phoneKind ?? '').trim();
    if (kind && kind !== 'unknown') {
      return false;
    }
    const remark = String(person.remark ?? '');
    if (!remark.includes('人员主档自动建')) {
      return false;
    }
    if (!new RegExp(`来源:staff_staff#${sid}(\\D|$)`).test(remark)) {
      return false;
    }
    const staffRows =
      ((await this.staffStaffEntity.find({ where: { personId: pid } })) ||
        []) as StaffStaffEntity[];
    if (staffRows.some(row => Number(row.id) !== sid)) {
      return false;
    }
    if (this.baseSysUserEntity) {
      const admins =
        (await this.baseSysUserEntity.find({ where: { personId: pid } })) || [];
      if (admins.length > 0) {
        return false;
      }
    }
    for (const repo of [
      this.userGuideEntity,
      this.userExpertEntity,
      this.userInfoEntity,
    ]) {
      if (!repo) {
        continue;
      }
      const rows = (await repo.find({ where: { personId: pid } })) || [];
      if (rows.length > 0) {
        return false;
      }
    }
    const identities = await this.identityEntity.find({
      where: { personId: pid },
    });
    const others = (identities || []).filter(
      it =>
        !(
          it.sourceTable === 'staff_staff' &&
          Number(it.sourceId) === sid &&
          it.identityType !== 'phone'
        )
    );
    return others.length === 0;
  }

  /**
   * bindPhone 冲突回指：当前 staff 挂的 person P1 是自动创建的空主档，而新手机号
   * 已唯一绑定到有效在职未合并的 person P2 时：
   * - 把 staff 改挂 P2，迁移本员工在 P1 上的身份行到 P2，写 phone/staff_openid/unionid 身份；
   * - 按 mergePersons 口径把 P1 标记已合并（status=2、mergedIntoId=P2，不物理删除），
   *   目标 P2 空字段（name）补齐；
   * - P1 非空或手机号命中 shared/multi/inactive 时不自动合并，只记 warn 保留冲突。
   */
  async tryRepointEmptyStaffPerson(
    staff: Partial<StaffStaffEntity> & { id?: number; personId?: number },
    rawPhone: any
  ): Promise<RepointEmptyStaffPersonResult> {
    const staffId = Number(staff?.id);
    const fromPersonId = Number(staff?.personId);
    if (
      !Number.isFinite(staffId) ||
      staffId <= 0 ||
      !Number.isFinite(fromPersonId) ||
      fromPersonId <= 0
    ) {
      return { repointed: false, reason: 'NO_PERSON' };
    }
    const phone = normalizePhone(rawPhone);
    if (!phone) {
      return { repointed: false, reason: 'INVALID_PHONE' };
    }
    const resolved = await this.resolvePersonByPhone(phone);
    if (resolved.reason !== 'ok' || !resolved.person) {
      this.logger?.warn?.(
        `员工 ${staffId} 绑定手机号回指跳过：手机号 ${phone} 解析结果 ${resolved.reason}，保留冲突`
      );
      return { repointed: false, reason: resolved.reason };
    }
    const targetPersonId = Number(resolved.person.id);
    if (targetPersonId === fromPersonId) {
      return { repointed: false, reason: 'SAME_PERSON' };
    }
    const source = await this.personEntity.findOneBy({ id: fromPersonId });
    if (!source) {
      return { repointed: false, reason: 'SOURCE_NOT_FOUND' };
    }
    if (
      this.isPersonMerged(source) ||
      Number(source.status) !== PERSON_STATUS.ACTIVE
    ) {
      this.logger?.warn?.(
        `员工 ${staffId} 绑定手机号回指跳过：原人员主档 ${fromPersonId} 非在职或已合并，保留冲突`
      );
      return { repointed: false, reason: 'SOURCE_INACTIVE' };
    }
    const empty = await this.isEmptyAutoCreatedStaffPerson(source, staffId);
    if (!empty) {
      this.logger?.warn?.(
        `员工 ${staffId} 绑定手机号回指跳过：原人员主档 ${fromPersonId} 非空或非本员工自动创建，手机号命中主档 ${targetPersonId} 保留冲突`
      );
      return { repointed: false, reason: 'SOURCE_NOT_EMPTY' };
    }

    // 1) staff 改挂 P2
    await this.staffStaffEntity.update(
      { id: staffId },
      { personId: targetPersonId }
    );
    // 2) 迁移本员工在 P1 上的身份行到 P2（空主档只允许有本员工的非 phone 身份）
    const ownIdentities = ((await this.identityEntity.find({
      where: { personId: fromPersonId },
    })) || []).filter(
      it =>
        it.sourceTable === 'staff_staff' && Number(it.sourceId) === staffId
    );
    if (ownIdentities.length > 0) {
      await this.identityEntity.update(
        { personId: fromPersonId, sourceTable: 'staff_staff', sourceId: staffId },
        { personId: targetPersonId }
      );
    }
    // 3) 写 phone 身份键到 P2（冲突只记 warn，不覆盖）
    const phoneRes = await this.bindIdentity({
      personId: targetPersonId,
      identityType: 'phone',
      identityValue: phone,
      sourceTable: 'staff_staff',
      sourceId: staffId,
      isPrimary: 1,
      verified: 1,
    });
    if (!phoneRes.ok) {
      this.logger?.warn?.(
        `员工 ${staffId} 绑定手机号回指写 phone 身份键失败: ${
          phoneRes.reason
        } ${(phoneRes.conflictPersonIds || []).join(',')}`
      );
    }
    // 4) 写 staff_openid / 真实 unionid 身份
    await this.bindStaffWxIdentity(
      { ...(staff as any), id: staffId, personId: targetPersonId, phone },
      null
    );
    // 5) P1 按 mergePersons 口径标记合并进 P2（不物理删除），目标空字段补齐
    const targetPatch: any = {};
    if (!resolved.person.name && source.name) {
      targetPatch.name = source.name;
    }
    if (Object.keys(targetPatch).length > 0) {
      try {
        await this.personEntity.update(
          { id: targetPersonId },
          targetPatch
        );
      } catch (err: any) {
        this.logger?.warn?.(
          `回指合并补齐目标主档 ${targetPersonId} 字段失败: ${err?.message || err}`
        );
      }
    }
    await this.personEntity.update(
      { id: fromPersonId },
      { status: PERSON_STATUS.MERGED, mergedIntoId: targetPersonId }
    );
    // 6) 写审计日志（无 opLog 仓库时跳过）
    if (this.personOpLogEntity) {
      try {
        await this.personOpLogEntity.save({
          operatorId: null,
          operatorName: 'system:bindPhone',
          action: 'mergePersons',
          targetType: 'person',
          personId: targetPersonId,
          sourceTable: 'staff_staff',
          sourceId: staffId,
          beforeJson: JSON.stringify({
            sourcePersonId: fromPersonId,
            sourceStatus: Number(source.status),
            targetPersonId,
          }),
          afterJson: JSON.stringify({
            mergedIntoId: targetPersonId,
            sourceStatus: PERSON_STATUS.MERGED,
            staffId,
            repointed: true,
          }),
          remark: `bindPhone 空主档自动回指：staff_staff#${staffId} person#${fromPersonId} → person#${targetPersonId}`,
        } as any);
      } catch (err: any) {
        this.logger?.warn?.(
          `回指合并写审计日志失败（不影响绑定）: ${err?.message || err}`
        );
      }
    }
    return { repointed: true, personId: targetPersonId };
  }

  /**
   * 幂等确保 staff_staff 行挂接 personId：
   * 1) 已有 personId → 直接返回；
   * 2) adminId → base_sys_user.personId；
   * 3) 手机号唯一命中已有 person（shared/multi 不猜，返回 null）；
   * 4) 真实 unionid 唯一命中已有 person；
   * 5) 否则新建 base_person（有手机号按手机号，否则无手机号）。
   * 挂接后写 phone / unionid 身份键（唯一性校验失败仅记日志）。
   */
  async ensureStaffPerson(
    staff: Partial<StaffStaffEntity> & { id?: number }
  ): Promise<number | null> {
    if (!staff?.id) {
      return null;
    }
    const staffId = Number(staff.id);
    if (staff.personId && Number(staff.personId) > 0) {
      // 已有 personId 也补写 staff_openid / 真实 unionid 身份键（冲突只记 warn）
      await this.bindStaffWxIdentity(staff as any);
      return Number(staff.personId);
    }

    let personId: number | null = null;
    let admin: BaseSysUserEntity | null = null;
    if (staff.adminId && Number(staff.adminId) > 0) {
      admin = await this.baseSysUserEntity.findOneBy({
        id: Number(staff.adminId),
      });
      if (admin?.personId && Number(admin.personId) > 0) {
        personId = Number(admin.personId);
      }
    }

    const phone = normalizePhone(staff.phone);
    if (!personId && phone) {
      const resolved = await this.resolvePersonByPhone(phone);
      if (resolved.reason === 'ok' && resolved.person) {
        personId = Number(resolved.person.id);
      } else if (resolved.reason === 'shared' || resolved.reason === 'multi') {
        this.logger?.warn?.(
          `人员主档挂接 staff_staff#${staffId} 跳过：手机号 ${phone} 解析结果 ${resolved.reason}`
        );
        return null;
      } else if (resolved.reason === 'not_found') {
        const created = await this.createPerson({
          name: staff.nickname || admin?.name || admin?.nickName || '',
          phone,
          phoneKind: 'personal',
          remark: `人员主档自动建 来源:staff_staff#${staffId}`,
        });
        personId = Number(created.id);
      }
    }

    if (!personId && isRealStaffUnionid(staff.unionid, staff.openid)) {
      const resolved = await this.resolvePersonByIdentity(
        'unionid',
        staff.unionid
      );
      if (resolved.reason === 'ok' && resolved.person) {
        personId = Number(resolved.person.id);
      }
    }

    if (!personId) {
      const created = await this.createPerson({
        name: staff.nickname || admin?.name || admin?.nickName || '',
        phone: phone || null,
        phoneKind: phone ? 'personal' : 'unknown',
        remark: `人员主档自动建 来源:staff_staff#${staffId}`,
      });
      personId = Number(created.id);
    }

    await this.attachStaffPersonId(staffId, personId);

    if (phone) {
      const res = await this.bindIdentity({
        personId,
        identityType: 'phone',
        identityValue: phone,
        sourceTable: 'staff_staff',
        sourceId: staffId,
        isPrimary: 1,
        verified: 1,
      });
      if (!res.ok) {
        this.logger?.warn?.(
          `staff_staff#${staffId} 写 phone 身份键失败: ${res.reason} ${(
            res.conflictPersonIds || []
          ).join(',')}`
        );
      }
    }
    // 写 staff_openid + 真实 unionid 身份键（唯一性校验，冲突只记 warn）
    await this.bindStaffWxIdentity(
      { ...(staff as any), id: staffId, personId },
      null
    );
    return personId;
  }

  /**
   * 设置人员主档状态；置离职/停用(0)时联动停用该 person 下
   * staff_staff、base_sys_user，并按既有逻辑发送 staff.deactivated 事件。
   */
  async setPersonStatus(
    personId: number,
    status: number
  ): Promise<SetPersonStatusResult> {
    const pid = Number(personId);
    const nextStatus = Number(status);
    if (!Number.isFinite(pid) || pid <= 0) {
      throw new CoolCommException('人员主档ID不合法');
    }
    if (![0, 1, 2].includes(nextStatus)) {
      throw new CoolCommException('人员状态不合法（0离职 1在职 2已合并）');
    }
    const person = await this.personEntity.findOneBy({ id: pid });
    if (!person) {
      throw new CoolCommException('人员主档不存在');
    }
    await this.personEntity.update({ id: pid }, { status: nextStatus });

    const result: SetPersonStatusResult = {
      personId: pid,
      status: nextStatus,
      adminIds: [],
      staffIds: [],
      emittedStaffIds: [],
    };
    if (nextStatus !== PERSON_STATUS.INACTIVE) {
      return result;
    }

    // 1、该 person 名下管理员账号停用
    const admins = (await this.baseSysUserEntity.find({
      where: { personId: pid },
    })) as BaseSysUserEntity[];
    const adminIds = Array.from(
      new Set(
        (admins || [])
          .map(item => Number(item.id))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    result.adminIds = adminIds;
    if (adminIds.length > 0) {
      await this.baseSysUserEntity.update({ id: In(adminIds) }, { status: 0 });
      for (const adminId of adminIds) {
        try {
          if (this.midwayCache?.del) {
            await this.midwayCache.del(`admin:token:${adminId}`);
          }
        } catch (err: any) {
          this.logger?.warn?.(
            `清理管理员 ${adminId} token 缓存失败: ${err?.message || err}`
          );
        }
      }
    }

    // 2、该 person 名下 staff_staff + 关联 adminId 名下 staff_staff 停用
    const staffMap = new Map<number, StaffStaffEntity>();
    const byPerson = (await this.staffStaffEntity.find({
      where: { personId: pid },
    })) as StaffStaffEntity[];
    for (const s of byPerson || []) {
      staffMap.set(Number(s.id), s);
    }
    for (const adminId of adminIds) {
      const rows = (await this.staffStaffEntity.find({
        where: { adminId },
      })) as StaffStaffEntity[];
      for (const s of rows || []) {
        staffMap.set(Number(s.id), s);
      }
    }
    const staffRows = Array.from(staffMap.values());
    const staffIds = staffRows.map(item => Number(item.id));
    result.staffIds = staffIds;
    for (const staff of staffRows) {
      if (Number(staff.status) === 0) {
        continue;
      }
      try {
        await this.staffStaffEntity.update(
          { id: Number(staff.id) },
          { status: 0 }
        );
      } catch (err: any) {
        this.logger?.warn?.(
          `停用员工 ${staff.id} 失败: ${err?.message || err}`
        );
      }
    }

    // 3、收集离职交接身份键（P1）：一物一码美容师 expertExtIds + 企微成员 wecomUserids
    // （无论是否有 staff_staff 行都要收集，纯 admin/expert/guide 身份人员同样需要）
    // 注：user_expert 置 0 已统一由下方 5、disableExpertAndGuideStatus 处理
    // （personId/adminUserId 命中、排除已删、刷新 updateTime、幂等）。
    let expertExtIds: number[] = [];
    try {
      expertExtIds = await queryActiveExpertExtIds(this.userExpertEntity, {
        personId: pid,
        adminIds,
      });
    } catch (err: any) {
      // 查询失败不阻断停用，事件仍发（expertExtIds 退化为空数组）
      this.logger?.warn?.(
        `查询人员 ${pid} 名下美容师身份键失败（不阻断停用）: ${
          err?.message || err
        }`
      );
    }
    const wecomUserids = collectStaffDeactivatedWecomUserids(staffRows, admins);

    // 4、停用该 person 关联的企微成员（enable=0，写凭据走通讯录同步 Secret）。
    // 凭据未配置 / 成员不存在等失败只记 warn 并汇总到返回字段，不阻断本地离职。
    if (wecomUserids.length > 0 && this.wecomMemberDisableService) {
      try {
        const disableRes = await this.wecomMemberDisableService.disableMembers(
          wecomUserids
        );
        result.wecomDisabledUserids = disableRes?.disabled || [];
        result.wecomDisableFailures = disableRes?.failures || [];
      } catch (err: any) {
        const reason = `停用企微成员异常: ${err?.message || err}`;
        result.wecomDisabledUserids = [];
        result.wecomDisableFailures = wecomUserids.map(userid => ({
          userid,
          reason,
        }));
        this.logger?.warn?.(
          `人员 ${pid} 停用企微成员失败（不阻断离职）: ${err?.message || err}`
        );
      }
    }

    // 5、一物一码专家/美导字典状态联动（status=0 + 刷新 updateTime）
    try {
      await disableExpertAndGuideStatus(
        this.userExpertEntity,
        this.userGuideEntity,
        {
          personId: pid,
          adminIds,
          warn: msg => this.logger?.warn?.(msg),
        }
      );
    } catch (err: any) {
      this.logger?.warn?.(
        `人员 ${pid} 专家/美导字典状态联动失败（不阻断停用）: ${
          err?.message || err
        }`
      );
    }

    // 6、发 staff.deactivated 事件（失败不阻断停用）
    // P1 离职交接身份键：personExtId + 一物一码美容师 expertExtIds + 企微成员 wecomUserids
    // （全部可选扩展字段，旧消费方无感知；同一 person 多次发出内容相同，消费端幂等）。
    if (staffRows.length === 0) {
      // 无 staff_staff 行（纯 admin/expert/guide 身份人员）：也发一条 staff.deactivated，
      // 省略 staffExtId（不伪造员工 id），身份键走 personExtId/expertExtIds/wecomUserids。
      try {
        let personBrandId: number | undefined;
        for (const admin of admins) {
          personBrandId = await resolveAdminBrandId(
            admin,
            this.dealerDealerEntity
          );
          if (personBrandId !== undefined) {
            break;
          }
        }
        const personPhone =
          (admins || [])
            .map(item => String(item?.phone ?? '').trim())
            .find(phone => Boolean(phone)) || '';
        await this.mallOutboxService.emit({
          type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
          payload: {
            brandId: personBrandId ?? 0,
            phone: personPhone,
            personExtId: pid,
            expertExtIds,
            wecomUserids,
          },
          brandId: personBrandId ?? 0,
          relatedType: 'base_person',
          relatedId: pid,
          dedupeKey: `staff-deactivated-person-${pid}-${Math.floor(
            Date.now() / 1000
          )}`,
        });
      } catch (err: any) {
        this.logger?.warn?.(
          `staff.deactivated 埋点失败 person=${pid}（不阻断停用）: ${
            err?.message || err
          }`
        );
      }
      return result;
    }
    for (const staff of staffRows) {
      try {
        const admin = staff.adminId
          ? admins.find(item => Number(item.id) === Number(staff.adminId)) ||
            (await this.baseSysUserEntity.findOneBy({ id: staff.adminId }))
          : null;
        const dealer = admin?.dealerId
          ? await this.dealerDealerEntity.findOneBy({ id: admin.dealerId })
          : null;
        const brandId = (dealer?.brandIds || ([] as any[]))
          .map(e => parseInt(String(e), 10))
          .find(e => !isNaN(e));
        await this.mallOutboxService.emit({
          type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
          payload: {
            brandId: brandId ?? 0,
            staffExtId: Number(staff.id),
            phone: staff.phone || admin?.phone || '',
            personExtId: pid,
            expertExtIds,
            wecomUserids,
          },
          brandId: brandId ?? 0,
          relatedType: 'staff_staff',
          relatedId: Number(staff.id),
          dedupeKey: `staff-deactivated-${staff.id}-${Math.floor(
            Date.now() / 1000
          )}`,
        });
        result.emittedStaffIds.push(Number(staff.id));
      } catch (err: any) {
        this.logger?.warn?.(
          `staff.deactivated 埋点失败 staff=${staff.id}（不阻断停用）: ${
            err?.message || err
          }`
        );
      }
    }
    return result;
  }
}

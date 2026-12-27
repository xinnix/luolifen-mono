import { Inject, InjectClient, Logger, ILogger, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import { BasePersonEntity } from '../entity/person';
import { BasePersonIdentityEntity } from '../entity/person_identity';
import { BaseSysUserEntity } from '../entity/sys/user';
import { StaffStaffEntity } from '../../staff/entity/staff';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { MallOutboxService } from '../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../mall/open_mall_contract';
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

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Inject()
  mallOutboxService: MallOutboxService;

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

    if (!personId && isRealUnionid(staff.unionid)) {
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
    if (isRealUnionid(staff.unionid)) {
      const res = await this.bindIdentity({
        personId,
        identityType: 'unionid',
        identityValue: staff.unionid,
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
    }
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

    // 3、发 staff.deactivated 事件（失败不阻断停用）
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

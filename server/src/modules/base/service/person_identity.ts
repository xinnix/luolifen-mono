import { Inject, Logger, ILogger, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import * as md5 from 'md5';
import { BasePersonEntity } from '../entity/person';
import { BasePersonIdentityEntity } from '../entity/person_identity';
import { BaseUserIdentityEntity } from '../entity/sys/user_identity';
import { BaseSysUserEntity } from '../entity/sys/user';
import { BaseSysRoleEntity } from '../entity/sys/role';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { normalizePhone } from '../person_backfill';

/** 业务身份类型（与 base_user_identity.identityType 一致） */
export type BizIdentityType = 'HQ' | 'DEALER' | 'STORE' | 'GUIDE' | 'EXPERT';

export const BIZ_IDENTITY_TYPES: BizIdentityType[] = [
  'HQ',
  'DEALER',
  'STORE',
  'GUIDE',
  'EXPERT',
];

/** 业务身份写入入参 */
export interface UserIdentityInput {
  identityType: BizIdentityType | string;
  roleId?: number | null;
  dealerId?: number | null;
  brandId?: number | null;
  /** 账号主身份兜底品牌 ids（仅建号时写入 base_sys_user.brandIds，不落身份表） */
  brandIds?: Array<number | string> | string | null;
  sourceTable: string;
  sourceId: number;
  label?: string;
  status?: number;
  sort?: number;
}

export interface EnsurePersonResult {
  conflict: boolean;
  reason?: string;
  /** 冲突时命中的候选 person（最多若干条，不自动合并） */
  candidates?: any[];
  person?: BasePersonEntity;
  personId?: number | null;
  created?: boolean;
}

export interface EnsureAccountOptions {
  identity?: UserIdentityInput;
  phone?: string | null;
  name?: string | null;
  /** 显式指定用户名（导入行 adminUsername）：以该用户名建号 */
  username?: string | null;
  dealerName?: string;
  isImport?: number;
  dryRun?: boolean;
}

export interface EnsureAccountResult {
  conflict?: boolean;
  reason?: string;
  candidates?: any[];
  userId?: number | null;
  created?: boolean;
  personId?: number | null;
  user?: any;
}

export interface UpsertIdentityOptions {
  dryRun?: boolean;
}

export interface UpsertIdentityResult {
  conflict?: boolean;
  reason?: string;
  identity?: BaseUserIdentityEntity | null;
  identityId?: number | null;
  created?: boolean;
  updated?: boolean;
  /** 因改派/换人被停用的旧身份行 id */
  disabledIds?: number[];
}

export interface EnsurePersonAndAccountInput {
  phone: string;
  name?: string;
  identity?: UserIdentityInput;
  username?: string | null;
  dealerName?: string;
  isImport?: number;
  dryRun?: boolean;
}

export interface EnsurePersonAndAccountResult {
  conflict: boolean;
  reason?: string;
  candidates?: any[];
  personId?: number | null;
  person?: any;
  userId?: number | null;
  identityId?: number | null;
  identity?: any;
  /** 新建标记：人员主档 / 登录账号 / 身份行 */
  created?: { person: boolean; account: boolean; identity: boolean };
  /** 冲突时指向的候选 / 已存在人员主档 id（不自动合并） */
  mergedTo?: number | null;
  personCreated?: boolean;
}

/** 手机号规范化（trim、去空格/连字符、去 +86/0086，校验 11 位大陆手机号） */
export function normalizeIdentityPhone(raw: any): string | null {
  return normalizePhone(raw);
}

/** 拼接展示名（跳过空片段，用 · 连接） */
export function buildIdentityLabel(
  ...parts: Array<string | number | null | undefined>
): string {
  return parts
    .map(p => String(p ?? '').trim())
    .filter(Boolean)
    .join('·')
    .slice(0, 255);
}

const cleanText = (raw: any): string => String(raw ?? '').trim();

/** 姓名比较口径：去首尾空白（导入表格常见前后空格） */
const sameName = (a: any, b: any): boolean => {
  const x = cleanText(a);
  const y = cleanText(b);
  return !x || !y || x === y;
};

/** 把品牌 ids 归一为字符串数组（兼容数组与逗号字符串） */
function toBrandIds(raw: any): string[] {
  if (Array.isArray(raw)) {
    return raw.map(v => String(v).trim()).filter(Boolean);
  }
  if (raw == null || raw === '') {
    return [];
  }
  return String(raw)
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);
}

/** 取首个数字品牌 id，取不到返回 0 */
function firstBrandId(raw: any): number {
  for (const v of toBrandIds(raw)) {
    const n = parseInt(v, 10);
    if (Number.isFinite(n) && n > 0) {
      return n;
    }
  }
  return 0;
}

/**
 * 统一人员账号与多身份服务（P0）
 *
 * 三层模型：base_person（人员） → base_sys_user（一人一号统一登录账号） → base_user_identity（业务身份）。
 * - ensurePersonByPhone：按规范化手机号唯一命中复用人员；无则新建 + 写 phone 身份键；
 *   多命中/同号异名/公用号/离职/已合并返回 conflict，不自动合并。
 * - ensureAccountForPerson：按 personId → 唯一手机号复用登录账号（仅空回填 personId）；
 *   无则新建统一账号（username=手机号，冲突加品牌/业务前缀；初始密码=手机号后 6 位 md5；
 *   mustChangePassword=1；roleIdList 置空，权限走身份行）。
 * - upsertIdentity：按 (userId, identityType, sourceTable, sourceId, dealerId) 幂等 upsert；
 *   同一来源行改派（归属/账号变化）时停用旧身份行再建新行。
 * - ensurePersonAndAccount：三步编排，返回 personId/userId/identityId/mergedTo，支持 dryRun 预览。
 */
@Provide()
export class PersonIdentityService extends BaseService {
  @InjectEntityModel(BasePersonEntity)
  personEntity: Repository<BasePersonEntity>;

  @InjectEntityModel(BasePersonIdentityEntity)
  personIdentityEntity: Repository<BasePersonIdentityEntity>;

  @InjectEntityModel(BaseUserIdentityEntity)
  userIdentityEntity: Repository<BaseUserIdentityEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BaseSysRoleEntity)
  baseSysRoleEntity: Repository<BaseSysRoleEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @Logger()
  logger: ILogger;

  /** 手机号规范化 */
  normalizePhone(raw: any): string | null {
    return normalizeIdentityPhone(raw);
  }

  /** 归一化业务身份类型；非法返回 null */
  normalizeIdentityType(raw: any): BizIdentityType | null {
    const t = cleanText(raw).toUpperCase();
    return (BIZ_IDENTITY_TYPES as string[]).includes(t)
      ? (t as BizIdentityType)
      : null;
  }

  /**
   * 按手机号解析/创建人员主档（不自动合并冲突）：
   * - 唯一命中有效 person（在职、未合并、非公用号）且姓名不冲突 → 复用；
   * - 无命中 → 新建 base_person + 写 phone 身份键（source 取调用来源或 base_person）；
   * - 多命中 / 同号异名 / 公用号 / 离职或已合并 → { conflict: true, reason, candidates }。
   */
  async ensurePersonByPhone(
    rawPhone: any,
    rawName?: any,
    opts: { sourceTable?: string; sourceId?: number; dryRun?: boolean } = {}
  ): Promise<EnsurePersonResult> {
    const phone = normalizeIdentityPhone(rawPhone);
    if (!phone) {
      return { conflict: true, reason: 'invalid_phone', candidates: [] };
    }
    const name = cleanText(rawName);
    const rows =
      (await this.personIdentityEntity.find({
        where: { identityType: 'phone', identityValue: phone },
      })) || [];
    const personIds = Array.from(
      new Set(
        rows
          .map(r => Number(r.personId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    ).sort((a, b) => a - b);

    if (personIds.length > 1) {
      const candidates: any[] = [];
      for (const id of personIds) {
        const p = await this.personEntity.findOneBy({ id });
        if (p) candidates.push(p);
      }
      return {
        conflict: true,
        reason: 'multi_person',
        candidates,
      };
    }

    if (personIds.length === 1) {
      const person = await this.personEntity.findOneBy({ id: personIds[0] });
      if (!person) {
        return { conflict: true, reason: 'person_missing', candidates: [] };
      }
      if (
        Number(person.status) !== 1 ||
        (person.mergedIntoId != null && Number(person.mergedIntoId) > 0)
      ) {
        return {
          conflict: true,
          reason: 'inactive_person',
          candidates: [person],
        };
      }
      if (
        person.phoneKind === 'shared' ||
        rows.some(r => Number(r.isShared) === 1)
      ) {
        return {
          conflict: true,
          reason: 'shared_phone',
          candidates: [person],
        };
      }
      if (!sameName(person.name, name)) {
        return {
          conflict: true,
          reason: 'name_mismatch',
          candidates: [person],
        };
      }
      return {
        conflict: false,
        person,
        personId: Number(person.id),
        created: false,
      };
    }

    // 无手机号身份键 → 新建人员主档（dry-run 返回虚拟人员，不写库）
    if (opts.dryRun) {
      return {
        conflict: false,
        person: {
          id: null,
          name: name || null,
          phone,
          phoneKind: 'personal',
          status: 1,
          mergedIntoId: null,
        } as any,
        personId: null,
        created: true,
      };
    }

    const created = await this.personEntity.save({
      name: name || null,
      phone,
      phoneKind: 'personal',
      status: 1,
      mergedIntoId: null,
      remark: '人员主档自动建 来源:person_identity',
    } as any);
    const personId = Number(created.id);
    const sourceTable = cleanText(opts.sourceTable) || 'base_person';
    const sourceId = Number(opts.sourceId) > 0 ? Number(opts.sourceId) : personId;
    try {
      await this.personIdentityEntity.save({
        personId,
        identityType: 'phone',
        identityValue: phone,
        sourceTable,
        sourceId,
        isPrimary: 1,
        isShared: 0,
        verified: 1,
      } as any);
    } catch (err: any) {
      // 并发兜底：唯一键冲突时重查同号身份行，若已指向同一 person 视为幂等成功
      const again =
        (await this.personIdentityEntity.find({
          where: { identityType: 'phone', identityValue: phone },
        })) || [];
      const hit = again.find(r => Number(r.personId) === personId);
      if (!hit) {
        this.logger?.warn?.(
          `写 phone 身份键失败 phone=${phone} person=${personId}: ${
            err?.message || err
          }`
        );
      }
    }
    return { conflict: false, person: created, personId, created: true };
  }

  private async findUserByUsername(
    username: string,
    binary = false
  ): Promise<BaseSysUserEntity | null> {
    const repo: any = this.baseSysUserEntity;
    if (typeof repo.createQueryBuilder === 'function') {
      const qb = repo
        .createQueryBuilder('user')
        .where(
          binary
            ? 'user.username COLLATE utf8mb4_bin = :username'
            : 'user.username = :username',
          { username }
        )
        .andWhere('user.isDeleted = 0');
      return (await qb.getOne()) || null;
    }
    // 单测假仓库兜底
    const rows = (await repo.find({ where: {} })) || [];
    return (
      rows.find((r: any) => {
        if (Number(r.isDeleted) === 1) return false;
        return binary
          ? String(r.username ?? '') === username
          : String(r.username ?? '').toLowerCase() === username.toLowerCase();
      }) || null
    );
  }

  private async resolveBrandCode(rawBrandIds: any): Promise<string> {
    const ids = toBrandIds(rawBrandIds);
    if (ids.length === 0 || !this.brandBrandEntity) return '';
    const first = ids[0];
    try {
      const brand = await this.brandBrandEntity.findOneBy({
        id: Number(first),
      });
      return String(brand?.codePrefix || '').trim();
    } catch {
      return '';
    }
  }

  /** 生成不占用的用户名：手机号 → 品牌前缀+手机号 → 业务前缀+手机号 → 数字后缀 */
  private async pickUsername(
    phone: string,
    identity?: UserIdentityInput
  ): Promise<string> {
    const candidates: string[] = [phone];
    const brandIds =
      identity?.brandIds ??
      (identity?.brandId ? String(identity.brandId) : '');
    const code = await this.resolveBrandCode(brandIds);
    if (code) {
      const lower =
        identity?.identityType === 'STORE' ? code.toLowerCase() : code;
      candidates.push(`${lower}${phone}`);
    }
    const biz = cleanText(identity?.identityType).toLowerCase() || 'user';
    candidates.push(`${biz}_${phone}`);
    for (const c of candidates) {
      const taken = await this.findUserByUsername(c, true);
      if (!taken) return c;
    }
    for (let i = 2; i <= 100; i++) {
      const c = `${biz}_${phone}_${i}`;
      const taken = await this.findUserByUsername(c, true);
      if (!taken) return c;
    }
    throw new CoolCommException(`无法为手机号 ${phone} 生成可用用户名`);
  }

  /**
   * 为用户主档确保统一登录账号：
   * 1) 按 base_sys_user.personId（status=1 优先、id 升序）复用；
   * 2) 按规范化手机号找账号（同名下已有绑定其他 person 的账号 → 冲突不合并；
   *    未绑定 personId → 仅空回填）；同手机号多个未绑定账号取 id 最小；
   * 3) 无账号 → 新建统一账号：初始密码=手机号后 6 位 md5、mustChangePassword=1、
   *    roleIdList 置空（权限走身份行）、dealerId/brandIds 取主身份。
   */
  async ensureAccountForPerson(
    person: Partial<BasePersonEntity> & { id?: number | null },
    opts: EnsureAccountOptions = {}
  ): Promise<EnsureAccountResult> {
    const phone = normalizeIdentityPhone(opts.phone ?? person?.phone);
    const name = cleanText(opts.name ?? person?.name);
    const personId =
      person?.id != null && Number(person.id) > 0 ? Number(person.id) : null;

    // 1) 按 personId 找账号（status=1 优先）
    if (personId) {
      const rows =
        (await this.baseSysUserEntity.find({ where: { personId } })) || [];
      const active = rows
        .filter(r => Number(r.isDeleted) !== 1)
        .sort((a, b) => {
          const sa = Number(a.status) === 1 ? 0 : 1;
          const sb = Number(b.status) === 1 ? 0 : 1;
          if (sa !== sb) return sa - sb;
          return Number(a.id) - Number(b.id);
        });
      if (active.length > 0) {
        return {
          userId: Number(active[0].id),
          created: false,
          personId,
          user: active[0],
        };
      }
    }

    // 2) 按手机号找账号
    if (phone) {
      const rows =
        (await this.baseSysUserEntity.find({ where: { phone } })) || [];
      const candidates = rows.filter(r => Number(r.isDeleted) !== 1);
      if (candidates.length > 0) {
        const otherBound = candidates.filter(
          c =>
            c.personId != null &&
            Number(c.personId) > 0 &&
            Number(c.personId) !== personId
        );
        if (otherBound.length > 0) {
          return {
            conflict: true,
            reason: 'phone_bound_other_person',
            candidates: otherBound,
          };
        }
        const sorted = [...candidates].sort(
          (a, b) => Number(a.id) - Number(b.id)
        );
        const samePerson = personId
          ? sorted.find(c => Number(c.personId) === personId)
          : null;
        const pick = samePerson || sorted[0];
        // 复用已有账号：回填 personId（仅空写）
        if (
          personId &&
          (!pick.personId || Number(pick.personId) <= 0) &&
          !opts.dryRun
        ) {
          try {
            await this.baseSysUserEntity.update(
              { id: pick.id },
              { personId, updateTime: new Date() }
            );
            pick.personId = personId;
          } catch (err: any) {
            this.logger?.warn?.(
              `回填 base_sys_user#${pick.id} personId=${personId} 失败: ${
                err?.message || err
              }`
            );
          }
        }
        return {
          userId: Number(pick.id),
          created: false,
          personId,
          user: pick,
        };
      }
    }

    // 3) 新建统一账号
    if (!phone) {
      return {
        conflict: true,
        reason: 'phone_required',
        candidates: [],
      };
    }

    const identity = opts.identity;
    let explicitUsername = cleanText(opts.username);
    if (explicitUsername) {
      const taken = await this.findUserByUsername(explicitUsername, false);
      if (taken) {
        return {
          conflict: true,
          reason: 'username_taken',
          candidates: [taken],
        };
      }
    }
    const username =
      explicitUsername || (await this.pickUsername(phone, identity));

    const identityDealerId =
      identity?.dealerId != null && Number(identity.dealerId) > 0
        ? Number(identity.dealerId)
        : 0;
    let dealerName = cleanText(opts.dealerName);
    if (!dealerName && identityDealerId > 0 && this.dealerDealerEntity) {
      try {
        const dealer = await this.dealerDealerEntity.findOneBy({
          id: identityDealerId,
        });
        dealerName = cleanText(dealer?.name);
      } catch {
        dealerName = '';
      }
    }
    const brandIds = toBrandIds(
      identity?.brandIds ?? (identity?.brandId ? identity.brandId : '')
    );

    const account: any = {
      username,
      // 初始密码 = 手机号后 6 位 md5（首次登录后强制改密）
      password: md5(phone.slice(-6)),
      passwordV: 1,
      mustChangePassword: 1,
      name: name || username,
      nickName: name || username,
      phone,
      status: 1,
      isDeleted: 0,
      isImport: opts.isImport || 0,
      departmentId: 1,
      dealerId: identityDealerId || 1,
      dealerName,
      brandIds,
      personId,
      remark: identity
        ? `统一身份账号 来源:${identity.sourceTable}#${identity.sourceId}`
        : '统一身份账号',
    };

    if (opts.dryRun) {
      return {
        userId: null,
        created: true,
        personId,
        user: account,
      };
    }

    let saved: any;
    try {
      saved = await this.baseSysUserEntity.save(account);
    } catch (err: any) {
      // 并发兜底：同手机号并发建号时重查一次
      const again =
        (await this.baseSysUserEntity.find({ where: { phone } })) || [];
      const hit = again.find(r => Number(r.isDeleted) !== 1);
      if (!hit) {
        throw err;
      }
      return {
        userId: Number(hit.id),
        created: false,
        personId,
        user: hit,
      };
    }
    return {
      userId: Number(saved.id),
      created: true,
      personId,
      user: saved,
    };
  }

  /** 幂等写入/更新/启用身份行；同一来源行改派时停用旧身份行 */
  async upsertIdentity(
    userId: number | null | undefined,
    input: UserIdentityInput,
    opts: UpsertIdentityOptions = {}
  ): Promise<UpsertIdentityResult> {
    const identityType = this.normalizeIdentityType(input?.identityType);
    const sourceTable = cleanText(input?.sourceTable);
    const sourceId = Number(input?.sourceId);
    const uid = Number(userId);
    if (!identityType || !sourceTable || !Number.isFinite(sourceId) || sourceId < 0) {
      return { conflict: true, reason: 'invalid_identity' };
    }
    if (!Number.isFinite(uid) || uid <= 0) {
      if (!opts.dryRun) {
        return { conflict: true, reason: 'invalid_user' };
      }
    }
    const normalizedUserId = Number.isFinite(uid) && uid > 0 ? uid : 0;
    const dealerId =
      input?.dealerId != null && Number(input.dealerId) > 0
        ? Number(input.dealerId)
        : 0;
    const brandId =
      input?.brandId != null && Number(input.brandId) > 0
        ? Number(input.brandId)
        : 0;
    const roleId =
      input?.roleId != null && Number(input.roleId) > 0
        ? Number(input.roleId)
        : null;
    const label = cleanText(input?.label).slice(0, 255);
    const status = Number(input?.status) === 0 ? 0 : 1;
    const sort = Number.isFinite(Number(input?.sort))
      ? Number(input.sort)
      : 0;

    // 同一来源行（可跨账号/类型/归属）的现有身份行
    const rows =
      (await this.userIdentityEntity.find({
        where: { sourceTable, sourceId },
      })) || [];
    const exact = rows.find(
      r =>
        Number(r.userId) === normalizedUserId &&
        r.identityType === identityType &&
        Number(r.dealerId || 0) === dealerId
    );

    if (exact) {
      const patch = {
        roleId,
        brandId,
        label,
        status,
        sort,
      };
      const changed =
        (exact.roleId ?? null) !== roleId ||
        Number(exact.brandId || 0) !== brandId ||
        cleanText(exact.label) !== label ||
        Number(exact.status ?? 1) !== status ||
        Number(exact.sort || 0) !== sort;
      if (!changed || opts.dryRun) {
        return {
          identity: exact,
          identityId: Number(exact.id),
          created: false,
          updated: false,
          disabledIds: [],
        };
      }
      const saved = await this.userIdentityEntity.save({
        ...exact,
        ...patch,
        updateTime: new Date(),
      } as any);
      return {
        identity: saved,
        identityId: Number(saved.id),
        created: false,
        updated: true,
        disabledIds: [],
      };
    }

    // 来源行改派（换账号/换身份类型/换归属）→ 停用旧启用身份行
    const stale = rows.filter(
      r =>
        Number(r.status ?? 1) === 1 &&
        !(
          Number(r.userId) === normalizedUserId &&
          r.identityType === identityType &&
          Number(r.dealerId || 0) === dealerId
        )
    );
    const disabledIds = stale.map(r => Number(r.id));

    if (opts.dryRun) {
      return {
        identity: null,
        identityId: null,
        created: true,
        disabledIds,
      };
    }

    for (const old of stale) {
      await this.userIdentityEntity.update(
        { id: old.id },
        { status: 0, updateTime: new Date() }
      );
    }

    const entity: any = {
      userId: normalizedUserId,
      identityType,
      roleId,
      dealerId,
      brandId,
      sourceTable,
      sourceId,
      label,
      status,
      sort,
    };
    let saved: any;
    try {
      saved = await this.userIdentityEntity.save(entity);
    } catch (err: any) {
      // 并发兜底：唯一键冲突时重查同一键，视为已存在并更新
      const again =
        (await this.userIdentityEntity.find({
          where: { sourceTable, sourceId },
        })) || [];
      const hit = again.find(
        r =>
          Number(r.userId) === normalizedUserId &&
          r.identityType === identityType &&
          Number(r.dealerId || 0) === dealerId
      );
      if (!hit) throw err;
      saved = await this.userIdentityEntity.save({
        ...hit,
        roleId,
        brandId,
        label,
        status,
        sort,
        updateTime: new Date(),
      } as any);
      return {
        identity: saved,
        identityId: Number(saved.id),
        created: false,
        updated: true,
        disabledIds,
      };
    }
    return {
      identity: saved,
      identityId: Number(saved.id),
      created: true,
      disabledIds,
    };
  }

  /** 指定账号写入身份（upsertIdentity 别名，对外语义：分配身份） */
  async assignIdentity(
    userId: number,
    input: UserIdentityInput,
    opts: UpsertIdentityOptions = {}
  ): Promise<UpsertIdentityResult> {
    return this.upsertIdentity(userId, input, opts);
  }

  /** 某账号全部业务身份（sort 升序、id 升序） */
  async listByUser(userId: number): Promise<BaseUserIdentityEntity[]> {
    const uid = Number(userId);
    if (!Number.isFinite(uid) || uid <= 0) return [];
    const rows =
      (await this.userIdentityEntity.find({ where: { userId: uid } })) || [];
    return [...rows].sort((a, b) => {
      const sa = Number(a.sort || 0);
      const sb = Number(b.sort || 0);
      if (sa !== sb) return sa - sb;
      return Number(a.id) - Number(b.id);
    });
  }

  /**
   * 一步编排：人员主档 → 统一登录账号 → 业务身份。
   * 任一环节冲突（多命中/同号异名/手机号绑定他人账号等）立即返回 conflict，
   * 不自动合并；冲突时 mergedTo 指向候选/已存在人员主档 id 供人工处理。
   */
  async ensurePersonAndAccount(
    input: EnsurePersonAndAccountInput
  ): Promise<EnsurePersonAndAccountResult> {
    const identity = input?.identity;
    const dryRun = !!input?.dryRun;
    const personRes = await this.ensurePersonByPhone(input?.phone, input?.name, {
      sourceTable: identity?.sourceTable,
      sourceId: identity?.sourceId,
      dryRun,
    });
    if (personRes.conflict) {
      const candidates = personRes.candidates || [];
      const mergedTo =
        candidates.find(c => c?.id != null)?.id ??
        candidates.find(c => typeof c === 'number') ??
        null;
      return {
        conflict: true,
        reason: personRes.reason,
        candidates,
        personId: null,
        userId: null,
        identityId: null,
        mergedTo: mergedTo != null ? Number(mergedTo) : null,
      };
    }

    const person = personRes.person;
    const accountRes = await this.ensureAccountForPerson(person, {
      identity,
      phone: input?.phone,
      name: input?.name,
      username: input?.username,
      dealerName: input?.dealerName,
      isImport: input?.isImport,
      dryRun,
    });
    if (accountRes.conflict) {
      const candidates = accountRes.candidates || [];
      const mergedTo =
        candidates.find(c => c?.personId != null && Number(c.personId) > 0)
          ?.personId ?? null;
      return {
        conflict: true,
        reason: accountRes.reason,
        candidates,
        personId: personRes.personId ?? null,
        userId: null,
        identityId: null,
        mergedTo: mergedTo != null ? Number(mergedTo) : null,
      };
    }

    let identityRes: UpsertIdentityResult = {};
    if (identity) {
      identityRes = await this.upsertIdentity(
        accountRes.userId,
        identity,
        { dryRun }
      );
      if (identityRes.conflict) {
        return {
          conflict: true,
          reason: identityRes.reason || 'invalid_identity',
          candidates: [],
          personId: personRes.personId ?? null,
          userId: accountRes.userId ?? null,
          identityId: null,
          mergedTo: null,
        };
      }
    }

    return {
      conflict: false,
      personId: personRes.personId ?? null,
      person: personRes.person || null,
      userId: accountRes.userId ?? null,
      identityId: identityRes.identityId ?? null,
      identity: identityRes.identity || null,
      created: {
        person: !!personRes.created,
        account: !!accountRes.created,
        identity: !!identityRes.created,
      },
      personCreated: !!personRes.created,
      mergedTo: null,
    };
  }

  /** 按 name 或 label 查角色 id（找不到返回 null，不抛错） */
  async findRoleId(opts: {
    name?: string;
    label?: string;
  }): Promise<number | null> {
    if (!this.baseSysRoleEntity) return null;
    const where: any = {};
    if (opts?.name) where.name = opts.name;
    if (opts?.label) where.label = opts.label;
    if (Object.keys(where).length === 0) return null;
    try {
      const role = await this.baseSysRoleEntity.findOneBy(where);
      return role?.id ? Number(role.id) : null;
    } catch {
      return null;
    }
  }
}

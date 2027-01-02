import { Inject, InjectClient, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import { BaseUserIdentityEntity } from '../entity/sys/user_identity';
import { BaseSysUserEntity } from '../entity/sys/user';
import { BaseSysRoleEntity } from '../entity/sys/role';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { BaseSysMenuService } from './sys/menu';
import { BaseSysDepartmentService } from './sys/department';

/**
 * 后台身份列表项（登录返回 identities / identity/list / comm/person 摘要共用）
 */
export interface IdentityItem {
  id: number;
  identityType: string;
  label: string;
  dealerId: number;
  dealerName: string;
  brandId: number;
  brandName: string;
  roleId: number | null;
  roleName: string;
  /** 是否默认身份（按 sort/id 升序的第一条） */
  isDefault: boolean;
  /** 是否当前 token 选中的身份（identity/list 用） */
  isCurrent?: boolean;
}

/**
 * 统一身份登录态/权限/缓存服务（P1）
 *
 * 缓存 key（与现有 admin:token / admin:passwordVersion 机制兼容）：
 * - admin:perms:${userId}:${identityId} —— per-identity 权限（legacy 账号仍用 admin:perms:${userId}）
 * - admin:department:${userId} —— 当前身份角色对应部门权限
 * - admin:mustChangePassword:${userId} —— 强制改密标记（登录/改密时写入，缺失回落 DB）
 */
@Provide()
export class BaseIdentityService extends BaseService {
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

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Inject()
  baseSysMenuService: BaseSysMenuService;

  @Inject()
  baseSysDepartmentService: BaseSysDepartmentService;

  /** 某账号全部业务身份（sort 升序、id 升序） */
  async listRows(userId: number): Promise<BaseUserIdentityEntity[]> {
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

  /** 某账号启用的业务身份（status=1） */
  async listActiveRows(userId: number): Promise<BaseUserIdentityEntity[]> {
    return (await this.listRows(userId)).filter(
      r => Number(r.status ?? 1) === 1
    );
  }

  /** 按 id 取启用身份并校验归属 */
  async getActiveIdentityForUser(
    userId: number,
    identityId: number
  ): Promise<BaseUserIdentityEntity | null> {
    const uid = Number(userId);
    const iid = Number(identityId);
    if (!Number.isFinite(uid) || uid <= 0) return null;
    if (!Number.isFinite(iid) || iid <= 0) return null;
    const row = await this.userIdentityEntity.findOneBy({ id: iid });
    if (!row) return null;
    if (Number(row.userId) !== uid) return null;
    if (Number(row.status ?? 1) !== 1) return null;
    return row;
  }

  /** 身份对应后台角色 ids（roleId 为空 → 无后台权限） */
  identityRoleIds(identity: { roleId?: number | null }): number[] {
    const roleId = Number(identity?.roleId);
    return Number.isFinite(roleId) && roleId > 0 ? [roleId] : [];
  }

  /** 某批账号启用的业务身份（按 sort 升序、id 升序；短信多旧账号合并登录用） */
  async listActiveRowsForUsers(
    userIds: number[]
  ): Promise<BaseUserIdentityEntity[]> {
    const ids = Array.from(
      new Set(
        (userIds || [])
          .map(id => Number(id))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    if (ids.length === 0) return [];
    const rows =
      (await this.userIdentityEntity.find({ where: { userId: In(ids) } })) ||
      [];
    return rows
      .filter(r => Number(r.status ?? 1) === 1)
      .sort((a, b) => {
        const sa = Number(a.sort || 0);
        const sb = Number(b.sort || 0);
        if (sa !== sb) return sa - sb;
        return Number(a.id) - Number(b.id);
      });
  }

  /** 按身份 id 取启用身份行（不校验归属，供 selectIdentity 做同人账号校验） */
  async getActiveIdentityById(
    identityId: number
  ): Promise<BaseUserIdentityEntity | null> {
    const iid = Number(identityId);
    if (!Number.isFinite(iid) || iid <= 0) return null;
    const row = await this.userIdentityEntity.findOneBy({ id: iid });
    if (!row) return null;
    if (Number(row.status ?? 1) !== 1) return null;
    return row;
  }

  /** 组装后台身份展示项（补 dealerName/brandName/roleName/isDefault/isCurrent） */
  async buildItems(
    userId: number,
    currentIdentityId?: number | null
  ): Promise<IdentityItem[]> {
    const rows = await this.listActiveRows(userId);
    return this.buildItemsFromRows(rows, currentIdentityId);
  }

  /**
   * 组装多个账号的身份展示项（短信登录命中同人多个旧账号时取并集）
   */
  async buildItemsForUsers(
    userIds: number[],
    currentIdentityId?: number | null
  ): Promise<IdentityItem[]> {
    const rows = await this.listActiveRowsForUsers(userIds);
    return this.buildItemsFromRows(rows, currentIdentityId);
  }

  private async buildItemsFromRows(
    rows: BaseUserIdentityEntity[],
    currentIdentityId?: number | null
  ): Promise<IdentityItem[]> {
    if (rows.length === 0) return [];

    const dealerIds = Array.from(
      new Set(
        rows
          .map(r => Number(r.dealerId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    const brandIds = Array.from(
      new Set(
        rows
          .map(r => Number(r.brandId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    const roleIds = Array.from(
      new Set(
        rows
          .map(r => Number(r.roleId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );

    const dealerMap = new Map<number, string>();
    if (dealerIds.length > 0) {
      const dealers = await this.dealerDealerEntity.find({
        where: { id: In(dealerIds) },
      });
      for (const d of dealers || []) {
        dealerMap.set(Number(d.id), String(d.name || ''));
      }
    }
    const brandMap = new Map<number, string>();
    if (brandIds.length > 0) {
      const brands = await this.brandBrandEntity.find({
        where: { id: In(brandIds) },
      });
      for (const b of brands || []) {
        brandMap.set(Number(b.id), String(b.name || ''));
      }
    }
    const roleMap = new Map<number, string>();
    if (roleIds.length > 0) {
      const roles = await this.baseSysRoleEntity.find({
        where: { id: In(roleIds) },
      });
      for (const r of roles || []) {
        roleMap.set(Number(r.id), String(r.label || r.name || ''));
      }
    }

    const currentId =
      currentIdentityId != null ? Number(currentIdentityId) : null;
    return rows.map((row, index) => ({
      id: Number(row.id),
      identityType: String(row.identityType || ''),
      label: String(row.label || ''),
      dealerId: Number(row.dealerId || 0),
      dealerName: dealerMap.get(Number(row.dealerId)) || '',
      brandId: Number(row.brandId || 0),
      brandName: brandMap.get(Number(row.brandId)) || '',
      roleId: Number(row.roleId) > 0 ? Number(row.roleId) : null,
      roleName: roleMap.get(Number(row.roleId)) || '',
      isDefault: index === 0,
      ...(currentId != null ? { isCurrent: Number(row.id) === currentId } : {}),
    }));
  }

  /** 身份权限缓存 key */
  permsKey(userId: number, identityId: number): string {
    return `admin:perms:${Number(userId)}:${Number(identityId)}`;
  }

  /** 取身份权限（缓存命中直接用，缺失按身份角色计算并回填） */
  async getPermsForIdentity(
    userId: number,
    identityId: number
  ): Promise<string[]> {
    const key = this.permsKey(userId, identityId);
    const cached = await this.midwayCache?.get(key);
    if (cached !== undefined && cached !== null) {
      return Array.isArray(cached) ? cached : [];
    }
    const identity = await this.baseIdentityForCache(userId, identityId);
    if (!identity) return [];
    const roleIds = this.identityRoleIds(identity);
    const perms = roleIds.length
      ? (await this.baseSysMenuService.getPerms(roleIds)) || []
      : [];
    await this.midwayCache?.set(key, perms);
    return perms;
  }

  private async baseIdentityForCache(userId: number, identityId: number) {
    const row = await this.userIdentityEntity.findOneBy({
      id: Number(identityId),
    });
    if (!row) return null;
    if (Number(row.userId) !== Number(userId)) return null;
    if (Number(row.status ?? 1) !== 1) return null;
    return row;
  }

  /**
   * 登录/选身份后写当前身份的权限缓存与部门权限缓存
   */
  async cacheIdentitySession(
    userId: number,
    identity: BaseUserIdentityEntity
  ): Promise<string[]> {
    const roleIds = this.identityRoleIds(identity);
    const perms = roleIds.length
      ? (await this.baseSysMenuService.getPerms(roleIds)) || []
      : [];
    await this.midwayCache?.set(
      this.permsKey(userId, Number(identity.id)),
      perms
    );
    const isAdmin = await this.isAdminRoleIds(roleIds);
    const departments = await this.baseSysDepartmentService.getByRoleIds(
      roleIds,
      isAdmin
    );
    await this.midwayCache?.set(
      `admin:department:${Number(userId)}`,
      departments
    );
    return perms;
  }

  private async isAdminRoleIds(roleIds: number[]): Promise<boolean> {
    if (!roleIds || roleIds.length === 0) return false;
    const roles =
      (await this.baseSysRoleEntity.find({ where: { id: In(roleIds) } })) || [];
    return roles.some(r => String(r.label || '') === 'admin');
  }

  /** 强制改密标记：先读缓存，缺失回落 DB 并回填 */
  async isMustChangePassword(userId: number): Promise<boolean> {
    const key = `admin:mustChangePassword:${Number(userId)}`;
    const cached = await this.midwayCache?.get(key);
    if (cached !== undefined && cached !== null) {
      return Number(cached) === 1;
    }
    const user = await this.baseSysUserEntity.findOneBy({
      id: Number(userId),
    });
    const flag = Number(user?.mustChangePassword) === 1 ? '1' : '0';
    await this.midwayCache?.set(key, flag);
    return flag === '1';
  }

  async setMustChangePassword(userId: number, value: boolean): Promise<void> {
    await this.midwayCache?.set(
      `admin:mustChangePassword:${Number(userId)}`,
      value ? '1' : '0'
    );
  }
}

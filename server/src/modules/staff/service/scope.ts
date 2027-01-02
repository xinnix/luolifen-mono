import { Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, In, Equal, IsNull } from 'typeorm';
import { StaffStaffEntity } from '../entity/staff';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysRoleEntity } from '../../base/entity/sys/role';
import { BaseSysUserRoleEntity } from '../../base/entity/sys/user_role';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserExpertEntity } from '../../user/entity/expert';
import { BaseUserIdentityEntity } from '../../base/entity/sys/user_identity';

/**
 * 员工端统一范围解析结果(拆分方案 §3.3)
 */
export interface StaffScope {
  /** HQ-总部 DEALER-经销商 STORE-门店 SELF_GUID-美导本人 SELF_EXPERT-美容师本人 */
  scopeType: 'HQ' | 'DEALER' | 'STORE' | 'SELF_GUID' | 'SELF_EXPERT';
  /** 管理员账号 id(base_sys_user.id) */
  adminId: number;
  /** 小程序用户 id(staff_staff.id) */
  staffUserId: number;
  /** 所属经销商/门店 id(总部为其自身) */
  dealerId: number;
  dealerName: string;
  isStore: boolean;
  /** 总部 → … → 本级 的经销商 id 链(经销商看本级+下级用) */
  dealerPath: number[];
  /** 代理品牌 id(供签票与数据过滤取交集) */
  brandIds: number[];
  /** 角色/标签列表(签票 roles 字段) */
  roles: string[];
  /** 美导业务身份(user_guide.id,无则为空) */
  guideId?: number;
  /** 美容师业务身份(user_expert.id,无则为空) */
  expertId?: number;
  /** 员工姓名(管理账号姓名优先) */
  name: string;
  /** 员工手机号 */
  phone: string;
  /** 业务身份 id(base_user_identity.id,仅按身份解析时有值) */
  identityId?: number;
  /** 业务身份类型(HQ/DEALER/STORE/GUIDE/EXPERT,仅按身份解析时有值) */
  identityType?: string;
}

/**
 * 员工端统一范围解析(拆分方案 §5.2)
 *
 * 签票接口、只读查询接口、后续员工路由共用:数据范围一律来自这里,
 * 请求入参中的范围类参数一律忽略。判定顺序:总部 → 美导 → 美容师 → 门店 → 经销商。
 */
@Provide()
export class StaffScopeService {
  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  sysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BaseSysUserRoleEntity)
  sysUserRoleEntity: Repository<BaseSysUserRoleEntity>;

  @InjectEntityModel(BaseSysRoleEntity)
  sysRoleEntity: Repository<BaseSysRoleEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  expertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(BaseUserIdentityEntity)
  userIdentityEntity: Repository<BaseUserIdentityEntity>;

  /** 进程内缓存:key=staffUserId(legacy) 或 `${staffUserId}:${identityId}`,60 秒失效 */
  private cache = new Map<
    string | number,
    { scope: StaffScope | null; expireAt: number }
  >();
  private static CACHE_TTL_MS = 60 * 1000;

  /**
   * 按小程序用户 id 解析范围;登录态失效或账号停用时返回 null(调用方决定报错口径)
   */
  async resolveByStaffUserId(staffUserId: number): Promise<StaffScope | null> {
    const sid = Number(staffUserId);
    // 非法 id（undefined/NaN/非正数）直接视为解析失败，禁止带进 SQL 查询
    if (!Number.isInteger(sid) || sid <= 0) {
      return null;
    }
    const hit = this.cache.get(sid);
    if (hit && hit.expireAt > Date.now()) {
      return hit.scope;
    }
    const scope = await this.doResolve(sid);
    this.cache.set(sid, {
      scope,
      expireAt: Date.now() + StaffScopeService.CACHE_TTL_MS,
    });
    return scope;
  }

  /**
   * 按业务身份 id 解析范围(统一身份 P1):
   * identityType → HQ/DEALER/STORE/SELF_GUID/SELF_EXPERT,归属取身份行 dealerId(为 0 回落管理员 dealerId);
   * 同一人两个身份时各身份各自 scope,不再走 guide 优先硬编码。
   * 缓存 key 含 identityId。
   */
  async resolveByIdentity(
    staffUserId: number,
    identityId: number
  ): Promise<StaffScope | null> {
    const sid = Number(staffUserId);
    const iid = Number(identityId);
    if (!Number.isInteger(sid) || sid <= 0) {
      return null;
    }
    if (!Number.isInteger(iid) || iid <= 0) {
      return null;
    }
    const key = `${sid}:${iid}`;
    const hit = this.cache.get(key);
    if (hit && hit.expireAt > Date.now()) {
      return hit.scope;
    }
    const scope = await this.doResolveByIdentity(sid, iid);
    this.cache.set(key, {
      scope,
      expireAt: Date.now() + StaffScopeService.CACHE_TTL_MS,
    });
    return scope;
  }

  /**
   * 清除某用户的解析缓存(账号信息变更时调用)
   */
  clearCache(staffUserId?: number) {
    if (staffUserId == null) {
      this.cache.clear();
    } else {
      this.cache.delete(staffUserId);
      const prefix = `${Number(staffUserId)}:`;
      for (const key of Array.from(this.cache.keys())) {
        if (typeof key === 'string' && key.startsWith(prefix)) {
          this.cache.delete(key);
        }
      }
    }
  }

  /** 按业务身份行解析范围 */
  private async doResolveByIdentity(
    staffUserId: number,
    identityId: number
  ): Promise<StaffScope | null> {
    const iid = Number(identityId);
    if (!Number.isFinite(iid) || iid <= 0) {
      return null;
    }
    // 1. 小程序用户(必须启用)
    const staff = await this.staffEntity.findOneBy({
      id: Equal(staffUserId),
      status: 1,
    });
    if (!staff || !staff.adminId) {
      return null;
    }
    // 2. 管理员账号(必须启用)
    const admin = await this.sysUserEntity.findOneBy({
      id: Equal(staff.adminId),
      status: 1,
    });
    if (!admin || !admin.dealerId) {
      return null;
    }
    // 3. 身份行(必须属于该账号且启用)
    if (!this.userIdentityEntity) {
      return null;
    }
    const identity = await this.userIdentityEntity.findOneBy({
      id: Equal(iid),
      userId: Equal(admin.id),
      status: 1,
    });
    if (!identity) {
      return null;
    }
    const identityType = String(identity.identityType || '').toUpperCase();
    const scopeMap: Record<string, StaffScope['scopeType']> = {
      HQ: 'HQ',
      DEALER: 'DEALER',
      STORE: 'STORE',
      GUIDE: 'SELF_GUID',
      EXPERT: 'SELF_EXPERT',
    };
    const scopeType = scopeMap[identityType];
    if (!scopeType) {
      return null;
    }
    // 4. 经销商/门店(必须启用);身份 dealerId=0(HQ/无) 回落管理员 dealerId
    const targetDealerId =
      Number(identity.dealerId) > 0
        ? Number(identity.dealerId)
        : Number(admin.dealerId);
    if (!targetDealerId) {
      return null;
    }
    const dealer = await this.dealerEntity.findOneBy({
      id: Equal(targetDealerId),
    });
    if (!dealer || dealer.status === 0) {
      return null;
    }
    // 5. 经销商链(总部 → 本级)
    const dealerPath = await this.buildDealerPath(dealer);
    // 6. 角色标签:身份 roleId 对应角色优先,缺失回落账号角色
    let roles: string[] = [];
    if (Number(identity.roleId) > 0) {
      const role = await this.sysRoleEntity.findOneBy({
        id: Equal(Number(identity.roleId)),
      });
      if (role) {
        const label = role.label || role.name;
        if (label) roles = [label];
      }
    }
    if (roles.length === 0) {
      roles = await this.loadRoleLabels(admin.id);
    }
    // 7. 品牌:身份 brandId 优先,缺失回落经销商 brandIds
    const dealerBrandIds = (dealer.brandIds || [])
      .map(e => parseInt(e, 10))
      .filter(e => !isNaN(e));
    const brandIds =
      Number(identity.brandId) > 0
        ? [Number(identity.brandId)]
        : dealerBrandIds;
    const sourceId = Number(identity.sourceId);

    return {
      scopeType,
      adminId: admin.id,
      staffUserId: staff.id,
      dealerId: dealer.id,
      dealerName: dealer.name,
      isStore: dealer.isStore === 1,
      dealerPath,
      brandIds,
      roles,
      guideId: identityType === 'GUIDE' && sourceId > 0 ? sourceId : undefined,
      expertId:
        identityType === 'EXPERT' && sourceId > 0 ? sourceId : undefined,
      name: admin.name || admin.username || staff.nickname || '',
      phone: staff.phone || '',
      identityId: Number(identity.id),
      identityType,
    };
  }

  private async doResolve(staffUserId: number): Promise<StaffScope | null> {
    // 1. 小程序用户(必须启用)
    const staff = await this.staffEntity.findOneBy({
      id: Equal(staffUserId),
      status: 1,
    });
    if (!staff || !staff.adminId) {
      return null;
    }

    // 2. 管理员账号(必须启用)
    const admin = await this.sysUserEntity.findOneBy({
      id: Equal(staff.adminId),
      status: 1,
    });
    if (!admin || !admin.dealerId) {
      return null;
    }

    // 3. 经销商/门店(必须启用)
    const dealer = await this.dealerEntity.findOneBy({
      id: Equal(admin.dealerId),
    });
    if (!dealer || dealer.status === 0) {
      return null;
    }

    // 4. 经销商链(总部 → 本级)
    const dealerPath = await this.buildDealerPath(dealer);

    // 5. 业务身份反查(账号映射:user_guide/user_expert.adminUserId)
    //    禁用档案不再产生 SELF_* 判定(账号仍挂门店,落 STORE 兜底);
    //    档案 isDeleted 无默认值,存量可能是 NULL,OR 兼容;同表多条取 id 最小
    const guide = await this.guideEntity.findOne({
      where: [
        { adminUserId: admin.id, status: 1, isDeleted: 0 },
        { adminUserId: admin.id, status: 1, isDeleted: IsNull() as any },
      ],
      order: { id: 'ASC' },
    });
    const expert = guide
      ? null
      : await this.expertEntity.findOne({
          where: [
            { adminUserId: admin.id, status: 1, isDeleted: 0 },
            { adminUserId: admin.id, status: 1, isDeleted: IsNull() as any },
          ],
          order: { id: 'ASC' },
        });

    // 6. 判定归属:总部 → 美导 → 美容师 → 门店 → 经销商
    // 注意经销商层级默认值是 1,总部判定看层级 0 或无上级
    const isHq = dealer.level === 0 || !dealer.parentId;
    let scopeType: StaffScope['scopeType'];
    if (isHq) {
      scopeType = 'HQ';
    } else if (guide) {
      scopeType = 'SELF_GUID';
    } else if (expert) {
      scopeType = 'SELF_EXPERT';
    } else if (dealer.isStore === 1) {
      scopeType = 'STORE';
    } else {
      scopeType = 'DEALER';
    }

    // 7. 角色标签(签票 roles;「店长」是角色标签不是中文名)
    const roles = await this.loadRoleLabels(admin.id);

    return {
      scopeType,
      adminId: admin.id,
      staffUserId: staff.id,
      dealerId: dealer.id,
      dealerName: dealer.name,
      isStore: dealer.isStore === 1,
      dealerPath,
      brandIds: (dealer.brandIds || [])
        .map(e => parseInt(e, 10))
        .filter(e => !isNaN(e)),
      roles,
      guideId: guide?.id,
      expertId: expert?.id,
      name: admin.name || admin.username || staff.nickname || '',
      phone: staff.phone || '',
    };
  }

  /**
   * 从本级逐级上溯到总部,返回总部 → … → 本级 的 id 链
   */
  private async buildDealerPath(dealer: DealerDealerEntity): Promise<number[]> {
    const path: number[] = [dealer.id];
    let parentId = dealer.parentId;
    // 层级有限,上限 20 防脏数据死循环
    let guard = 20;
    while (parentId && guard-- > 0) {
      path.unshift(parentId);
      const parent = await this.dealerEntity.findOneBy({
        id: Equal(parentId),
      });
      parentId = parent?.parentId;
    }
    return path;
  }

  /**
   * 角色标签(base_sys_user_role → base_sys_role.label/name)
   */
  private async loadRoleLabels(adminId: number): Promise<string[]> {
    const relations = await this.sysUserRoleEntity.findBy({
      userId: Equal(adminId),
    });
    if (relations.length === 0) {
      return [];
    }
    const roles = await this.sysRoleEntity.findBy({
      id: In(relations.map(e => e.roleId)),
    });
    return roles.map(e => e.label || e.name).filter(Boolean);
  }
}

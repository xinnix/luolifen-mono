import { Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysUserRoleEntity } from '../../base/entity/sys/user_role';
import { BaseSysRoleEntity } from '../../base/entity/sys/role';
import { UserExpertEntity } from '../../user/entity/expert';
import { UserGuideEntity } from '../../user/entity/guide';
import { StaffStaffEntity } from '../../staff/entity/staff';
import { BaseUserIdentityEntity } from '../../base/entity/sys/user_identity';
import { OrgModel, OrgSourceData, buildWecomOrgModelFromData } from './model';

/**
 * 企微通讯录组织模型数据加载（mono DB 只读）
 *
 * 查询口径与 server/scripts/export-wecom-org.mjs 的 loadData 完全一致：
 * - dealer_dealer：isDeleted=0 AND status=1，id 升序
 * - base_sys_user：isDeleted=0（含停用，停用身份进入问题清单）
 * - base_sys_user_role JOIN base_sys_role：userId、roleId 升序
 * - user_expert：(isDeleted=0 OR isDeleted IS NULL)，含停用
 * - user_guide：isDeleted=0，含停用
 * - staff_staff：(isDeleted=0 OR isDeleted IS NULL)，含停用
 * - base_user_identity：全部（启用行在 buildMembers 中按 status=1 过滤，统一身份 P2）
 */
@Provide()
export class WecomOrgModelService {
  @InjectEntityModel(DealerDealerEntity)
  dealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  adminEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BaseSysUserRoleEntity)
  userRoleEntity: Repository<BaseSysUserRoleEntity>;

  @InjectEntityModel(BaseSysRoleEntity)
  roleEntity: Repository<BaseSysRoleEntity>;

  @InjectEntityModel(UserExpertEntity)
  expertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseUserIdentityEntity)
  userIdentityEntity: Repository<BaseUserIdentityEntity>;

  /** 读取模型所需原始数据（只读） */
  async loadData(): Promise<OrgSourceData> {
    const dealers = await this.dealerEntity.find({
      select: [
        'id',
        'name',
        'level',
        'status',
        'isStore',
        'parentId',
        'dealerCode',
        'brandIds',
        'isDeleted',
      ],
      where: { isDeleted: 0, status: 1 },
      order: { id: 'ASC' },
    });

    const admins = await this.adminEntity.find({
      select: ['id', 'name', 'phone', 'dealerId', 'status', 'isDeleted'],
      where: { isDeleted: 0 },
      order: { id: 'ASC' },
    });

    const adminRoles = await this.userRoleEntity
      .createQueryBuilder('ur')
      .innerJoin(BaseSysRoleEntity, 'r', 'r.id = ur.roleId')
      .select(['ur.userId AS userId', 'r.id AS roleId', 'r.name AS roleName'])
      .orderBy('ur.userId', 'ASC')
      .addOrderBy('r.id', 'ASC')
      .getRawMany();

    const experts = await this.expertEntity.find({
      select: [
        'id',
        'name',
        'phone',
        'storeId',
        'dealerId',
        'adminUserId',
        'status',
        'isDeleted',
      ],
      where: [{ isDeleted: 0 }, { isDeleted: IsNull() }],
      order: { id: 'ASC' },
    });

    const guides = await this.guideEntity.find({
      select: [
        'id',
        'name',
        'phone',
        'dealerId',
        'adminUserId',
        'status',
        'isDeleted',
      ],
      where: { isDeleted: 0 },
      order: { id: 'ASC' },
    });

    const staffs = await this.staffEntity.find({
      select: ['id', 'phone', 'adminId', 'nickname', 'status', 'isDeleted'],
      where: [{ isDeleted: 0 }, { isDeleted: IsNull() }],
      order: { id: 'ASC' },
    });

    const userIdentities = await this.userIdentityEntity.find({
      select: [
        'id',
        'userId',
        'identityType',
        'roleId',
        'dealerId',
        'brandId',
        'sourceTable',
        'sourceId',
        'label',
        'status',
        'sort',
      ],
      order: { id: 'ASC' },
    });

    return {
      dealers: dealers as any[],
      admins: admins as any[],
      adminRoles: adminRoles as any[],
      experts: experts as any[],
      guides: guides as any[],
      staffs: staffs as any[],
      userIdentities: userIdentities as any[],
    };
  }

  /** 读取数据并构建完整组织模型（可传 brandId 按品牌筛选） */
  async loadModel(options: { brandId?: number | null } = {}): Promise<OrgModel> {
    const data = await this.loadData();
    return buildWecomOrgModelFromData(data, options);
  }
}

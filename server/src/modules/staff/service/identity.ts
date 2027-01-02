import { Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Equal, In, Repository } from 'typeorm';
import { StaffStaffEntity } from '../entity/staff';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseUserIdentityEntity } from '../../base/entity/sys/user_identity';
import { StaffScopeService, StaffScope } from './scope';

/**
 * 员工身份列表项（GET /app/staff/identity/list 返回结构）
 */
export interface StaffIdentityItem {
  /** 员工账号 id(staff_staff.id) */
  staffId: number;
  /** 关联管理员账号 id(base_sys_user.id) */
  adminId: number;
  /** 展示姓名(范围解析口径) */
  name: string;
  /** 角色中文标签 */
  roleLabel: string;
  /** 角色范围类型 */
  scopeType: StaffScope['scopeType'];
  /** 所属组织/门店名(dealerName) */
  orgName: string;
  /** 是否当前身份 */
  isCurrent: boolean;
  /** 业务身份 id(base_user_identity.id)；legacy 行为 null */
  identityId: number | null;
  /** 业务身份类型(HQ/DEALER/STORE/GUIDE/EXPERT)；legacy 行为 null */
  identityType: string | null;
  /** 身份展示名(identity.label 优先,缺失回落 roleLabel) */
  label: string;
}

/** 范围类型 → 角色中文标签(未知回落「员工」) */
export function identityRoleLabel(scopeType: string): string {
  switch (scopeType) {
    case 'SELF_EXPERT':
      return '美容师';
    case 'SELF_GUID':
      return '美导';
    case 'STORE':
      return '门店店长';
    case 'DEALER':
      return '经销商负责人';
    case 'HQ':
      return '总部管理员';
    default:
      return '员工';
  }
}

/**
 * 当前登录员工名下可切换身份枚举。
 *
 * P1：以 base_user_identity（该员工对应 adminId / 同人 staff 行 adminId 的启用身份）为主，
 * 兼容旧数据把现有基于同 personId/同 adminId/身份键的多 staff_staff 行枚举结果合并去重：
 * - 有 identity 行的账号 → 每行一个身份项(identityId = base_user_identity.id)；
 * - 无 identity 行的 legacy 账号 → 保持 staffId 切换项(identityId = null)。
 * 最终过滤：status=1、未删除、关联 base_sys_user 启用，并能被范围解析成功。
 * 只读，不写库。
 */
@Provide()
export class StaffIdentityService {
  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  sysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BaseUserIdentityEntity)
  userIdentityEntity: Repository<BaseUserIdentityEntity>;

  @Inject()
  staffScopeService: StaffScopeService;

  /**
   * 枚举当前员工名下全部可用身份
   * @param staffUserId 当前登录员工 staff_staff.id
   * @param currentIdentityId 当前已选身份 id（标记 isCurrent；未选/legacy 传空）
   */
  async listByStaffUserId(
    staffUserId: number,
    currentIdentityId?: number | null
  ): Promise<StaffIdentityItem[]> {
    const sid = Number(staffUserId);
    // 非法 staffId（undefined/NaN/非正数）直接返回空列表，禁止带进 SQL 查询
    if (!Number.isInteger(sid) || sid <= 0) {
      return [];
    }
    const current = await this.staffEntity.findOneBy({
      id: Equal(sid),
    });
    if (!current || !this.isActiveStaff(current)) {
      return [];
    }

    // 候选行集合(同人判定三条线索)
    const candidateMap = new Map<number, StaffStaffEntity>();
    const addRow = (row?: StaffStaffEntity | null) => {
      if (row && row.id != null && Number(row.id) !== Number(current.id)) {
        candidateMap.set(Number(row.id), row);
      }
    };

    // 1. 同一人员主档
    if (current.personId && Number(current.personId) > 0) {
      const rows = await this.staffEntity.find({
        where: { personId: Equal(Number(current.personId)) },
      });
      rows.forEach(addRow);
    }

    // 2. 同一管理员账号
    if (current.adminId) {
      const rows = await this.staffEntity.find({
        where: { adminId: Equal(Number(current.adminId)) },
      });
      rows.forEach(addRow);
    }

    // 3. 已验证身份键命中的其它员工行(qywxUserId / openid / unionid 非空)
    const identityKeys: (keyof StaffStaffEntity)[] = [
      'qywxUserId',
      'openid',
      'unionid',
    ];
    for (const key of identityKeys) {
      const value = String((current as any)[key] ?? '').trim();
      if (!value) {
        continue;
      }
      const rows = await this.staffEntity.find({
        where: { [key]: value },
      });
      rows.forEach(addRow);
    }

    // 合并当前行 + 候选行，做有效性过滤
    const allRows = [current, ...candidateMap.values()];

    // 关联管理员启用校验(批量查一次)
    const adminIds = Array.from(
      new Set(
        allRows
          .map(r => Number(r.adminId))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    const enabledAdminIds = new Set<number>();
    if (adminIds.length > 0) {
      const admins = await this.sysUserEntity.find({
        where: { id: In(adminIds) },
      });
      for (const admin of admins) {
        if (
          admin &&
          Number(admin.status) === 1 &&
          Number(admin.isDeleted ?? 0) === 0
        ) {
          enabledAdminIds.add(Number(admin.id));
        }
      }
    }

    const activeStaffRows = allRows.filter(
      row =>
        this.isActiveStaff(row) &&
        row.adminId &&
        enabledAdminIds.has(Number(row.adminId))
    );
    const currentId = Number(current.id);
    // 某 adminId 对应的员工行：优先当前行，否则 id 最小
    const pickStaffRow = (adminId: number): StaffStaffEntity | null => {
      const rows = activeStaffRows
        .filter(r => Number(r.adminId) === Number(adminId))
        .sort((a, b) => {
          if (Number(a.id) === currentId) return -1;
          if (Number(b.id) === currentId) return 1;
          return Number(a.id) - Number(b.id);
        });
      return rows[0] || null;
    };

    // 业务身份行（该员工同人账号下的全部启用身份）
    let identityRows: BaseUserIdentityEntity[] = [];
    if (
      this.userIdentityEntity &&
      adminIds.length > 0 &&
      typeof this.userIdentityEntity.find === 'function'
    ) {
      const rows =
        (await this.userIdentityEntity.find({
          where: { userId: In(adminIds) },
        })) || [];
      identityRows = rows
        .filter(r => Number(r.status ?? 1) === 1)
        .sort((a, b) => {
          const sa = Number(a.sort || 0);
          const sb = Number(b.sort || 0);
          if (sa !== sb) return sa - sb;
          return Number(a.id) - Number(b.id);
        });
    }

    const items: StaffIdentityItem[] = [];
    const adminWithIdentity = new Set<number>();
    const curIdentityId =
      currentIdentityId != null && Number(currentIdentityId) > 0
        ? Number(currentIdentityId)
        : null;

    for (const identity of identityRows) {
      const adminId = Number(identity.userId);
      if (!enabledAdminIds.has(adminId)) {
        continue;
      }
      const staffRow = pickStaffRow(adminId);
      if (!staffRow) {
        continue;
      }
      if (typeof this.staffScopeService.resolveByIdentity !== 'function') {
        continue;
      }
      const scope = await this.staffScopeService.resolveByIdentity(
        Number(staffRow.id),
        Number(identity.id)
      );
      if (!scope) {
        continue;
      }
      adminWithIdentity.add(adminId);
      const roleLabel = identityRoleLabel(scope.scopeType);
      items.push({
        staffId: Number(staffRow.id),
        adminId,
        name: scope.name,
        roleLabel,
        scopeType: scope.scopeType,
        orgName: scope.dealerName,
        isCurrent:
          curIdentityId != null && Number(identity.id) === curIdentityId,
        identityId: Number(identity.id),
        identityType: String(identity.identityType || ''),
        label: String(identity.label || '') || roleLabel,
      });
    }

    // legacy 行：无业务身份行的账号保持按 staffId 切换
    const legacyItems: StaffIdentityItem[] = [];
    const seen = new Set<number>();
    for (const row of allRows) {
      const staffId = Number(row.id);
      if (!staffId || seen.has(staffId)) {
        continue;
      }
      // status=1、未删除、关联管理员启用
      if (!this.isActiveStaff(row)) {
        continue;
      }
      if (!row.adminId || !enabledAdminIds.has(Number(row.adminId))) {
        continue;
      }
      // 该账号已有业务身份项 → 不再重复出 legacy 项
      if (adminWithIdentity.has(Number(row.adminId))) {
        continue;
      }
      // 范围解析失败的跳过
      const scope = await this.staffScopeService.resolveByStaffUserId(staffId);
      if (!scope) {
        continue;
      }
      seen.add(staffId);
      const roleLabel = identityRoleLabel(scope.scopeType);
      legacyItems.push({
        staffId,
        adminId: scope.adminId,
        name: scope.name,
        roleLabel,
        scopeType: scope.scopeType,
        orgName: scope.dealerName,
        isCurrent: curIdentityId == null && staffId === currentId,
        identityId: null,
        identityType: null,
        label: roleLabel,
      });
    }
    legacyItems.sort((a, b) => a.staffId - b.staffId);

    return [...items, ...legacyItems];
  }

  /**
   * 校验目标 staffId 是否属于当前登录员工的同人身份集合
   */
  async canSwitchTo(currentStaffUserId: number, targetStaffId: number) {
    if (!targetStaffId || targetStaffId === currentStaffUserId) {
      return false;
    }
    const list = await this.listByStaffUserId(currentStaffUserId);
    return list.some(item => item.staffId === targetStaffId);
  }

  /**
   * 校验目标 identityId 是否属于当前登录员工（启用且可解析）
   */
  async canSelectIdentity(
    currentStaffUserId: number,
    identityId: number
  ): Promise<boolean> {
    const target = Number(identityId);
    if (!Number.isInteger(target) || target <= 0) {
      return false;
    }
    const list = await this.listByStaffUserId(currentStaffUserId, target);
    return list.some(
      item => item.identityId != null && Number(item.identityId) === target
    );
  }

  private isActiveStaff(row: StaffStaffEntity): boolean {
    return (
      Number(row.status) === 1 && Number((row as any).isDeleted ?? 0) !== 1
    );
  }
}

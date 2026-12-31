import { Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Equal, In, Repository } from 'typeorm';
import { StaffStaffEntity } from '../entity/staff';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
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
  /** 是否当前登录员工 */
  isCurrent: boolean;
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
 * 当前登录员工名下可切换身份枚举(一人两条及以上 staff_staff 行)。
 *
 * 同人判定优先级：
 * 1. staff_staff.personId 非空且相同(base_person 人员主档，首选)；
 * 2. 同一 adminId 的多条有效 staff_staff；
 * 3. 当前登录员工已验证身份键(qywxUserId/openid/unionid，非空)命中的其它 staff_staff 行。
 * 最终过滤：status=1、未删除、关联 base_sys_user 启用，并能被范围解析成功。
 * 只读，不写库。
 */
@Provide()
export class StaffIdentityService {
  @InjectEntityModel(StaffStaffEntity)
  staffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  sysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  staffScopeService: StaffScopeService;

  /**
   * 枚举当前员工名下全部可用身份(按 staffId 升序去重)
   */
  async listByStaffUserId(staffUserId: number): Promise<StaffIdentityItem[]> {
    const current = await this.staffEntity.findOneBy({
      id: Equal(staffUserId),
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

    const items: StaffIdentityItem[] = [];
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
      // 范围解析失败的跳过
      const scope = await this.staffScopeService.resolveByStaffUserId(staffId);
      if (!scope) {
        continue;
      }
      seen.add(staffId);
      items.push({
        staffId,
        adminId: scope.adminId,
        name: scope.name,
        roleLabel: identityRoleLabel(scope.scopeType),
        scopeType: scope.scopeType,
        orgName: scope.dealerName,
        isCurrent: staffId === Number(current.id),
      });
    }

    return items.sort((a, b) => a.staffId - b.staffId);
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

  private isActiveStaff(row: StaffStaffEntity): boolean {
    return (
      Number(row.status) === 1 && Number((row as any).isDeleted ?? 0) !== 1
    );
  }
}

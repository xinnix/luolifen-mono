import { Inject, InjectClient, ILogger, Logger, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Equal, In, Repository } from 'typeorm';
import { BaseSysUserEntity } from '../../entity/sys/user';
import { BaseSysPermsService } from './perms';
import * as _ from 'lodash';
import { BaseSysUserRoleEntity } from '../../entity/sys/user_role';
import * as md5 from 'md5';
import { BaseSysDepartmentEntity } from '../../entity/sys/department';
import { CachingFactory, MidwayCache } from '@midwayjs/cache-manager';
import { BaseSysRoleEntity } from '../../entity/sys/role';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { StaffStaffEntity } from '../../../staff/entity/staff';
import { UserExpertEntity } from '../../../user/entity/expert';
import { UserGuideEntity } from '../../../user/entity/guide';
import { MallOutboxService } from '../../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../../mall/open_mall_contract';
import {
  collectStaffDeactivatedWecomUserids,
  disableExpertAndGuideStatus,
  queryActiveExpertExtIds,
  resolveAdminBrandId,
} from '../person';
import { BaseIdentityService } from '../identity';

/**
 * 系统用户
 */
@Provide()
export class BaseSysUserService extends BaseService {
  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(BaseSysUserRoleEntity)
  baseSysUserRoleEntity: Repository<BaseSysUserRoleEntity>;

  @InjectEntityModel(BaseSysDepartmentEntity)
  baseSysDepartmentEntity: Repository<BaseSysDepartmentEntity>;

  @InjectClient(CachingFactory, 'default')
  midwayCache: MidwayCache;

  @Inject()
  baseSysPermsService: BaseSysPermsService;

  @InjectEntityModel(BaseSysRoleEntity)
  baseSysRoleEntity: Repository<BaseSysRoleEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;
  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;
  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Inject()
  baseIdentityService: BaseIdentityService;

  @Logger()
  logger: ILogger;

  @Inject()
  ctx;

  /**
   * 分页查询
   * @param query
   */
  async page(query) {
    const { keyWord, status, departmentIds = [], dealerId, dealerName } = query;
    const userId = this.ctx.admin.userId;
    const permsDepartmentArr = await this.baseSysPermsService.departmentIds(
      userId
    ); // 部门权限
    const sql = `
        SELECT
            a.id,a.name,a.nickName,a.headImg,a.email,a.remark,a.status,a.createTime,a.updateTime,a.username,a.phone,a.departmentId,a.dealerId,a.dealerName,a.brandIds,a.isImport,
            b.name as "departmentName"
        FROM
            base_sys_user a
            LEFT JOIN base_sys_department b on a.departmentId = b.id
        WHERE 1 = 1
            and a.isDeleted = 0
            ${this.setSql(
              !_.isEmpty(departmentIds),
              'and a.departmentId in (?)',
              [departmentIds]
            )}
            ${this.setSql(dealerId, 'and a.dealerId = ?', [dealerId])}
            ${this.setSql(status, 'and a.status = ?', [status])}
            ${this.setSql(keyWord, 'and (a.name LIKE ? or a.username LIKE ?)', [
              `%${keyWord}%`,
              `%${keyWord}%`,
            ])}
            ${this.setSql(dealerName, 'and a.dealerName LIKE ?', [
              `%${dealerName}%`,
            ])}
            ${this.setSql(true, 'and a.username != ?', ['admin'])}`;
    // ${this.setSql(
    //   this.ctx.admin.username !== 'admin',
    //   `and (a.departmentId in (?) or a.userId = ${userId})`,
    //   [!_.isEmpty(permsDepartmentArr) ? permsDepartmentArr : [null]]
    // )} ;
    const result = await this.sqlRenderPage(sql, query);
    // 匹配角色
    if (!_.isEmpty(result.list)) {
      const userIds = result.list.map(e => e.id);
      const roles: any[] = await this.nativeQuery(
        'SELECT b.name, a.userId, a.roleId FROM base_sys_user_role a LEFT JOIN base_sys_role b ON a.roleId = b.id WHERE a.userId in (?) ',
        [userIds]
      );
      result.list.forEach(e => {
        const arr = roles.filter(a => a.userId == e.id);

        e['roleIdList'] = arr.map(a => Number(a.roleId));
        e['roleName'] = arr.map(a => a.name).join(',');
      });
    }
    return result;
  }

  /**
   * 移动部门
   * @param departmentId
   * @param userIds
   */
  async move(departmentId, userIds) {
    await this.baseSysUserEntity.update({ id: In(userIds) }, { departmentId });
  }

  /**
   * 获得个人信息
   */
  async person(userId) {
    const info = await this.baseSysUserEntity.findOneBy({
      id: Equal(userId),
      isDeleted: 0,
    });
    if (!info) {
      throw new CoolCommException('用户不存在');
    }

    // 统一身份上下文（来自 token）：有 identityId 时按当前身份投影作用域字段
    const tokenAdmin: any = this.ctx?.admin || {};
    const currentIdentityId =
      tokenAdmin.identityScoped && tokenAdmin.identityId != null
        ? Number(tokenAdmin.identityId)
        : null;
    const identityRows = await this.baseIdentityService.listRows(userId);
    const identities =
      identityRows.length > 0
        ? await this.baseIdentityService.buildItems(userId, currentIdentityId)
        : [];
    const currentIdentity = currentIdentityId
      ? identities.find(i => i.id === currentIdentityId) || null
      : null;

    // 当前身份 / legacy 的经销商归属
    let effectiveDealerId = Number(info.dealerId) || 0;
    if (currentIdentity) {
      // HQ 身份 dealerId=0，投影为总部 dealerId=1（后台「dealerId == 1」总部判定口径）
      effectiveDealerId =
        currentIdentity.dealerId > 0
          ? currentIdentity.dealerId
          : currentIdentity.identityType === 'HQ'
          ? 1
          : effectiveDealerId;
    }
    const dealer = await this.dealerDealerEntity.findOneBy({
      id: effectiveDealerId,
      isDeleted: 0,
    });

    if (currentIdentity) {
      // per-identity 投影：dealerId/dealerName/brandIds/roleIdList/roleName
      const roleIds = currentIdentity.roleId ? [currentIdentity.roleId] : [];
      const roles = roleIds.length
        ? await this.baseSysRoleEntity.find({
            where: { id: In(roleIds) },
          })
        : [];
      info.roleIdList = roleIds;
      info.roleLabels = roles.map(e => e.label);
      info.roleName = roles.map(e => e.label || e.name).join(',');
      info.dealerId = effectiveDealerId;
      info.dealerName = dealer?.name || info.dealerName;
      if (currentIdentity.brandId > 0) {
        info.brandIds = [String(currentIdentity.brandId)];
      }
    } else {
      // legacy / 待选身份：保持原 union 角色信息
      const userRoles = await this.nativeQuery(
        'select a.roleId from base_sys_user_role a where a.userId = ?',
        [userId]
      );
      const roles = await this.baseSysRoleEntity.find({});

      if (userRoles && userRoles.length > 0) {
        info.roleIdList = userRoles.map(e => {
          return parseInt(e.roleId);
        });
        info.roleLabels = roles
          .filter(e => info.roleIdList.includes(e.id))
          .map(e => e.label);
        // 员工端展示与中文判断(如「店长」)都依赖 label,故 roleName 输出 label,name 兜底
        info.roleName = roles
          .filter(e => info.roleIdList.includes(e.id))
          .map(e => e.label || e.name)
          .join(',');
      }
    }

    delete info?.password;
    return {
      ...info,
      dealer,
      // 当前身份对象（单身份自动选中/已选身份）；legacy / 待选为 null
      identity: currentIdentity,
      // 该账号全部启用身份摘要（legacy 账号为空数组）
      identities,
    };
  }

  /**
   * 更新用户角色关系
   * @param user
   */
  async updateUserRole(user) {
    if (_.isEmpty(user.roleIdList)) {
      return;
    }
    if (user.username === 'admin') {
      throw new CoolCommException('非法操作~');
    }
    await this.baseSysUserRoleEntity.delete({ userId: user.id });
    if (user.roleIdList) {
      for (const roleId of user.roleIdList) {
        await this.baseSysUserRoleEntity.save({ userId: user.id, roleId });
      }
    }
    await this.baseSysPermsService.refreshPerms(user.id);
  }

  /**
   * 校验用户名未被占用，占用即抛「账号已经存在~」
   * 用户名区分大小写：「ABC」与「abc」视为不同账号；
   * 列排序规则 utf8mb4_0900_ai_ci 不区分，需显式二进制比较（导入口径与此一致）
   * @param username 待校验的用户名
   * @param excludeId 编辑场景排除自身；新增不传
   */
  private async assertUsernameFree(username: string, excludeId?: number) {
    const builder = this.baseSysUserEntity
      .createQueryBuilder('user')
      .where('user.username COLLATE utf8mb4_bin = :username', { username })
      .andWhere('user.isDeleted = 0');
    if (excludeId !== undefined && excludeId !== null) {
      builder.andWhere('user.id != :excludeId', { excludeId });
    }
    const exists = await builder.getOne();
    if (!_.isEmpty(exists)) {
      throw new CoolCommException('账号已经存在~');
    }
  }

  /**
   * 新增
   * @param param
   */
  async add(param) {
    // 所属经销商必填：实体列默认值为 1（总部），漏传会静默把账号挂到总部，必须显式拦截
    if (param.dealerId === undefined || param.dealerId === null) {
      throw new CoolCommException('新增失败：缺少所属经销商（dealerId）');
    }
    // 用户名占用校验与导入同口径（区分大小写，软删账号不占位）
    await this.assertUsernameFree(param.username);
    param.password = md5(param.password);
    const user = new BaseSysUserEntity();
    user.username = param.username;
    user.password = param.password;
    user.name = param.name;
    user.status = param.status;
    user.departmentId = param.departmentId;
    user.dealerId = param.dealerId;
    user.dealerName = param.dealerName;
    user.brandIds = param.brandIds;
    user.phone = param.phone;
    user.email = param.email;
    user.remark = param.remark;
    user.nickName = param.nickName;
    user.headImg = param.headImg;
    user.roleIdList = param.roleIdList;
    user.isImport = param.isImport || 0;
    user.brandIds = param.brandIds;
    await this.baseSysUserEntity.save(user);
    await this.updateUserRole(user);
    return user.id;
  }

  /**
   * 根据ID获得信息
   * @param id
   */
  public async info(id) {
    const info = await this.baseSysUserEntity.findOneBy({ id });
    const userRoles = await this.nativeQuery(
      'select a.roleId from base_sys_user_role a where a.userId = ?',
      [id]
    );
    const department = await this.baseSysDepartmentEntity.findOneBy({
      id: info.departmentId,
    });
    const roles = await this.baseSysRoleEntity.find({});
    if (info) {
      delete info.password;
      if (userRoles) {
        info.roleIdList = userRoles.map(e => {
          return parseInt(e.roleId);
        });
        info.roleLabels = roles
          .filter(e => info.roleIdList.includes(e.id))
          .map(e => e.label);
      }
    }
    delete info.password;
    if (department) {
      info.departmentName = department.name;
    }
    return info;
  }

  /**
   * 修改个人信息
   * @param param
   */
  public async personUpdate(param) {
    const id = this.ctx.admin.userId;
    // 白名单落库：该接口 @Body(ALL) 直收整个实体，报文可携带 username/dealerId 等任意列，
    // 必须只放行个人资料页实际提交的字段，防止把自己改成他人用户名或篡改归属
    const data: any = { id };
    if (param.headImg !== undefined) {
      data.headImg = param.headImg;
    }
    if (param.nickName !== undefined) {
      data.nickName = param.nickName;
    }
    if (!_.isEmpty(param.password)) {
      const oldPassword = md5(param.oldPassword);
      const userInfo = await this.baseSysUserEntity.findOneBy({ id });
      if (!userInfo) {
        throw new CoolCommException('用户不存在');
      }
      if (oldPassword !== userInfo.password) {
        throw new CoolCommException('原密码错误');
      }
      data.password = md5(param.password);
      data.passwordV = userInfo.passwordV + 1;
      await this.midwayCache.set(`admin:passwordVersion:${id}`, data.passwordV);
    }
    await this.baseSysUserEntity.save(data);
  }

  /**
   * 修改
   * @param param 数据
   */
  async update(param) {
    if (param.id && param.username === 'admin') {
      throw new CoolCommException('非法操作~');
    }
    // 编辑改名不允许撞已占用用户名（此前 update 从未查重，是重名账号的直接入口）。
    // 仅在用户名真正变化时校验：一是让不带 username 的局部更新（如级联禁用 status）照常通过，
    // 二是存量重复对未清理前，不因同名他号挡住无关编辑
    if (param.username) {
      const self = param.id
        ? await this.baseSysUserEntity.findOneBy({ id: param.id })
        : null;
      if (!self || self.username !== param.username) {
        await this.assertUsernameFree(param.username, param.id);
      }
    }
    if (!_.isEmpty(param.password)) {
      param.password = md5(param.password);
      const userInfo = await this.baseSysUserEntity.findOneBy({ id: param.id });
      if (!userInfo) {
        throw new CoolCommException('用户不存在');
      }
      param.passwordV = userInfo.passwordV + 1;
      await this.midwayCache.set(
        `admin:passwordVersion:${param.id}`,
        param.passwordV
      );
    } else {
      delete param.password;
    }
    if (param.status === 0) {
      await this.forbidden(param.id);
      // M3-R 停用事件：管理账号禁用 → 该账号名下员工小程序（staff_staff.adminId）
      // 全部即时失效商城侧会话。scope 解析第 2 步校验 admin.status=1，停用后中台
      // 不再签票；事件让美丽俱乐部按 staffExtId 标停用并作废活跃会话（不等 2 小时）。
      // 同时联动停用该管理员关联的一物一码专家/美导字典状态（不调企微停用，
      // 企微成员停用仅在人员主档离职 BasePersonService.setPersonStatus 做）。
      await this.handleAdminDeactivated(param.id);
    }
    await this.baseSysUserEntity.save(param);
    await this.updateUserRole(param);
  }

  /**
   * 禁用用户
   * @param userId
   */
  async forbidden(userId) {
    await this.midwayCache.del(`admin:token:${userId}`);
  }

  private warnLog(message: string, ...args: any[]): void {
    if (this.logger?.warn) {
      this.logger.warn(message, ...args);
    } else {
      console.warn(message, ...args);
    }
  }

  /**
   * 管理员停用联动（不阻断停用）：
   * 1) 停用该管理员关联的 user_expert / user_guide 字典状态（status=0 + 刷新 updateTime），
   *    口径与 BasePersonService.setPersonStatus 一致；
   * 2) 发 staff.deactivated 事件（有 staff_staff 行逐行发，无行也发一条省略 staffExtId）。
   */
  private async handleAdminDeactivated(adminUserId: number): Promise<void> {
    let admin: BaseSysUserEntity | null = null;
    try {
      admin = await this.baseSysUserEntity.findOneBy({
        id: Equal(adminUserId),
      });
    } catch (e) {
      this.warnLog('[员工停用] 查询管理员失败（不阻断停用）', e);
    }
    const personId = Number(admin?.personId);
    try {
      await disableExpertAndGuideStatus(
        this.userExpertEntity,
        this.userGuideEntity,
        {
          personId: Number.isFinite(personId) && personId > 0 ? personId : null,
          adminIds: [Number(adminUserId)],
          warn: msg => this.warnLog(msg),
        }
      );
    } catch (e) {
      this.warnLog('[员工停用] 专家/美导身份状态联动失败（不阻断停用）', e);
    }
    await this.emitStaffDeactivated(adminUserId, admin);
  }

  /**
   * 按管理员账号停用（供美容师离职等无人员主档场景复用）：
   * 停用 base_sys_user、名下 staff_staff，并发送 staff.deactivated。
   * 幂等：已停用的行不重复写；任何异常不阻断调用方主流程。
   */
  async deactivateByAdminId(adminUserId: number): Promise<void> {
    const id = Number(adminUserId);
    if (!Number.isFinite(id) || id <= 0) {
      return;
    }
    try {
      const admin = await this.baseSysUserEntity.findOneBy({ id });
      if (admin && Number(admin.status) !== 0) {
        await this.baseSysUserEntity.update({ id }, { status: 0 });
      }
      try {
        await this.midwayCache?.del?.(`admin:token:${id}`);
      } catch (err: any) {
        console.warn(
          `[员工停用] 清理管理员 ${id} token 缓存失败（不阻断停用）`,
          err?.message || err
        );
      }
      const staffRows = await this.staffStaffEntity.find({
        where: { adminId: id },
      });
      for (const staff of staffRows || []) {
        if (Number(staff.status) === 0) {
          continue;
        }
        try {
          await this.staffStaffEntity.update(
            { id: Number(staff.id) },
            { status: 0 }
          );
        } catch (err: any) {
          console.warn(
            `[员工停用] 停用员工 ${staff.id} 失败（不阻断停用）`,
            err?.message || err
          );
        }
      }
    } catch (err: any) {
      console.warn(
        `[员工停用] 按管理员 ${id} 停用失败（不阻断停用）`,
        err?.message || err
      );
    }
    await this.emitStaffDeactivated(id);
  }

  /**
   * M3-R 停用事件：adminId 反查名下员工小程序行，逐行发 staff.deactivated；
   * 无 staff_staff 行（纯后台/专家/美导身份）时也发一条，省略 staffExtId，
   * 身份键走 personExtId/expertExtIds/wecomUserids。
   * （契约键表见 mall/open_mall_contract OUTBOX_PAYLOAD_CONTRACT；emit 失败不阻断停用）。
   * 软删（delete → isDeleted=1）不属「停用流程」，本批不发，PR 已注明。
   */
  private async emitStaffDeactivated(
    adminUserId: number,
    adminRow?: BaseSysUserEntity | null
  ): Promise<void> {
    try {
      const staffRows =
        (await this.staffStaffEntity.find({
          where: { adminId: adminUserId },
        })) || [];
      const admin =
        adminRow !== undefined
          ? adminRow
          : await this.baseSysUserEntity.findOneBy({
              id: Equal(adminUserId),
            });
      const brandId = await resolveAdminBrandId(admin, this.dealerDealerEntity);
      // P1 离职交接身份键（可选扩展）：personExtId 取管理员行 personId（无则省略），
      // expertExtIds / wecomUserids 口径与 BasePersonService.setPersonStatus 一致。
      const personExtIdRaw = Number(admin?.personId);
      const personExtId =
        Number.isFinite(personExtIdRaw) && personExtIdRaw > 0
          ? personExtIdRaw
          : null;
      const expertExtIds = await queryActiveExpertExtIds(
        this.userExpertEntity,
        { personId: personExtId, adminIds: [Number(adminUserId)] }
      );
      const wecomUserids = collectStaffDeactivatedWecomUserids(
        staffRows,
        admin ? [admin] : []
      );
      if (staffRows.length === 0) {
        // 无 staff_staff 行也发一条：省略 staffExtId（不伪造员工 id）
        await this.mallOutboxService.emit({
          type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
          payload: {
            brandId: brandId ?? 0,
            phone: admin?.phone || '',
            ...(personExtId ? { personExtId } : {}),
            expertExtIds,
            wecomUserids,
          },
          brandId: brandId ?? 0,
          relatedType: 'base_sys_user',
          relatedId: Number(adminUserId),
          dedupeKey: `staff-deactivated-admin-${adminUserId}-${Math.floor(
            Date.now() / 1000
          )}`,
        });
        return;
      }
      for (const staff of staffRows) {
        await this.mallOutboxService.emit({
          type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
          payload: {
            brandId: brandId ?? 0,
            staffExtId: staff.id,
            phone: staff.phone || admin?.phone || '',
            ...(personExtId ? { personExtId } : {}),
            expertExtIds,
            wecomUserids,
          },
          brandId: brandId ?? 0,
          relatedType: 'staff_staff',
          relatedId: staff.id,
          dedupeKey: `staff-deactivated-${staff.id}-${Math.floor(
            Date.now() / 1000
          )}`,
        });
      }
    } catch (e) {
      // 停用主流程不受事件失败影响（outbox.emit 自吞落行错误，这里兜查询异常）
      this.warnLog(
        '[员工停用事件] staff.deactivated 埋点失败（不阻断停用）',
        e
      );
    }
  }

  async getInfoByPhone(phone: string) {
    const res = await this.baseSysUserEntity.findOne({
      where: {
        phone,
        isDeleted: 0,
      },
    });
    if (!res) {
      throw new CoolCommException('关联账户不存在');
    }
    return res;
  }
  async delete(ids: any): Promise<void> {
    await this.staffStaffEntity.update(
      {
        adminId: In(ids),
      },
      {
        adminId: null,
      }
    );
    await this.baseSysUserEntity.update(
      {
        id: In(ids),
      },
      {
        isDeleted: 1,
      }
    );
  }

  async getUserIdsByRoleLabel(roleLabel: string) {
    const roles = await this.baseSysRoleEntity.find({
      where: {
        label: roleLabel,
      },
    });
    if (!roles || roles.length === 0) {
      return [];
    }
    const roleIds = roles.map(e => e.id);
    const userRoles = await this.baseSysUserRoleEntity.find({
      where: { roleId: In(roleIds) },
    });
    return userRoles.map(e => e.userId);
  }
}

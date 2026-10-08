import { Inject, InjectClient, Provide } from '@midwayjs/core';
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
    const dealer = await this.dealerDealerEntity.findOneBy({
      id: info.dealerId,
      isDeleted: 0,
    });

    // 获取用户角色信息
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
      info.roleName = roles
        .filter(e => info.roleIdList.includes(e.id))
        .map(e => e.name)
        .join(',');
    }

    delete info?.password;
    return {
      ...info,
      dealer,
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
   * 新增
   * @param param
   */
  async add(param) {
    // 所属经销商必填：实体列默认值为 1（总部），漏传会静默把账号挂到总部，必须显式拦截
    if (param.dealerId === undefined || param.dealerId === null) {
      throw new CoolCommException('新增失败：缺少所属经销商（dealerId）');
    }
    // 用户名区分大小写：「ABC」与「abc」视为不同账号
    // 列排序规则 utf8mb4_0900_ai_ci 不区分，需显式二进制比较（导入口径与此一致）
    const exists = await this.baseSysUserEntity
      .createQueryBuilder('user')
      .where('user.username COLLATE utf8mb4_bin = :username', {
        username: param.username,
      })
      .andWhere('user.isDeleted = 0')
      .getOne();
    if (!_.isEmpty(exists)) {
      throw new CoolCommException('账号已经存在~');
    }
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
    param.id = this.ctx.admin.userId;
    if (!_.isEmpty(param.password)) {
      param.password = md5(param.password);
      const oldPassword = md5(param.oldPassword);
      const userInfo = await this.baseSysUserEntity.findOneBy({ id: param.id });
      if (!userInfo) {
        throw new CoolCommException('用户不存在');
      }
      if (oldPassword !== userInfo.password) {
        throw new CoolCommException('原密码错误');
      }
      param.passwordV = userInfo.passwordV + 1;
      await this.midwayCache.set(
        `admin:passwordVersion:${param.id}`,
        param.passwordV
      );
    } else {
      delete param.password;
    }
    await this.baseSysUserEntity.save(param);
  }

  /**
   * 修改
   * @param param 数据
   */
  async update(param) {
    if (param.id && param.username === 'admin') {
      throw new CoolCommException('非法操作~');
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

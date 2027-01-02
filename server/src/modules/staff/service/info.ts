import { BaseService, CoolCommException } from '@cool-midway/core';
import { Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import * as md5 from 'md5';
import { Equal, Repository } from 'typeorm';
import { v1 as uuid } from 'uuid';
import { PluginService } from '../../plugin/service/info';
import { StaffStaffEntity } from '../entity/staff';
import { StaffWxService } from './wx';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysUserService } from '../../base/service/sys/user';
import { StaffProvisionService } from './provision';
import { BasePersonService } from '../../base/service/person';
import { StaffScopeService } from './scope';

/**
 * 用户信息
 */
@Provide()
export class StaffStaffService extends BaseService {
  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  pluginService: PluginService;

  @Inject()
  staffWxService: StaffWxService;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  staffProvisionService: StaffProvisionService;

  @Inject()
  basePersonService: BasePersonService;

  @Inject()
  staffScopeService: StaffScopeService;

  @Inject()
  ctx;

  /**
   * 绑定小程序手机号（同时统一写入人员主档 phone 身份键，失败不阻断旧流程）
   * @param userId
   * @param code
   * @param encryptedData
   * @param iv
   */
  async bindPhone(userId: number, code: any) {
    const phone = await this.staffWxService.getPhoneNumber(code);
    await this.staffStaffEntity.update(
      { id: Equal(userId) },
      { phone: phone.phoneNumber }
    );
    if (this.basePersonService) {
      try {
        const staff = await this.staffStaffEntity.findOneBy({
          id: Equal(userId),
        });
        if (staff) {
          const target = { ...staff, phone: phone.phoneNumber };
          let personId =
            target.personId && Number(target.personId) > 0
              ? Number(target.personId)
              : null;
          // 冲突回指：原挂空自动主档 P1 而新手机号唯一命中有效主档 P2 时，改挂 P2 并把 P1 标记合并
          if (
            personId &&
            typeof (this.basePersonService as any)
              .tryRepointEmptyStaffPerson === 'function'
          ) {
            const repoint = await (
              this.basePersonService as any
            ).tryRepointEmptyStaffPerson(target, phone.phoneNumber);
            if (repoint?.repointed && repoint.personId) {
              personId = Number(repoint.personId);
              target.personId = personId;
            }
          }
          if (!personId) {
            // 无 personId（或未改挂）：ensureStaffPerson 直接用新手机号解析唯一主档
            personId = await this.basePersonService.ensureStaffPerson(target);
          }
          if (personId) {
            const res = await this.basePersonService.bindIdentity({
              personId,
              identityType: 'phone',
              identityValue: phone.phoneNumber,
              sourceTable: 'staff_staff',
              sourceId: Number(userId),
              isPrimary: 1,
              verified: 1,
            });
            if (!res.ok) {
              console.warn(
                `[staff-bindPhone] 员工 ${userId} 写人员主档 phone 身份键失败: ${
                  res.reason
                } ${(res.conflictPersonIds || []).join(',')}`
              );
            }
            // 同时补写 staff_openid / 真实 unionid 身份键（冲突只 warn）
            if (
              typeof (this.basePersonService as any).bindStaffWxIdentity ===
              'function'
            ) {
              await (this.basePersonService as any).bindStaffWxIdentity({
                ...target,
                personId,
              });
            }
          }
        }
      } catch (err: any) {
        console.warn(
          `[staff-bindPhone] 员工 ${userId} 挂接人员主档失败（不影响绑定手机号）: ${
            err?.message || err
          }`
        );
      }
    }
    return phone;
  }

  /**
   * 获取用户信息
   * @param id
   * @returns
   */
  async person(id) {
    const info = await this.staffStaffEntity.findOneBy({ id: Equal(id) });
    let admin = null;
    if (info.adminId) {
      try {
        admin = await this.baseSysUserService.person(info.adminId);
      } catch (err) {}
    } else {
      // this.bindAdmin(id);
    }

    // 已选业务身份：按当前身份投影 dealerId/dealerName（legacy 保持原口径）
    const identityId = this.ctx?.staff?.identityId;
    let identityScope: any = null;
    if (
      identityId != null &&
      this.staffScopeService &&
      typeof this.staffScopeService.resolveByIdentity === 'function'
    ) {
      try {
        identityScope = await this.staffScopeService.resolveByIdentity(
          Number(id),
          Number(identityId)
        );
      } catch (err) {
        identityScope = null;
      }
    }

    return {
      ...info,
      dealerId: identityScope?.dealerId ?? admin?.dealerId,
      dealerName: identityScope?.dealerName ?? admin?.dealerName,
      ...(identityId != null ? { identityId: Number(identityId) } : {}),
      admin: admin
        ? {
            ...admin,
            ...(identityScope
              ? {
                  dealerId: identityScope.dealerId,
                  dealerName: identityScope.dealerName,
                }
              : {}),
          }
        : admin,
    };
  }

  /**
   * 注销
   * @param userId
   */
  async logoff(userId: number) {
    await this.staffStaffEntity.update(
      { id: userId },
      {
        status: 2,
        phone: null,
        unionid: null,
        nickname: `已注销-00${userId}`,
        avatar: null,
      }
    );
  }

  /**
   * 更新用户信息
   * @param id
   * @param param
   * @returns
   */
  async updatePerson(id, param) {
    const info = await this.person(id);
    if (!info) throw new CoolCommException('用户不存在');
    try {
      // 修改了头像要重新处理
      if (param.avatar && info.avatar != param.avatar) {
        const file = await this.pluginService.getInstance('upload');
        param.avatar = await file.downAndUpload(param.avatar, uuid() + '.png');
      }
    } catch (err) {}
    try {
      return await this.staffStaffEntity.update({ id }, param);
    } catch (err) {
      throw new CoolCommException('更新失败，参数错误或者手机号已存在');
    }
  }

  /**
   * 查询当前用户手机号可关联的管理员账号列表
   * 同一手机号名下可能有多个门店账号（一人管多店），登录时需让用户选择
   * 查无可关联账号时,先按手机号自动供给员工账号(美导/美容师档案派生,幂等),再查一次
   */
  async listBindAdmins(userId: number) {
    const info = await this.person(userId);
    if (!info?.phone) {
      return [];
    }
    let list = await this.baseSysUserEntity.find({
      where: { phone: info.phone, isDeleted: 0, status: 1 },
      order: { id: 'ASC' },
    });
    if (list.length === 0) {
      // 登录时自动建号(主路径):手机号命中启用档案则派生账号,失败返回原空列表
      await this.staffProvisionService.provisionByPhone(info.phone);
      list = await this.baseSysUserEntity.find({
        where: { phone: info.phone, isDeleted: 0, status: 1 },
        order: { id: 'ASC' },
      });
    }
    // 脱敏返回，仅用于前端展示选择
    return list.map(item => ({
      id: item.id,
      username: item.username,
      name: item.name || item.nickName,
      headImg: item.headImg,
      dealerId: item.dealerId,
      dealerName: item.dealerName,
    }));
  }

  /**
   * 关联管理员账户
   * @param userId
   * @param adminId 可选；同手机号存在多个门店账号时由用户选择指定，不传则按手机号自动匹配
   */
  async bindAdmin(userId: number, adminId?: number) {
    const info = await this.person(userId);
    if (!info) throw new CoolCommException('用户不存在');
    if (!info.phone) throw new CoolCommException('请先绑定手机号');

    if (adminId) {
      // 用户指定账号：校验该账号手机号与当前用户一致，防止越权绑定他人账号
      const admin = await this.baseSysUserEntity.findOneBy({
        id: adminId,
        phone: info.phone,
        isDeleted: 0,
      });
      if (!admin) {
        throw new CoolCommException('关联账户不存在');
      }
      await this.staffStaffEntity.update({ id: userId }, { adminId: admin.id });
      return admin;
    }

    // 未指定：保持原逻辑，按手机号自动匹配；查无账号时先供给再匹配
    let admin;
    try {
      admin = await this.baseSysUserService.getInfoByPhone(info.phone);
    } catch (err) {
      // 登录时自动建号(主路径):手机号命中启用档案则派生账号,仍无则维持原报错
      await this.staffProvisionService.provisionByPhone(info.phone);
      admin = await this.baseSysUserService.getInfoByPhone(info.phone);
    }
    await this.staffStaffEntity.update({ id: userId }, { adminId: admin.id });
    return admin;
  }
}

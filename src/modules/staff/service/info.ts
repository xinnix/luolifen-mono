import { BaseService, CoolCommException } from '@cool-midway/core';
import { Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import * as md5 from 'md5';
import { Equal, Repository } from 'typeorm';
import { v1 as uuid } from 'uuid';
import { PluginService } from '../../plugin/service/info';
import { StaffStaffEntity } from '../entity/staff';
import { StaffWxService } from './wx';
import { BaseSysUserService } from '../../base/service/sys/user';

/**
 * 用户信息
 */
@Provide()
export class StaffStaffService extends BaseService {
  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @Inject()
  pluginService: PluginService;

  @Inject()
  staffWxService: StaffWxService;

  @Inject()
  baseSysUserService: BaseSysUserService;

  /**
   * 绑定小程序手机号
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

    return {
      ...info,
      dealerId: admin?.dealerId,
      dealerName: admin?.dealerName,
      admin: admin,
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
   * 关联管理员账户
   * @param userId
   */
  async bindAdmin(userId: number) {
    // 找到用户信息并拿到手机号
    try {
      const info = await this.person(userId);
      if (!info) throw new CoolCommException('用户不存在');
      // 找到管理员账户

      const admin = await this.baseSysUserService.getInfoByPhone(info.phone);
      await this.staffStaffEntity.update(
        { id: userId },
        {
          adminId: admin.id,
        }
      );
      return admin;
    } catch (err) {
      throw new CoolCommException('关联账户不存在');
    }
    // 更新用户信息
  }
}

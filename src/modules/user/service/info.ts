import { BaseService, CoolCommException } from '@cool-midway/core';
import { Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import * as md5 from 'md5';
import { Equal, Repository } from 'typeorm';
import { v1 as uuid } from 'uuid';
import { PluginService } from '../../plugin/service/info';
import { UserInfoEntity } from '../entity/info';
import { UserSmsService } from './sms';
import { UserWxWithmultiEndService } from './wxWithmultiEnd';
import { UserWxEntity } from '../entity/wx';
import { UserAccountEntity } from '../entity/account';
import { PHONE_ALREADY_BOUND } from '../constant/errorCode';
/**
 * 用户信息
 */
@Provide()
export class UserInfoService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;

  @Inject()
  pluginService: PluginService;

  @Inject()
  userSmsService: UserSmsService;

  @Inject()
  userWxService: UserWxWithmultiEndService;

  /**
   * 绑定小程序手机号
   * @param userId
   * @param code
   * @param encryptedData
   * @param iv
   */
  // async miniPhone(
  //   userId: number,
  //   appId: string,
  //   code: any,
  //   encryptedData: any,
  //   iv: any
  // ) {
  //   const phone = await this.userWxService.miniPhone(
  //     appId,
  //     code,
  //     encryptedData,
  //     iv
  //   );
  //   await this.userInfoEntity.update({ id: Equal(userId) }, { phone });
  //   return phone;
  // }

  /**
   * 获取用户信息
   * @param id
   * @returns
   */
  async person(id) {
    if (!id) return;
    const info = await this.userInfoEntity.findOneBy({ id: Equal(id) });
    delete info.password;
    delete info.memberCode;
    delete info.description;
    return {
      ...info,
    };
  }

  /**
   * 注销
   * @param userId
   */
  async logoff(userId: number) {
    await this.userInfoEntity.update(
      { id: userId },
      {
        status: 2,
        phone: null,
        unionid: null,
        nickName: `已注销-00${userId}`,
        avatarUrl: null,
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
    // 手机号唯一性：同一手机号不允许被第二个微信账号绑定，从源头防「同号多账号」导致积分账户分裂
    if (param?.phone) {
      const exists = await this.userInfoEntity.findOne({ where: { phone: param.phone } });
      if (exists && exists.id !== info.id) {
        throw new CoolCommException('该手机号已绑定其他账号，请联系客服', PHONE_ALREADY_BOUND);
      }
    }
    try {
      return await this.userInfoEntity.update({ id: info.id }, param);
      // return await this.userInfoEntity.update({ id }, param);
    } catch (err) {
      throw new CoolCommException('更新失败，参数错误或者手机号已存在');
    }
  }

  /**
   * 更新密码
   * @param userId
   * @param password
   * @param 验证码
   */
  async updatePassword(userId, password, code) {
    const user = await this.userInfoEntity.findOneBy({ id: userId });
    const check = await this.userSmsService.checkCode(user.phone, code);
    if (!check) {
      throw new CoolCommException('验证码错误');
    }
    await this.userInfoEntity.update(user.id, { password: md5(password) });
  }

  /**
   * 绑定手机号
   * @param userId
   * @param phone
   * @param code
   */
  async bindPhone(userId, phone) {
    // 手机号唯一性：同一手机号不允许被第二个微信账号绑定，从源头防「同号多账号」导致积分账户分裂
    const exists = await this.userInfoEntity.findOne({ where: { phone } });
    if (exists && exists.id !== userId) {
      throw new CoolCommException('该手机号已绑定其他账号，请联系客服', PHONE_ALREADY_BOUND);
    }
    await this.userInfoEntity.update({ id: userId }, { phone });
    // 绑定手机号后，同步用户身份
    this.coolEventManager.emit('user.login', {
      userId,
      phone,
    });
  }
}

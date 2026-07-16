import { Config, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Equal, Repository } from 'typeorm';
import { StaffStaffEntity } from '../entity/staff';
import { StaffWxService } from './wx';
import * as jwt from 'jsonwebtoken';
import { BaseSysLoginService } from '../../base/service/sys/login';
import { v1 as uuid } from 'uuid';
import * as md5 from 'md5';
import { PluginService } from '../../plugin/service/info';

/**
 * 登录
 */
@Provide()
export class StaffLoginService extends BaseService {
  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @Inject()
  staffWxService: StaffWxService;

  @Config('module.staff.jwt')
  jwtConfig;

  @Inject()
  baseSysLoginService: BaseSysLoginService;

  @Inject()
  pluginService: PluginService;

  /**
   * 保存微信信息
   * @param wxUserInfo
   * @param type
   * @returns
   */
  async saveWxInfo(wxUserInfo) {
    const find: any = { openid: wxUserInfo.openid };
    let wxInfo: any = await this.staffStaffEntity.findOneBy(find);
    if (wxInfo) {
      wxUserInfo.id = wxInfo.id;
    }
    return this.staffStaffEntity.save({
      ...wxUserInfo,
    });
  }

  /**
   * 小程序登录 - 支持分步登录
   * @param loginData 登录数据对象
   */
  async mini(loginData) {
    const { code, encryptedData, iv, phoneCode, signature } = loginData;

    // 如果没有phoneCode，说明是第一步微信登录
    if (!phoneCode) {
      let wxUserInfo = await this.staffWxService.miniUserInfo(
        code,
        encryptedData,
        iv,
        null,
        null
      );
      if (wxUserInfo) {
        // 保存微信信息
        wxUserInfo = await this.saveWxInfo(wxUserInfo);
        return await this.wxLoginToken(wxUserInfo);
      }
    } else {
      // 如果有phoneCode，说明是完整登录（包含手机号）
      let wxUserInfo = await this.staffWxService.miniUserInfo(
        code,
        encryptedData,
        iv,
        phoneCode,
        signature
      );
      if (wxUserInfo) {
        // 保存微信信息
        wxUserInfo = await this.saveWxInfo(wxUserInfo);
        return await this.wxLoginToken(wxUserInfo);
      }
    }
  }

  /**
   * 微信登录 获得token
   * @param wxUserInfo 微信用户信息
   * @returns
   */
  async wxLoginToken(wxUserInfo) {
    const unionid = wxUserInfo.unionid ? wxUserInfo.unionid : wxUserInfo.openid;
    let userInfo: any = await this.staffStaffEntity.findOneBy({ unionid });
    if (!userInfo) {
      // const file = await this.pluginService.getInstance('upload');
      // const avatarUrl = await file.downAndUpload(
      //   wxUserInfo.avatarUrl,
      //   uuid() + '.png'
      // );
      userInfo = {
        unionid,
        openid: wxUserInfo.openid,
        nickname: wxUserInfo.nickName,
        avatar: wxUserInfo.avatarUrl,
        gender: wxUserInfo.gender,
      };
      await this.staffStaffEntity.insert(userInfo);
    } else if (userInfo.status === 0) {
      throw new CoolCommException('该账号已被禁用，请联系管理员');
    }
    return this.token({ id: userInfo.id });
  }

  /**
   * 刷新token
   * @param refreshToken
   */
  async refreshToken(refreshToken) {
    try {
      const info = jwt.verify(refreshToken, this.jwtConfig.secret);
      if (!info['isRefresh']) {
        throw new CoolCommException('token类型非refreshToken');
      }
      const userInfo = await this.staffStaffEntity.findOneBy({
        id: info['id'],
      });
      if (!userInfo || userInfo.status === 0) {
        throw new CoolCommException('该账号已被禁用，请联系管理员');
      }
      return this.token({ id: userInfo.id });
    } catch (e) {
      throw new CoolCommException(
        '刷新token失败，请检查refreshToken是否正确或过期'
      );
    }
  }

  /**
   * 获得token
   * @param info
   * @returns
   */
  async token(info) {
    const { expire, refreshExpire } = this.jwtConfig;
    return {
      expire,
      token: await this.generateToken(info),
      refreshExpire,
      refreshToken: await this.generateToken(info, true),
    };
  }

  /**
   * 生成token
   * @param tokenInfo 信息
   */
  async generateToken(info, isRefresh = false) {
    const { expire, refreshExpire, secret } = this.jwtConfig;
    const user = await this.staffStaffEntity.findOneBy({ id: Equal(info.id) });
    const tokenInfo = {
      isRefresh,
      ...info,
      tenantId: user?.tenantId,
      adminId: user?.adminId,
    };
    return jwt.sign(tokenInfo, secret, {
      expiresIn: isRefresh ? refreshExpire : expire,
    });
  }
}

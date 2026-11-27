import { Config, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Equal, Repository } from 'typeorm';
import { StaffStaffEntity } from '../entity/staff';
import { StaffWxService } from './wx';
import * as jwt from 'jsonwebtoken';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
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

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  staffWxService: StaffWxService;

  @Config('module.staff.jwt')
  jwtConfig;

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
      // 实体 isDeleted 无默认值，新建必须显式置 0，否则落库为 NULL，
      // 后续按 isDeleted=0 的查询（如账号登录按手机号合并）会匹配不到
      isDeleted: wxInfo?.isDeleted ?? 0,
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
   * 账号密码登录（安卓 App / 非微信环境）
   * 复用后台管理员(base_sys_user)的账号体系校验，登录后仍签发 staff token，
   * 使 staff 端现有接口与鉴权中间件无需改动。
   * @param params { username, password }
   */
  async accountLogin(params: { username: string; password: string }) {
    // 1、用后台管理员表校验账号密码
    // 用户名精确匹配（区分大小写），与创建时唯一性检查同口径
    const user = await this.baseSysUserEntity
      .createQueryBuilder('user')
      .where('user.username COLLATE utf8mb4_bin = :username', {
        username: params.username,
      })
      .andWhere('user.isDeleted = 0')
      .getOne();
    if (!user || user.status === 0 || user.password !== md5(params.password)) {
      throw new CoolCommException('账户或密码不正确');
    }

    // 2、找/建 staff 记录并绑定 adminId（决策：登录时自动创建）
    let staff = await this.staffStaffEntity.findOneBy({
      adminId: user.id,
      isDeleted: 0,
    });
    if (!staff) {
      // 若该手机号已存在独立 staff 记录（如之前微信登录创建过但未绑定），先尝试按手机号匹配合并
      if (user.phone) {
        const byPhone = await this.staffStaffEntity.findOneBy({
          phone: user.phone,
          isDeleted: 0,
        });
        if (byPhone && !byPhone.adminId) {
          await this.staffStaffEntity.update(
            { id: byPhone.id },
            { adminId: user.id, phone: user.phone }
          );
          staff = await this.staffStaffEntity.findOneBy({ id: byPhone.id });
        }
      }
      if (!staff) {
        staff = await this.staffStaffEntity.save({
          openid: '',
          unionid: `admin-${user.id}`,
          nickname: user.nickName || user.username,
          avatar: user.headImg || '',
          phone: user.phone || '',
          adminId: user.id,
          status: 1,
          isDeleted: 0,
        });
      }
    }
    if (staff.status === 0) {
      throw new CoolCommException('该账号已被禁用，请联系管理员');
    }

    // 3、签发 staff token（现有通用方法）
    const data = await this.token({ id: staff.id });
    // 附带账号展示信息，供小程序多账号快照直接入列，无需二次请求
    return {
      ...data,
      staffId: staff.id,
      adminId: user.id,
      nickname: user.name || user.nickName || staff.nickname || params.username,
      avatar: user.headImg || staff.avatar || '',
      dealerName: user.dealerName || '',
      phone: user.phone || staff.phone || '',
    };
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
        isDeleted: 0,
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

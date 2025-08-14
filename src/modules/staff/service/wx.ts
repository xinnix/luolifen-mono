import { BaseService, CoolCache, CoolCommException } from '@cool-midway/core';
import { Config, Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import axios from 'axios';
import * as crypto from 'crypto';
import * as moment from 'moment';
import { Equal, Repository } from 'typeorm';
import { v1 as uuid } from 'uuid';
import { PluginService } from '../../plugin/service/info';
import { StaffStaffEntity } from '../entity/staff';

/**
 * 微信
 */
@Provide()
export class StaffWxService extends BaseService {
  @Config('module.staff')
  config;

  @InjectEntityModel(StaffStaffEntity)
  staffStaffEntity: Repository<StaffStaffEntity>;

  @Inject()
  pluginService: PluginService;

  /**
   * 获得微信accessToken 不用code
   * @param appid
   * @param secret
   */
  @CoolCache(7000)
  public async getWxToken(type = 'mp') {
    const conf = this.config.wx[type];
    if (!conf) {
      throw new CoolCommException('微信配置错误');
    }
    const result = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
      params: {
        grant_type: 'client_credential',
        appid: conf.appid,
        secret: conf.secret,
      },
    });
    return result.data;
  }

  /**
   * 获得用户信息
   * @param token
   */
  async openOrMpUserInfo(token) {
    return await axios
      .get('https://api.weixin.qq.com/sns/userinfo', {
        params: {
          access_token: token.access_token,
          openid: token.openid,
          lang: 'zh_CN',
        },
      })
      .then(res => {
        return res.data;
      });
  }

  /**
   * 获得小程序session
   * @param code 微信code
   * @param conf 配置
   */
  async miniSession(code) {
    const appid = this.config.wx.mini.appid;
    const secret = this.config.wx.mini.secret;
    if (!secret) {
      throw new CoolCommException('小程序配置错误');
    }
    const result = await axios.get(
      'https://api.weixin.qq.com/sns/jscode2session',
      {
        params: {
          appid,
          secret,
          js_code: code,
          grant_type: 'authorization_code',
        },
      }
    );

    return result.data;
  }

  /**
   * 获得小程序用户信息
   * @param code
   * @param encryptedData
   * @param iv
   */
  async miniUserInfo(code, encryptedData, iv, phoneCode, signature) {
    const session = await this.miniSession(code);
    let phoneInfo = null;
    if (session.errcode) {
      throw new CoolCommException('登录失败，请重试');
    }
    if (phoneCode) {
      phoneInfo = await this.getPhoneNumber(phoneCode);
    }

    const info: any = await this.miniDecryptData(
      encryptedData,
      iv,
      session.session_key
    );
    if (info) {
      delete info['watermark'];
      return {
        ...info,

        phone: phoneInfo?.phoneNumber,
        openid: session['openid'],
        unionid: session['unionid'] || session['openid'],
      };
    }
    return null;
  }
  async getPhoneNumber(code) {
    const { access_token } = await this.getWxToken('mini');
    const params = {
      code: code,
    };
    const result = await axios.post(
      `https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=${access_token}`,
      params
    );
    if (result?.data.errcode) {
      throw new CoolCommException(
        '获取手机号失败，请刷新重试' + result.data.errmsg
      );
    }

    return result.data.phone_info;
  }

  /**
   * 小程序信息解密
   * @param encryptedData
   * @param iv
   * @param sessionKey
   */
  async miniDecryptData(encryptedData, iv, sessionKey) {
    sessionKey = Buffer.from(sessionKey, 'base64');
    encryptedData = Buffer.from(encryptedData, 'base64');
    iv = Buffer.from(iv, 'base64');
    try {
      // 解密
      const decipher = crypto.createDecipheriv('aes-128-cbc', sessionKey, iv);
      // 设置自动 padding 为 true，删除填充补位
      decipher.setAutoPadding(true);
      // @ts-ignore
      let decoded = decipher.update(encryptedData, 'binary', 'utf8');
      // @ts-ignore
      decoded += decipher.final('utf8');
      // @ts-ignore
      decoded = JSON.parse(decoded);
      return decoded;
    } catch (err) {
      throw new CoolCommException('获得信息失败');
    }
  }
}

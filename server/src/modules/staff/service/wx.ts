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
   * 微信小程序 jscode2session 抽象：code -> 原始 session 响应
   * @param code 微信 code
   */
  async jscode2Session(code: string) {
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
   * 获得小程序session
   * @param code 微信code
   */
  async miniSession(code) {
    return await this.jscode2Session(code);
  }

  /**
   * 用微信小程序 code 换取真实身份（openid + 真实 unionid，无 unionid 返回 null）。
   * 校验微信 errcode 与 openid 非空，失败抛 CoolCommException。
   */
  async miniIdentityByCode(
    code: string
  ): Promise<{ openid: string; unionid: string | null }> {
    const trimmed = typeof code === 'string' ? code.trim() : '';
    if (!trimmed) {
      throw new CoolCommException('缺少微信登录凭证');
    }
    const session: any = await this.jscode2Session(trimmed);
    if (!session || session.errcode) {
      throw new CoolCommException(
        `微信登录凭证校验失败${
          session?.errcode ? `（errcode=${session.errcode}）` : ''
        }`
      );
    }
    const openid =
      typeof session.openid === 'string' ? session.openid.trim() : '';
    if (!openid) {
      throw new CoolCommException('微信登录凭证未返回 openid');
    }
    const rawUnionid =
      typeof session.unionid === 'string' ? session.unionid.trim() : '';
    return {
      openid,
      unionid: rawUnionid || null,
    };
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
        // 仅返回真实 unionid（微信未返回时为 null，不再用 openid 顶替）
        unionid: session['unionid'] || null,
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

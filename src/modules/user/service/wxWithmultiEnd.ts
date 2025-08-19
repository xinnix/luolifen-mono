import { Config, Inject, Provide, Scope, ScopeEnum } from '@midwayjs/core';
import { BaseService, CoolCache, CoolCommException } from '@cool-midway/core';
import axios from 'axios';
import * as crypto from 'crypto';
import { v1 as uuid } from 'uuid';
import * as moment from 'moment';
import { UserFileService } from './file';
import { BrandConfEntity } from '../../brand/entity/conf';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
const stream = require('stream');
/**
 * 微信
 */
@Scope(ScopeEnum.Request, { allowDowngrade: true })
@Provide()
export class UserWxWithmultiEndService extends BaseService {
  @Config('module.user')
  config;

  @Inject()
  userFileService: UserFileService;

  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;

  async getPhoneNumber(appId, code) {
    const { access_token } = await this.getUserWxToken(appId, 'mini');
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
   * 在网页版上获得微信配置
   * @param appId
   * @param appSecret
   * @param url 当前网页的URL，不包含#及其后面部分(必须是调用JS接口页面的完整URL)
   */
  public async getWxMpConfig(appid, url: string) {
    const token = await this.getUserWxToken(appid, 'mini');
    const ticket = await axios.get(
      'https://api.weixin.qq.com/cgi-bin/ticket/getticket',
      {
        params: {
          access_token: token.access_token,
          type: 'jsapi',
          url: url,
        },
      }
    );

    // 返回结果集
    const result = {
      timestamp: parseInt(moment().valueOf() / 1000 + ''),
      nonceStr: uuid(),
      appId: appid, //appid
      signature: '',
    };
    const signArr = [];
    signArr.push('jsapi_ticket=' + ticket.data.ticket);
    signArr.push('noncestr=' + result.nonceStr);
    signArr.push('timestamp=' + result.timestamp);
    signArr.push('url=' + decodeURI(url));
    // 敏感信息加密处理
    result.signature = crypto
      .createHash('sha1')
      .update(signArr.join('&'))
      .digest('hex')
      .toUpperCase();
    return result;
  }

  /**
   * 获得微信accessToken 不用code
   * @param appid
   * @param secret
   */
  @CoolCache(7000)
  public async getUserWxToken(appId, type = 'mini') {
    //从 brandconf 里找到相应的 appid 和 secret
    const conf = await this.brandConfEntity.findOneBy({
      appId,
    });
    if (!conf) {
      throw new CoolCommException('微信配置错误');
    }
    const result = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
      params: {
        grant_type: 'client_credential',
        appid: conf.appId,
        secret: conf.secret,
      },
    });
    return result.data;
  }

  /**
   * 获得小程序session
   * @param code 微信code
   * @param conf 配置
   */
  async miniSession(appId, code) {
    //从 brandconf 里找到相应的 appid 和 secret
    const res = await this.brandConfEntity.findOneBy({
      appId,
    });
    const secret = res.secret;
    if (!secret) {
      throw new CoolCommException('小程序配置错误');
    }
    const result = await axios.get(
      'https://api.weixin.qq.com/sns/jscode2session',
      {
        params: {
          appid: appId,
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
  async miniUserInfo(appId, code, encryptedData, iv, phoneCode, signature) {
    const session = await this.miniSession(appId, code);
    let phoneInfo = null;
    if (session.errcode) {
      throw new CoolCommException('登录失败，请重试');
    }
    if (phoneCode) {
      phoneInfo = await this.getPhoneNumber(appId, phoneCode);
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
        appId,
        phone: phoneInfo?.phoneNumber,
        openid: session['openid'],
        unionid: session['unionid'] || session['openid'],
      };
    }
    return null;
  }

  /**
   * 获得小程序手机
   * @param code
   * @param encryptedData
   * @param iv
   */
  async miniPhone(appid, code, encryptedData, iv) {
    const session = await this.miniSession(appid, code);
    if (session.errcode) {
      throw new CoolCommException('获取手机号失败，请刷新重试');
    }
    return await this.miniDecryptData(encryptedData, iv, session.session_key);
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

  /**
   * 获取带参数的小程序码
   * @returns object
   */
  async getWxCode(appId, param) {
    const { scene, page } = param;
    const token = await this.getUserWxToken(appId, 'mini');
    const data = {
      scene,
      page,
      width: 400,
      env_version: 'release', //release'trial' develop,
      is_hyaline: true,
      check_path: false,
    };
    const res = await axios.post(
      `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${token.access_token}`,
      data,
      {
        responseType: 'arraybuffer',
      }
    );

    if (res.data.errcode) {
      if (res.data.errcode === 40001) {
        // await this.cacheManager.del('staffmini');
        return await this.getWxCode(appId, param);
      }

      throw new CoolCommException(res.data.errmsg);
    }
    const imgBuffer = Buffer.from(res.data, 'binary');

    // 创建一个bufferstream
    let bufferStream = new stream.PassThrough();
    //将Buffer写入
    bufferStream.end(imgBuffer);

    // fs.write()
    // console.log(img64)

    // const imgStaream = await fs.createReadStream(imgBuffer);
    const res1 = await this.userFileService.uploadFromStream(bufferStream);
    return res1;
  }
  async sendSubscribeMsg(openid, templateId, data, conf?) {
    const params = {
      template_id: templateId,
      data,
      touser: openid,
      miniprogram_state: 'formal',
      lang: 'zh_CN',
      ...conf,
    };
    const token = await this.getUserWxToken('mini');
    const res = await axios.post(
      `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${token.access_token}`,
      params
    );
    console.log('send subscribe msg res.data', res.data);
    return res.data;
  }

  // async genUrlLink(path, query) {
  //   const params = {
  //     path,
  //     query,
  //     expire_type: 1,
  //     expire_interval: 30,
  //     env_version: 'release',
  //   };
  //   const token = await this.getUserWxToken('mini');
  //   const res = await axios.post(
  //     `https://api.weixin.qq.com/wxa/generate_urllink?access_token=${token.access_token}`,
  //     params
  //   );
  //   if (res?.data.errcode) {
  //     throw new CoolCommException('获取URLLink失败，请刷新重试');
  //   }
  //   return res.data.url_link;
  // }

  // async printedTextOCR(url) {
  //   const token = await this.getUserWxToken('mini');
  //   const res = await axios.post(
  //     `https://api.weixin.qq.com/cv/ocr/comm?access_token=${token.access_token}&img_url=${url}`
  //     // {
  //     //   img_url: url,
  //     // }
  //   );
  //   if (res?.data.errcode) {
  //     throw new CoolCommException('识别失败，请刷新重试');
  //   }

  //   return res.data;
  // }
}

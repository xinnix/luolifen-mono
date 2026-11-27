import { Config, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import * as crypto from 'crypto';
import { parseString, Builder } from 'xml2js';
import axios from 'axios';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { UserInfoEntity } from '../entity/info';
import { Repository } from 'typeorm';

/**
 * 描述
 */
@Provide()
export class UserWxmpService extends BaseService {
  @Config('module.user')
  config;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  /**
   * 描述
   */
  checkSignature(signature: string, timestamp, nonce, token) {
    // 将token、timestamp、nonce三个参数按照字典序排序
    const arr = [token, timestamp, nonce].sort();
    // 将排序后的参数拼接起来
    const str = arr.join('');
    // 对拼接后的字符串进行sha1加密
    const sha1 = crypto.createHash('sha1');
    sha1.update(str);
    const result = sha1.digest('hex');
    return result === signature;
  }
  xml2json(xml: string): any {
    let result: any;
    parseString(xml, { mergeAttrs: true }, (err, res) => {
      console.log(xml, res);
      result = res.xml;
    });
    return result;
  }

  json2xml(json: any): any {
    const builder = new Builder();
    const xml = builder.buildObject({ xml: json });
    return xml;
  }

  /**
   * 获得token嗯
   * @param code
   * @param conf
   */
  // @CoolCache(300)
  async getMpToken() {
    const conf = this.config.wx.mp;
    const result = await axios.post(
      'https://api.weixin.qq.com/cgi-bin/stable_token',
      {
        appid: conf.appid,
        secret: conf.secret,
        grant_type: 'client_credential',
      }
    );
    return result.data;
  }

  /**
   * 获得用户信息
   * @param token
   */
  async getMpUserInfo(openid) {
    const token = await this.getMpToken();
    console.log('token', token);
    return await axios
      .get(' https://api.weixin.qq.com/cgi-bin/user/info', {
        params: {
          access_token: token.access_token,
          openid,
          lang: 'zh_CN',
        },
      })
      .then(res => {
        return res.data;
      });
  }
  //todo 暂时注释后期优化
  async updateUserMpOpenIdByUnionId(unionid, mpOpenId) {
    //先通过unionid找到用户
    const user = await this.userInfoEntity.findOneBy({ unionid });
    if (!user) {
      // 没有找到用户，新建用户
      const userInfo = new UserInfoEntity();
      userInfo.unionid = unionid;
      // userInfo.mpOpenId = mpOpenId;
      return await this.userInfoEntity.save(userInfo);
    } else {
      // if (!user.mpOpenId) {
      //   user.mpOpenId = mpOpenId;
      //   return await this.userInfoEntity.save(user);
      // }
    }
  }

  async sendTemplateMessage(mpOpenid, templateId, data, conf?) {
    const token = await this.getMpToken();
    const params = {
      touser: mpOpenid,
      template_id: templateId,
      miniprogram: {
        appid: this.config.wx.mini.appid,
        pagepath: conf?.pagepath || null,
      },
      data,
    };

    return await axios
      .post(
        ' https://api.weixin.qq.com/cgi-bin/message/template/send?access_token=' +
          token.access_token,
        params
      )
      .then(res => {
        return res.data;
      });
  }

  // async setMenu() {
  //   const token = await this.getMpToken();
  //   const params = {
  //     button: [
  //       {
  //         name: '申报无忧',
  //         sub_button: [
  //           {
  //             type: 'miniprogram',
  //             name: '申报无忧v1.0',
  //             url: 'http://yunling.ltd',
  //             appid: 'wx1862f0911ca5668b',
  //             pagepath: 'pages/index/home',
  //           },
  //           {
  //             type: 'miniprogram',
  //             name: '申报无忧v2.0',
  //             url: 'http://yunling.ltd',
  //             appid: 'wxbd9bdd0bc1f154fb',
  //             pagepath: 'pages/index/home',
  //           },
  //         ],
  //       },
  //     ],
  //   };

  //   return await axios
  //     .post(
  //       ' https://api.weixin.qq.com/cgi-bin/menu/create?access_token=' +
  //         token.access_token,
  //       params
  //     )
  //     .then(res => {
  //       return res.data;
  //     });
  // }

  /**
   * 获取 jsapi_ticket
   */
  async getJsApiTicket() {
    const token = await this.getMpToken();
    const result = await axios.get(
      'https://api.weixin.qq.com/cgi-bin/ticket/getticket',
      {
        params: {
          access_token: token.access_token,
          type: 'jsapi',
        },
      }
    );
    return result.data;
  }

  /**
   * 获取前端 JSSDK 配置参数
   * @param url 前端当前页面的完整URL（不包含#后内容）
   */
  async getJssdkConfig(url: string) {
    const conf = this.config.wx.mp;
    const ticketData = await this.getJsApiTicket();
    const jsapi_ticket = ticketData.ticket;

    const nonceStr = Math.random().toString(36).slice(2, 17);
    const timestamp = Math.floor(Date.now() / 1000);

    // 生成 signature
    const str = `jsapi_ticket=${jsapi_ticket}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${url}`;
    const sha1 = crypto.createHash('sha1');
    sha1.update(str);
    const signature = sha1.digest('hex');

    return {
      appId: conf.appid,
      timestamp,
      nonceStr,
      signature,
    };
  }
}

import { Provide } from '@midwayjs/core';
import { BaseService, CoolCache } from '@cool-midway/core';
import axios from 'axios';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { isStaging } from '../../../comm/env';
/**
 * 微信
 */
@Provide()
export class MsgQywxService extends BaseService {
  @InjectEntityModel(ConfConfEntity)
  confConfEntity: Repository<ConfConfEntity>;

  /**
   * 获得企业微信access_token
   * @param cropid
   * @param corpsecret
   */
  @CoolCache(6000)
  public async getQyWxToken() {
    const conf = await this.confConfEntity.findOne({
      where: {},
    });
    const result = await axios.get(
      ' https://qyapi.weixin.qq.com/cgi-bin/gettoken',
      {
        params: {
          grant_type: 'client_credential',
          corpid: conf.corpId,
          corpsecret: conf.corpSecret,
        },
      }
    );
    return result.data;
  }

  async sendQywxMsg(userIds, msg) {
    // 测试环境不向真人发消息，只留日志
    if (isStaging()) {
      console.log('[staging] 已拦截企微消息，未发送', { userIds, msg });
      return { errcode: 0, errmsg: 'staging: skipped' };
    }
    const { access_token } = await this.getQyWxToken();
    const conf = await this.confConfEntity.findOne({
      where: {},
    });
    const res = await axios.post(
      'https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=' +
        access_token,
      {
        touser: userIds,
        msgtype: 'text',
        agentid: conf.agentId,
        text: {
          content: msg,
        },
      }
    );
    console.log('send qywx msg res.data', res.data);
    return res.data;
  }
}

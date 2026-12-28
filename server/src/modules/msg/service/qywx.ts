import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import axios from 'axios';
import { isStaging } from '../../../comm/env';
import {
  GroupWecomService,
  WecomNotConfiguredError,
} from '../../staff/service/wecom_client';

/**
 * 企微库存预警消息服务（复用集团企微客户端配置与 access_token 缓存）
 */
@Provide()
export class MsgQywxService extends BaseService {
  @Inject()
  groupWecomService: GroupWecomService;

  /**
   * 获得集团企业微信 access_token（复用 GroupWecomService 缓存与 env→conf_conf 配置）
   */
  public async getQyWxToken() {
    const cfg = await this.groupWecomService.getConfig();
    const access_token = await this.groupWecomService.getAccessToken(
      cfg.corpId,
      cfg.secret
    );
    return { access_token };
  }

  async sendQywxMsg(userIds, msg) {
    // 测试环境不向真人发消息，只留日志
    if (isStaging()) {
      console.log('[staging] 已拦截企微消息，未发送', { userIds, msg });
      return { errcode: 0, errmsg: 'staging: skipped' };
    }
    const cfg = await this.groupWecomService.getConfig();
    if (!cfg.agentId || !Number.isInteger(cfg.agentId) || cfg.agentId <= 0) {
      throw new WecomNotConfiguredError('集团企业微信未配置有效的 agentId');
    }
    const access_token = await this.groupWecomService.getAccessToken(
      cfg.corpId,
      cfg.secret
    );
    const res = await axios.post(
      `https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=${encodeURIComponent(
        access_token
      )}`,
      {
        touser: userIds,
        msgtype: 'text',
        agentid: cfg.agentId,
        text: {
          content: msg,
        },
      },
      { timeout: 5000 }
    );
    console.log('send qywx msg res.data', res.data);
    return res.data;
  }
}

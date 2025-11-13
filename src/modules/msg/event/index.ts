import { Inject, Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { MsgMsgEntity } from '../entity/msg';
import { MsgQywxService } from '../service/qywx';
/**
 * 库存事件处理服务
 */
@CoolEvent()
export class MsgEvent {
  @Logger()
  logger: ILogger;

  @Inject()
  msgQywxService: MsgQywxService;

  /**
   * 处理出库事件
   */
  @Event('msg.create')
  async handleMsgCreate(params: any) {
    const { userId, type, value } = params;
    const msg = new MsgMsgEntity();
    msg.userId = userId;
    msg.type = type;
    msg.value = value;
    if (type === 'ADD_POINT') {
      msg.description = `恭喜您获得${value}积分`;
      msg.title = '积分到账';
    }
    await msg.save();
  }

  /**
   * 处理出库事件
   */
  @Event('msg.qywx.send')
  async handleQywxMsgSend(params: any) {
    const { userIds, msg } = params;
    await this.msgQywxService.sendQywxMsg(userIds, msg);
  }
}

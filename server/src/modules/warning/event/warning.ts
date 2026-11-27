import { Inject, Logger } from '@midwayjs/core';
import { CoolEvent, CoolEventManager, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, IsNull, LessThan, Not, Repository } from 'typeorm';
import { WarningWarningEntity } from '../entity/warning';
import { ILogger } from '@midwayjs/logger';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysUserService } from '../../base/service/sys/user';
/**
 * 库存事件处理服务
 */

@CoolEvent()
export class InventoryWarningEvent {
  @InjectEntityModel(WarningWarningEntity)
  warningWarningEntity: Repository<WarningWarningEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;
  @Logger()
  logger: ILogger;
  @Inject()
  baseSysUserService: BaseSysUserService;
  @Inject()
  coolEventManager: CoolEventManager;

  @Event('warning.create')
  async warning(data: any) {
    const { dealerId, warningType, detail, level = 3, meta } = data;
    await this.generateWarning(dealerId, warningType, detail, level, meta);
  }

  //产生预警的私有方法
  private async generateWarning(
    dealerId: number,
    warningType: string,
    detail: string,
    level = 3,
    meta?: any
  ) {
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: dealerId },
    });
    await this.warningWarningEntity.save({
      dealerId,
      dealerName: dealer.name,
      warningType,
      detail,
      level,
      status: 0,
      triggerTime: new Date(),
      meta,
    });
    // todo 根据各种情况推送预警信息给相应人员
    this.logger.info('发送企业微信消息');
    const recverIds = await this.baseSysUserService.getUserIdsByRoleLabel(
      'luolifen_op'
    );
    const recvers = await this.baseSysUserEntity.find({
      where: {
        id: In(recverIds),
        qywxUserId: Not(IsNull()),
      },
    });
    const qywxUserIds = recvers.map(item => item.qywxUserId);
    this.coolEventManager.emit('msg.qywx.send', {
      userIds: qywxUserIds.join('|'),
      msg: dealer.name + '-' + detail,
    });
  }
}

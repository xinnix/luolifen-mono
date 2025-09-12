import { Logger } from '@midwayjs/core';
import { CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { WarningWarningEntity } from '../entity/warning';
import { ILogger } from '@midwayjs/logger';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
/**
 * 库存事件处理服务
 */

@CoolEvent()
export class InventoryWarningEvent {
  @InjectEntityModel(WarningWarningEntity)
  warningWarningEntity: Repository<WarningWarningEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @Logger()
  logger: ILogger;

  @Event('warning.create')
  async warning(data: any) {
    const { dealerId, warningType, detail, level = 3 } = data;
    await this.generateWarning(dealerId, warningType, detail, level);
  }

  //产生预警的私有方法
  private async generateWarning(
    dealerId: number,
    warningType: string,
    detail: string,
    level = 3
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
    });
    // todo 根据各种情况推送预警信息给相应人员
  }
}

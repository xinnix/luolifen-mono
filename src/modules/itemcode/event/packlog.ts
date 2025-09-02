import { Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';

import { ILogger } from '@midwayjs/logger';
import { ItemCodeCodeEntity } from '../entity/code';
import { InventoryTransferEntity } from '../../inventory/entity/transfer';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ItemCodePackLogEntity } from '../entity/packlog';
/**
 * 库存事件处理服务
 */
@CoolEvent()
export class ItemCodePacklogEvent {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemcodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @InjectEntityModel(ItemCodePackLogEntity)
  itemcodePacklogEntity: Repository<ItemCodePackLogEntity>;
  @Logger()
  logger: ILogger;

  @Event('inventory.transfer.outbound')
  async handleOutBound(transfer: InventoryTransferEntity) {
    this.logger.info('出库事件处理:更新产品包装箱状态', {
      transferId: transfer.id,
      transferOrderNumber: transfer.transferOrderNumber,
      transferType: '出库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });
    // 注意：箱码状态更新已经在 outBound 事务中处理，这里只需要记录日志
    // 如果需要额外的业务逻辑（如通知、统计等），可以在这里处理
  }
  @Event('inventory.transfer.reset')
  async handleReset(transfer: InventoryTransferEntity) {
    this.logger.info('撤销出库处理:更新装箱状态', {
      transferId: transfer.id,
      transferOrderNumber: transfer.transferOrderNumber,
      transferType: '撤销出库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });
    // 注意：箱码状态重置已经在 revokeOutBound 事务中处理，这里只需要记录日志
    // 如果需要额外的业务逻辑（如通知、统计等），可以在这里处理
  }

  @Event('inventory.transfer.inbound')
  async handleInBound(transfer: InventoryTransferEntity) {
    this.logger.info('入库事件处理:更新箱码到所在经销商', {
      transferId: transfer.id,
      transferOrderNumber: transfer.transferOrderNumber,
      transferType: '入库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });
    // //处理产品入库后产品码改变所在经销商的逻辑，入库时间等
    // const boxCodes = transfer.boxCodes;
    // // 获取入库的标签
    // await this.itemcodePacklogEntity.update(
    //   {
    //     boxCode: In(boxCodes),
    //   },
    //   {
    //     currentDealerId: transfer.toDealerId,
    //     currentDealerName: transfer.toDealerName,
    //     transferStatus: 0, // 在仓库
    //   }
    // );
  }
}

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
    //处理产品出库后的包装箱状态
    const productCodes = transfer.productCodes;
    const unpackedProduct = await this.itemcodeCodeEntity.find({
      where: {
        codeValue: In(productCodes),
        packStatus: 1, // 未拆包
      },
    });
    const unpackedProductBoxCodes = [
      ...new Set(unpackedProduct.map(item => item.relatedBoxCode)),
    ];
    await this.itemcodePacklogEntity.update(
      { boxCode: In(unpackedProductBoxCodes) },
      { status: 2 } // 已拆包
    );
    // 更新产品码状态
    await this.itemcodeCodeEntity.update(
      { relatedBoxCode: In(unpackedProductBoxCodes) },
      { packStatus: 2 } // 已拆包
    );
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
    //处理产品出库后的标签状态
    const unpackedBoxCodes = transfer.unpackedBoxCodes;
    // 获取出库的标签
    await this.itemcodePacklogEntity.update(
      {
        boxCode: In(unpackedBoxCodes),
      },
      {
        status: 1, // 已装箱
      }
    );
    // 恢复已拆包产品码状态
    await this.itemcodeCodeEntity.update(
      {
        relatedBoxCode: In(unpackedBoxCodes),
      },
      {
        packStatus: 1, // 已装箱
      }
    );
  }
}

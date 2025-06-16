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
    const unpackedBoxCodes = transfer.unpackedBoxCodes;
    await this.itemcodePacklogEntity.update(
      { boxCode: In(unpackedBoxCodes) },
      {
        packStatus: 2,
        unpackTime: new Date(),
        unpackOperatorId: transfer.senderId,
        unpackOperatorName: transfer.senderName,
      } // 已拆包
    );
    const boxCodes = transfer.boxCodes;
    await this.itemcodePacklogEntity.update(
      { boxCode: In(boxCodes) },
      { transferStatus: 1 } // 在途
    );
    // 更新产品码状态
    // await this.itemcodeCodeEntity.update(
    //   { relatedBoxCode: In(unpackedProductBoxCodes) },
    //   { packStatus: 2 } // 已拆包
    // );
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
        packStatus: 1, // 恢复打包状态
        unpackTime: null,
        unpackOperatorId: null,
        unpackOperatorName: null,
      }
    );
    const boxCodes = transfer.boxCodes;
    await this.itemcodePacklogEntity.update(
      { boxCode: In(boxCodes) },
      { transferStatus: 0 } // 在库
    );
    // 恢复已拆包产品码状态
    // await this.itemcodeCodeEntity.update(
    //   {
    //     relatedBoxCode: In(unpackedBoxCodes),
    //   },
    //   {
    //     packStatus: 1, // 已装箱
    //   }
    // );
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
    //处理产品入库后产品码改变所在经销商的逻辑，入库时间等
    const boxCodes = transfer.boxCodes;
    // 获取入库的标签
    await this.itemcodePacklogEntity.update(
      {
        boxCode: In(boxCodes),
      },
      {
        currentDealerId: transfer.toDealerId,
        currentDealerName: transfer.toDealerName,
        transferStatus: 0, // 在仓库
      }
    );
  }
}

import { Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';

import { ILogger } from '@midwayjs/logger';
import { ItemCodeCodeEntity } from '../entity/code';
import { InventoryTransferEntity } from '../../inventory/entity/transfer';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
/**
 * 库存事件处理服务
 */
@CoolEvent()
export class ItemCodeEvent {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemcodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @Logger()
  logger: ILogger;
  @Event('inventory.transfer.inbound')
  async handleInBound(transfer: InventoryTransferEntity) {
    this.logger.info('入库事件处理:更新产品当前经销商', {
      transferId: transfer.id,
      transferOrderNumber: transfer.transferOrderNumber,
      transferType: '入库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });

    // todealer
    const toDealer = await this.dealerDealerEntity.findOne({
      where: { id: transfer.toDealerId },
    });
    //处理产品入库后产品码改变所在经销商的逻辑，入库时间等
    const scannedMetadata = transfer.scannedMetadata;
    // 先要组装标签数组，包括产品码，箱码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }
    // 获取入库的标签
    await this.itemcodeCodeEntity.update(
      {
        codeValue: In(itemCodes),
      },
      {
        currentDealerId: transfer.toDealerId,
        currentDealerName: transfer.toDealerName,
        isInStore: toDealer.isStore, // 在仓库
        transferStatus: 0, // 在仓库
      }
    );
  }

  @Event('inventory.transfer.outbound')
  async handleOutBound(transfer: InventoryTransferEntity) {
    this.logger.info('出库事件处理:更新产品流转状态', {
      transferId: transfer.id,
      transferOrderNumber: transfer.transferOrderNumber,
      transferType: '出库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });
    //处理产品出库后的标签状态
    const scannedMetadata = transfer.scannedMetadata;
    // 先要组装标签数组，包括产品码，箱码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }
    // 获取出库的标签
    await this.itemcodeCodeEntity.update(
      {
        codeValue: In(itemCodes),
      },
      {
        transferStatus: 1, // 在途
      }
    );
  }
  @Event('inventory.transfer.reset')
  async handleReset(transfer: InventoryTransferEntity) {
    this.logger.info('撤销出库处理:更新产品码状态', {
      transferId: transfer.id,
      transferOrderNumber: transfer.transferOrderNumber,
      transferType: '撤销出库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });
    //处理产品出库后的标签状态
    const scannedMetadata = transfer.scannedMetadata;
    // 先要组装标签数组，包括产品码，箱码
    const itemCodes = [];
    for (const metadata of scannedMetadata) {
      if (metadata.type === 'box') {
        itemCodes.push(...metadata.productCodes);
      } else if (metadata.type === 'product') {
        itemCodes.push(metadata.code);
      }
    }
    // 获取出库的标签
    await this.itemcodeCodeEntity.update(
      {
        codeValue: In(itemCodes),
      },
      {
        transferStatus: 0, // 在库
      }
    );
  }
}

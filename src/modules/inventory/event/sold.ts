import { Inject, Logger } from '@midwayjs/core';
import {
  CoolCommException,
  CoolEvent,
  CoolEventManager,
  Event,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryStockEntity } from '../entity/stock';
import { InventoryTransferEntity } from '../entity/transfer';
import { ILogger } from '@midwayjs/logger';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ItemCodePackLogEntity } from '../../itemcode/entity/packlog';
import { InventoryAdjustEntity } from '../entity/adjust';
import { ItemCodeDestoryLogEntity } from '../../itemcode/entity/destorylog';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { InventorySoldRecordsEntity } from '../entity/soldRecords';
/**
 * 库存事件处理服务
 */
@CoolEvent()
export class InventorySoldEvent {
  @InjectEntityModel(InventorySoldRecordsEntity)
  inventorySoldRecordEntity: Repository<InventorySoldRecordsEntity>;

  @Inject()
  coolEventManager: CoolEventManager;
  @Logger()
  logger: ILogger;

  @Event('itemcode.code.sold')
  async handleItemCodeSold(code: ItemCodeCodeEntity) {
    this.inventorySoldRecordEntity.save({
      codeValue: code.codeValue,
      productId: code.productId,
      productName: code.productName,
      buyerId: code.buyerId,
      brandId: code.brandId,
      brandName: code.brandName,
      catNumber: code.catNumber,
      soldDealerId: code.currentDealerId,
      soldDealerName: code.currentDealerName,
      soldTime: new Date(),
    });
  }
}

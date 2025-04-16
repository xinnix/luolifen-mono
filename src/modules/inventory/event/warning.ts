import { Logger } from '@midwayjs/core';
import { CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryStockEntity } from '../entity/stock';
import { InventoryTransferEntity } from '../entity/transfer';
import { ILogger } from '@midwayjs/logger';

/**
 * 库存事件处理服务
 */

@CoolEvent()
export class InventoryWarningEvent {
  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;
  @Logger()
  logger: ILogger;

  @Event('inventory.stock.outBound')
  async handleStockOutBound() {
    console.log('库存流转创建');
  }
}

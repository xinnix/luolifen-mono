import { Provide, Inject, Logger, ILogger } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryStockEntity } from '../entity/stock';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryAdjustEntity } from '../entity/adjust';

/**
 * 库存服务
 */
@Provide()
export class InventoryAdjustService extends BaseService {
  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProdectEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  eventManager: CoolEventManager;

  @Logger()
  logger: ILogger;

  /**
   * 人工库存调整
   */
  async adjust(params: any) {
    const {
      id,
      adjustQuantity,
      reason,
      beforeStockQuantity,
      afterStockQuantity,
      operatorId,
      operatorName,
    } = params;

    // 查找库存记录
    const stock = await this.inventoryStockEntity.findOne({
      where: { id },
    });

    if (!stock) {
      throw new Error('库存记录不存在');
    }

    const newQuantity = stock.currentStockQuantity + adjustQuantity;
    if (newQuantity < 0) {
      throw new Error('调整后库存不能小于0');
    }

    // 更新库存数量
    await this.inventoryStockEntity.update(id, {
      currentStockQuantity: newQuantity,
    });

    // 增加调整记录
    return await this.inventoryAdjustEntity.save({
      productId: stock.productId,
      dealerId: stock.dealerId,
      adjustQuantity,
      adjustType: adjustQuantity > 0 ? 1 : 2,
      reason,
      beforeStockQuantity,
      afterStockQuantity,
      operatorId,
      operatorName,
    });
  }
}

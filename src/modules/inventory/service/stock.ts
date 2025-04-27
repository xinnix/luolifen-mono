import { Provide, Inject, Logger, ILogger } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryStockEntity } from '../entity/stock';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { InventoryWarningEntity } from '../entity/warning';
import { CoolEventManager } from '@cool-midway/core';

/**
 * 库存服务
 */
@Provide()
export class InventoryStockService extends BaseService {
  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(InventoryWarningEntity)
  inventoryWarningEntity: Repository<InventoryWarningEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProdectEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  eventManager: CoolEventManager;

  @Logger()
  logger: ILogger;

  /**
   * 更新库存
   */
  async updateProductStock(
    queryRunner,
    params: {
      dealerId: number;
      productId: number;
      count: number;
    }
  ) {
    const { dealerId, productId, count } = params;

    // 查找总部库存记录
    let stock = await queryRunner.manager.findOne(InventoryStockEntity, {
      where: {
        productId,
        dealerId,
      },
    });

    // 如果库存记录不存在，创建新的库存记录
    if (!stock) {
      const product = await this.productProdectEntity.findOne({
        where: { id: productId },
      });
      const dealer = await this.dealerDealerEntity.findOne({
        where: { id: dealerId },
      });
      stock = new InventoryStockEntity();
      stock.productId = productId;
      stock.dealerId = dealerId; // 总部经销商ID
      stock.currentStockQuantity = 0;
      stock.minimumStockWarningValue = 0;
      stock.productName = product.name;
      stock.productNo = product.productno;
      stock.dealerName = dealer.name;
      stock = await queryRunner.manager.save(stock);
    }

    // 更新库存数量
    await queryRunner.manager.update(
      InventoryStockEntity,
      { id: stock.id },
      {
        currentStockQuantity: stock.currentStockQuantity + count,
      }
    );

    // 记录库存更新
    this.logger.info(
      `产品ID ${productId} 库存已更新，${
        count > 0 ? '增加' : '减少'
      } ${Math.abs(count)} 个`
    );

    // 发送库存更新事件
    await this.coolEventManager.globalEmit('inventory.stock.update', false, {
      stockId: stock.id,
      productId,
      quantity: count,
      type: 'production',
    });

    return stock;
  }

  /**
   * 人工库存调整
   */
  async adjust(params: any) {
    const { id, adjustQuantity, reason } = params;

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

    // 检查是否需要触发库存预警
    await this.checkWarning(id);

    return true;
  }

  /**
   * 检查库存预警
   */
  private async checkWarning(stockId: number) {
    const stock = await this.inventoryStockEntity.findOne({
      where: { id: stockId },
    });

    if (!stock) {
      return;
    }

    // 如果当前库存低于预警值，创建预警记录
    if (stock.currentStockQuantity <= stock.minimumStockWarningValue) {
      await this.inventoryWarningEntity.save({
        stockId,
        warningThreshold: stock.minimumStockWarningValue,
        currentStock: stock.currentStockQuantity,
        status: 0,
        triggerTime: new Date(),
        productName: stock.productName,
        productNo: stock.productNo,
        dealerName: stock.dealerName,
      });
    }
  }
}

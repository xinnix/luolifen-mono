import { Provide, Inject, Logger, ILogger } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { QueryRunner, Repository } from 'typeorm';
import { InventoryStockEntity } from '../entity/stock';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { CoolEventManager } from '@cool-midway/core';
import { InventoryAdjustEntity } from '../entity/adjust';

/**
 * 库存服务
 */
@Provide()
export class InventoryStockService extends BaseService {
  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  eventManager: CoolEventManager;

  @Logger()
  logger: ILogger;

  /**
   * 人工库存调整
   */
  async adjust(params: any, operatorName: string) {
    const { id, adjustQuantity, reason } = params;

    // 查找库存记录
    const stock = await this.inventoryStockEntity.findOne({
      where: { id },
    });
    if (!stock) {
      this.logger.error('库存记录不存在', {
        id,
        adjustQuantity,
        reason,
      });
      throw new CoolCommException('库存记录不存在');
    }
    if (adjustQuantity > 0) {
      this.handleStockIncrease(
        stock.dealerId,
        stock.productId,
        Math.abs(adjustQuantity),
        operatorName,
        reason
      );
    } else {
      this.handleStockDecrease(
        stock.dealerId,
        stock.productId,
        Math.abs(adjustQuantity),
        operatorName,
        reason
      );
    }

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
      // 出发预警事件
      await this.eventManager.emit('warning', {
        stockId,
        warningType: 'STOCK_LOW',
      });
    }
  }
  /**
   * 处理库存增加
   */
  async handleStockIncrease(
    dealerId: number,
    productId: number,
    quantity: number,
    reason?: string,
    operatorName?: string,
    queryRunner?: QueryRunner
  ) {
    const manager = queryRunner
      ? queryRunner.manager
      : this.inventoryStockEntity.manager;

    let stock = await manager.findOne(this.inventoryStockEntity.target, {
      where: { dealerId, productId },
    });

    if (!stock) {
      // 把产品名称和产品编号包括经销商都写入 stock
      const product = await manager.findOne(this.productProductEntity.target, {
        where: { id: productId },
      });
      if (!product) {
        this.logger.error('产品不存在', {
          productId,
        });
        throw new CoolCommException('产品不存在');
      }
      const dealer = await manager.findOne(this.dealerDealerEntity.target, {
        where: { id: dealerId },
      });
      if (!dealer) {
        this.logger.error('经销商不存在', {
          dealerId,
        });
        throw new CoolCommException('经销商不存在');
      }

      stock = this.inventoryStockEntity.create({
        dealerId,
        productId,
        productName: product.name,
        productNo: product.productno,
        dealerName: dealer.name,
        currentStockQuantity: 0,
        minimumStockWarningValue: 0,
      });
    }

    const beforeStockQuantity = stock.currentStockQuantity;
    stock.currentStockQuantity += quantity;
    stock.totalProductionQuantity += quantity;
    await manager.save(this.inventoryStockEntity.target, stock);

    // 增加变动记录
    await manager.save(this.inventoryAdjustEntity.target, {
      dealerId,
      productId,
      adjustType: 1, // 入库
      adjustQuantity: quantity,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason,
      createTime: new Date(),
      operatorId: 0, // 总部经销商ID
      operatorName: operatorName || '系统',
    });
  }

  /**
   * 处理库存减少
   */
  async handleStockDecrease(
    dealerId: number,
    productId: number,
    quantity: number,
    operatorName?: string,
    reason?: string,
    queryRunner?: QueryRunner
  ) {
    const manager = queryRunner
      ? queryRunner.manager
      : this.inventoryStockEntity.manager;

    const stock = await manager.findOne(this.inventoryStockEntity.target, {
      where: { dealerId, productId },
    });

    if (!stock) {
      this.logger.error('库存记录不存在', {
        dealerId,
        productId,
        requestedQuantity: quantity,
      });
      throw new CoolCommException('库存记录不存在');
    }

    const beforeStockQuantity = stock.currentStockQuantity;

    // 如果库存不足，记录警告日志
    if (stock.currentStockQuantity < quantity) {
      this.logger.warn('库存不足警告', {
        dealerId,
        productId,
        requestedQuantity: quantity,
        currentQuantity: stock.currentStockQuantity,
      });
    }

    // 更新库存，如果库存不足则设为0
    stock.currentStockQuantity = Math.max(
      0,
      stock.currentStockQuantity - quantity
    );
    await manager.save(this.inventoryStockEntity.target, stock);

    // 增加变动记录
    await manager.save(this.inventoryAdjustEntity.target, {
      dealerId,
      productId,
      adjustType: 2, // 出库
      adjustQuantity: quantity,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason,
      createTime: new Date(),
      operatorId: 0, // 总部经销商ID
      operatorName: operatorName || '系统',
    });
  }
}

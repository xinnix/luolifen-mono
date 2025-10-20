import { Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryStockEntity } from '../entity/stock';
import { InventoryTransferEntity } from '../entity/transfer';
import { ILogger } from '@midwayjs/logger';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ItemCodePackLogEntity } from '../../itemcode/entity/packlog';
import { InventoryAdjustEntity } from '../entity/adjust';
/**
 * 库存事件处理服务
 */
@CoolEvent()
export class InventoryStockEvent {
  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;
  @InjectEntityModel(ProductProductEntity)
  productProdectEntity: Repository<ProductProductEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;
  @Logger()
  logger: ILogger;

  // @Event('itemcode.packlog.bind')
  // async handleBind(packLog: ItemCodePackLogEntity) {
  //   this.logger.info('库存调整事件处理:更新产品库存', {
  //     adjustId: packLog.id,
  //     adjustType: '收箱入库',
  //     productId: packLog.productId,
  //     productName: packLog.productName,
  //     productNo: packLog.productNo,
  //     productQuantity: packLog.productQuantity,
  //     createTime: new Date(),
  //   });
  //   await this.handleStockIncrease(
  //     1, // 总部经销商ID
  //     packLog.productId,
  //     packLog.productQuantity,
  //     '产线收箱'
  //   );
  // }

  /**
   * 处理出库事件
   */
  @Event('inventory.transfer.outbound')
  async handleTransferOut(transfer: InventoryTransferEntity) {
    this.logger.info('出库事件处理:更新产品库存', {
      transferId: transfer.id,
      orderNumber: transfer.transferOrderNumber,
      transferType: '出库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });

    // 出库的库存更新逻辑
    const productStats = transfer.productStats;
    for (const productIdStr in productStats) {
      // productIdStr 可能是 unknown 需要跳过
      if (productIdStr === 'unknown') {
        continue;
      }
      await this.handleStockDecrease(
        transfer.fromDealerId,
        parseInt(productIdStr, 10),
        productStats[productIdStr].totalProductCount,
        '出库'
      );
    }
  }
  @Event('inventory.transfer.reset')
  async handleTransferReset(transfer: InventoryTransferEntity) {
    this.logger.info('撤销出库事件处理:更新产品库存', {
      transferId: transfer.id,
      orderNumber: transfer.transferOrderNumber,
      transferType: '撤销出库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });

    // 注意：库存状态重置已经在 revokeOutBound 事务中处理，这里只需要记录日志
    // 如果需要额外的业务逻辑（如通知、统计等），可以在这里处理
  }
  /**
   * 处理库存流转确认事件
   */
  @Event('inventory.transfer.inbound')
  async handleTransferInbound(transfer: InventoryTransferEntity) {
    try {
      this.logger.info('入库事件处理:更新产品库存', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        transferType: '入库',
        fromDealerId: transfer.fromDealerId,
        toDealerId: transfer.toDealerId,
        createTime: new Date(),
      });
      // 校验 productStats 是否存在
      if (!transfer.productStats || typeof transfer.productStats !== 'object') {
        this.logger.error('无效的 productStats', {
          transferId: transfer.id,
          productStats: transfer.productStats,
        });
        throw new CoolCommException('无效的 productStats');
      }
      // 遍历 productStats 更新库存
      for (const productIdStr in transfer.productStats) {
        if (productIdStr === 'unknown') {
          continue;
        }
        // 确保遍历的是对象自身的属性，而不是原型链上的
        if (
          Object.prototype.hasOwnProperty.call(
            transfer.productStats,
            productIdStr
          )
        ) {
          const productInfo = transfer.productStats[productIdStr];
          const productId = parseInt(productIdStr, 10);
          // 确保 productInfo 和 quantity 存在且有效
          if (
            productInfo &&
            typeof productInfo === 'object' &&
            productInfo.totalProductCount > 0 &&
            !isNaN(productId)
          ) {
            const quantity = productInfo.totalProductCount;
            await this.handleStockIncrease(
              transfer.toDealerId, // 入库是针对 toDealerId
              productId,
              quantity,
              '收货'
            );
            this.logger.info('单品入库操作完成', {
              transferId: transfer.id,
              productId,
              quantity,
              dealerId: transfer.toDealerId,
            });
          } else {
            this.logger.warn('无效的产品信息或数量，跳过处理', {
              transferId: transfer.id,
              productIdStr,
              productInfo,
            });
          }
        }
      }
      this.logger.info('入库库存更新处理完成', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        processTime: new Date(),
      });
    } catch (error) {
      this.logger.error('入库库存更新处理失败', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        error: error.message,
        stack: error.stack,
      });
      // 考虑是否需要重新抛出异常，以便进行重试或其他错误处理
      // throw error;
    }
  }
  /**
   * 处理库存流转取消事件
   */
  @Event('inventoryTransfer.cancelled')
  async handleTransferCancelled(transfer: InventoryTransferEntity) {
    this.logger.info('库存流转取消', {
      transferId: transfer.id,
      orderNumber: transfer.transferOrderNumber,
      cancelTime: new Date(),
    });
  }

  /**
   * 处理快捷退货事件
   * 从源经销商减库存，在目标经销商增库存
   */
  @Event('inventory.transfer.quickReturn')
  async handleQuickReturn(transfer: InventoryTransferEntity) {
    try {
      this.logger.info('快捷退货事件处理:更新产品库存', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        transferType: '快捷退货',
        fromDealerId: transfer.fromDealerId,
        toDealerId: transfer.toDealerId,
        createTime: new Date(),
      });

      // 校验 productStats 是否存在
      if (!transfer.productStats || typeof transfer.productStats !== 'object') {
        this.logger.error('无效的 productStats', {
          transferId: transfer.id,
          productStats: transfer.productStats,
        });
        throw new CoolCommException('无效的 productStats');
      }

      // 遍历 productStats 更新库存
      for (const productIdStr in transfer.productStats) {
        if (productIdStr === 'unknown') {
          continue;
        }

        // 确保遍历的是对象自身的属性，而不是原型链上的
        if (
          Object.prototype.hasOwnProperty.call(
            transfer.productStats,
            productIdStr
          )
        ) {
          const productInfo = transfer.productStats[productIdStr];
          const productId = parseInt(productIdStr, 10);

          // 确保 productInfo 和 quantity 存在且有效
          if (
            productInfo &&
            typeof productInfo === 'object' &&
            productInfo.totalProductCount > 0 &&
            !isNaN(productId)
          ) {
            const quantity = productInfo.totalProductCount;

            // 1. 从源经销商减库存
            await this.handleStockDecrease(
              transfer.fromDealerId,
              productId,
              quantity,
              '快捷退货出库'
            );

            // 2. 在目标经销商增库存
            await this.handleStockIncrease(
              transfer.toDealerId,
              productId,
              quantity,
              '快捷退货入库'
            );

            this.logger.info('快捷退货库存操作完成', {
              transferId: transfer.id,
              productId,
              quantity,
              fromDealerId: transfer.fromDealerId,
              toDealerId: transfer.toDealerId,
            });
          } else {
            this.logger.warn('无效的产品信息或数量，跳过处理', {
              transferId: transfer.id,
              productIdStr,
              productInfo,
            });
          }
        }
      }

      this.logger.info('快捷退货库存更新处理完成', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        processTime: new Date(),
      });
    } catch (error) {
      this.logger.error('快捷退货库存更新处理失败', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        error: error.message,
        stack: error.stack,
      });
      // 考虑是否需要重新抛出异常，以便进行重试或其他错误处理
      // throw error;
    }
  }

  /**
   * 处理快捷退货撤销事件
   * 逆向处理快捷退货的库存变更：从目标经销商减库存，在源经销商增库存
   */
  @Event('inventory.transfer.revokeQuickReturn')
  async handleRevokeQuickReturn(transfer: InventoryTransferEntity) {
    try {
      this.logger.info('快捷退货撤销事件处理:逆向更新产品库存', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        transferType: '快捷退货撤销',
        fromDealerId: transfer.fromDealerId,
        toDealerId: transfer.toDealerId,
        createTime: new Date(),
      });

      // 校验 productStats 是否存在
      if (!transfer.productStats || typeof transfer.productStats !== 'object') {
        this.logger.error('无效的 productStats', {
          transferId: transfer.id,
          productStats: transfer.productStats,
        });
        throw new CoolCommException('无效的 productStats');
      }

      // 遍历 productStats 逆向更新库存
      for (const productIdStr in transfer.productStats) {
        if (productIdStr === 'unknown') {
          continue;
        }

        // 确保遍历的是对象自身的属性，而不是原型链上的
        if (
          Object.prototype.hasOwnProperty.call(
            transfer.productStats,
            productIdStr
          )
        ) {
          const productInfo = transfer.productStats[productIdStr];
          const productId = parseInt(productIdStr, 10);

          // 确保 productInfo 和 quantity 存在且有效
          if (
            productInfo &&
            typeof productInfo === 'object' &&
            productInfo.totalProductCount > 0 &&
            !isNaN(productId)
          ) {
            const quantity = productInfo.totalProductCount;

            // 1. 从目标经销商减库存（撤销时逆向操作）
            await this.handleStockDecrease(
              transfer.toDealerId,
              productId,
              quantity,
              '快捷退货撤销出库'
            );

            // 2. 在源经销商增库存（撤销时逆向操作）
            await this.handleStockIncrease(
              transfer.fromDealerId,
              productId,
              quantity,
              '快捷退货撤销入库'
            );

            this.logger.info('快捷退货撤销库存操作完成', {
              transferId: transfer.id,
              productId,
              quantity,
              fromDealerId: transfer.fromDealerId,
              toDealerId: transfer.toDealerId,
            });
          } else {
            this.logger.warn('无效的产品信息或数量，跳过处理', {
              transferId: transfer.id,
              productIdStr,
              productInfo,
            });
          }
        }
      }

      this.logger.info('快捷退货撤销库存更新处理完成', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        processTime: new Date(),
      });
    } catch (error) {
      this.logger.error('快捷退货撤销库存更新处理失败', {
        transferId: transfer.id,
        orderNumber: transfer.transferOrderNumber,
        error: error.message,
        stack: error.stack,
      });
      // 考虑是否需要重新抛出异常，以便进行重试或其他错误处理
      // throw error;
    }
  }
  /**
   * 处理库存增加
   */
  private async handleStockIncrease(
    dealerId: number,
    productId: number,
    quantity: number,
    reason?: string
  ) {
    let stock = await this.inventoryStockEntity.findOne({
      where: { dealerId, productId },
    });
    if (!stock) {
      // 把产品名称和产品编号包括经销商都写入 stock
      const product = await this.productProdectEntity.findOne({
        where: { id: productId },
      });
      const dealer = await this.dealerDealerEntity.findOne({
        where: { id: dealerId },
      });
      stock = this.inventoryStockEntity.create({
        dealerId,
        productId,
        productName: product.name,
        productNo: product.productno,
        dealerName: dealer.name,
        currentStockQuantity: 0,
        minimumStockWarningValue: 0,
        totalProductionQuantity: 0,
      });
    }
    const beforeStockQuantity = stock.currentStockQuantity;
    stock.currentStockQuantity += quantity;
    stock.totalProductionQuantity += quantity;
    await this.inventoryStockEntity.save(stock);
    // 增加变动记录
    await this.inventoryAdjustEntity.save({
      dealerId,
      productId,
      adjustType: 1, // 入库
      adjustQuantity: quantity,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason,
      createTime: new Date(),
      operatorId: 0, // 总部经销商ID
      operatorName: '系统',
    });
  }
  /**
   * 处理库存减少
   */
  private async handleStockDecrease(
    dealerId: number,
    productId: number,
    quantity: number,
    reason?: string
  ) {
    const stock = await this.inventoryStockEntity.findOne({
      where: { dealerId, productId },
    });
    const beforeStockQuantity = stock.currentStockQuantity;

    if (!stock) {
      this.logger.error('库存记录不存在', {
        dealerId,
        productId,
        requestedQuantity: quantity,
      });
      throw new Error('库存记录不存在');
    }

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
    await this.inventoryStockEntity.save(stock);

    // 增加变动记录
    await this.inventoryAdjustEntity.save({
      dealerId,
      productId,
      adjustType: 2, // 出库
      adjustQuantity: quantity,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason,
      createTime: new Date(),
      operatorId: 0, // 总部经销商ID
      operatorName: '系统',
    });
  }
}

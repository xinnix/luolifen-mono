// import { Logger } from '@midwayjs/core';
import { CoolEvent, Event } from '@cool-midway/core';
// import { InjectEntityModel } from '@midwayjs/typeorm';
// import { Repository } from 'typeorm';
// import { InventoryStockEntity } from '../entity/stock';
// import { InventoryTransferEntity } from '../entity/transfer';
// import { ILogger } from '@midwayjs/logger';

/**
 * 库存事件处理服务
 */
@CoolEvent()
export class InventoryStockEvent {
  // @InjectEntityModel(InventoryStockEntity)
  // inventoryStockEntity: Repository<InventoryStockEntity>;
  // @InjectEntityModel(InventoryTransferEntity)
  // transferEntity: Repository<InventoryTransferEntity>;
  // @Logger()
  // logger: ILogger;
  @Event('inventory.stock.outBound')
  async handleStockOutBound() {
    console.log('库存流转创建');
  }
  /**
   * 处理出库事件
   */
  // @Event('inventory.transfer.outBound')
  // async handleTransferOut(transfer: InventoryTransferEntity) {
  //   this.logger.info('库存流转创建', {
  //     transferId: transfer.id,
  //     orderNumber: transfer.transferOrderNumber,
  //     transferType: '出库',
  //     // sourceWarehouse: transfer.sourceWarehouseId,
  //     // targetWarehouse: transfer.targetWarehouseId,
  //     createTime: new Date(),
  //   });
  //   const productMetadata = transfer.productMetadata;
  //   for (const product of productMetadata) {
  //     await this.handleStockDecrease(
  //       transfer.fromDealerId,
  //       product.productId,
  //       product.productQuantity
  //     );
  //   }
  // }
  // /**
  //  * 处理库存流转确认事件
  //  */
  // @Event('inventory.transfer.inbound')
  // async handleTransferInboundConfirmed(transfer: InventoryTransferEntity) {
  //   try {
  //     this.logger.info('开始处理入库库存更新', {
  //       transferId: transfer.id,
  //       orderNumber: transfer.transferOrderNumber,
  //       toDealerId: transfer.toDealerId,
  //     });
  //     // 校验 productMetadata 是否存在
  //     if (
  //       !transfer.productMetadata ||
  //       typeof transfer.productMetadata !== 'object'
  //     ) {
  //       this.logger.error('无效的 productMetadata', {
  //         transferId: transfer.id,
  //         productMetadata: transfer.productMetadata,
  //       });
  //       return; // 或者抛出异常
  //     }
  //     // 遍历 productMetadata 更新库存
  //     for (const productIdStr in transfer.productMetadata) {
  //       // 确保遍历的是对象自身的属性，而不是原型链上的
  //       if (
  //         Object.prototype.hasOwnProperty.call(
  //           transfer.productMetadata,
  //           productIdStr
  //         )
  //       ) {
  //         const productInfo = transfer.productMetadata[productIdStr];
  //         const productId = parseInt(productIdStr, 10);
  //         // 确保 productInfo 和 quantity 存在且有效
  //         if (
  //           productInfo &&
  //           typeof productInfo === 'object' &&
  //           productInfo.productQuantity > 0 &&
  //           !isNaN(productId)
  //         ) {
  //           const quantity = productInfo.productQuantity;
  //           await this.handleStockIncrease(
  //             transfer.toDealerId, // 入库是针对 toDealerId
  //             productId,
  //             quantity
  //           );
  //           this.logger.info('单品入库操作完成', {
  //             transferId: transfer.id,
  //             productId,
  //             quantity,
  //             dealerId: transfer.toDealerId,
  //           });
  //         } else {
  //           this.logger.warn('无效的产品信息或数量，跳过处理', {
  //             transferId: transfer.id,
  //             productIdStr,
  //             productInfo,
  //           });
  //         }
  //       }
  //     }
  //     this.logger.info('入库库存更新处理完成', {
  //       transferId: transfer.id,
  //       orderNumber: transfer.transferOrderNumber,
  //       processTime: new Date(),
  //     });
  //   } catch (error) {
  //     this.logger.error('入库库存更新处理失败', {
  //       transferId: transfer.id,
  //       orderNumber: transfer.transferOrderNumber,
  //       error: error.message,
  //       stack: error.stack,
  //     });
  //     // 考虑是否需要重新抛出异常，以便进行重试或其他错误处理
  //     // throw error;
  //   }
  // }
  // /**
  //  * 处理库存流转取消事件
  //  */
  // @Event('inventoryTransfer.cancelled')
  // async handleTransferCancelled(transfer: InventoryTransferEntity) {
  //   this.logger.info('库存流转取消', {
  //     transferId: transfer.id,
  //     orderNumber: transfer.transferOrderNumber,
  //     cancelTime: new Date(),
  //   });
  // }
  // /**
  //  * 处理库存增加
  //  */
  // private async handleStockIncrease(
  //   dealerId: number,
  //   productId: number,
  //   quantity: number
  // ) {
  //   let stock = await this.inventoryStockEntity.findOne({
  //     where: { dealerId, productId },
  //   });
  //   if (!stock) {
  //     stock = this.inventoryStockEntity.create({
  //       dealerId,
  //       productId,
  //       currentStockQuantity: 0,
  //       minimumStockWarningValue: 0,
  //     });
  //   }
  //   stock.currentStockQuantity += quantity;
  //   await this.inventoryStockEntity.save(stock);
  // }
  // /**
  //  * 处理库存减少
  //  */
  // private async handleStockDecrease(
  //   dealerId: number,
  //   productId: number,
  //   quantity: number
  // ) {
  //   const stock = await this.inventoryStockEntity.findOne({
  //     where: { dealerId, productId },
  //   });
  //   if (!stock || stock.currentStockQuantity < quantity) {
  //     this.logger.error('库存不足，无法执行出库操作', {
  //       dealerId,
  //       productId,
  //       requestedQuantity: quantity,
  //       currentQuantity: stock?.currentStockQuantity ?? 0,
  //     });
  //     throw new Error('库存不足');
  //   }
  //   stock.currentStockQuantity -= quantity;
  //   await this.inventoryStockEntity.save(stock);
  // }
}

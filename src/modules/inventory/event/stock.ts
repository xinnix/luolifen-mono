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
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePacklogEntity: Repository<ItemCodePackLogEntity>;
  @InjectEntityModel(ConfConfEntity)
  globalConfigEntity: Repository<ConfConfEntity>;

  @Inject()
  coolEventManager: CoolEventManager;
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

  @Event('itemcode.code.destroy')
  async handleItemCodeDestroy(destoryLog: ItemCodeDestoryLogEntity) {
    this.logger.info('销毁事件处理:更新产品库存', {
      destoryLogId: destoryLog.id,
      destoryUserId: destoryLog.destoryUserId,
      destoryUserName: destoryLog.destoryUserName,
      destoryTime: destoryLog.destoryTime,
      destoryReason: destoryLog.destoryReason,
      destoryCodes: destoryLog.destoryCodes,
      createTime: new Date(),
    });
    // 统计销毁的产品码所代表的产品的数量
    const products = await this.itemCodeCodeEntity
      .createQueryBuilder('itemCodeCode')
      .select('SUM(itemCodeCode.productQuantity)', 'count')
      .addSelect('itemCodeCode.productId', 'productId')
      .groupBy('itemCodeCode.productId')
      .where('itemCodeCode.codeValue IN (:...codes)', {
        codes: destoryLog.destoryCodes,
      })
      .getRawMany();
    for (const product of products) {
      await this.handleStockDecrease(
        1, // 只有总部有销毁权限
        parseInt(product.productId, 10),
        parseInt(product.count, 10),
        '产品码销毁' + 'destroyLogId:' + destoryLog.id
      );
    }
  }

  @Event('itemcode.code.revertDestroy')
  async handleItemCodeRevertDestroy(destoryLog: ItemCodeDestoryLogEntity) {
    this.logger.info('恢复销毁事件处理:更新产品库存', {
      destoryLogId: destoryLog.id,
      destoryUserId: destoryLog.destoryUserId,
      destoryUserName: destoryLog.destoryUserName,
      destoryTime: destoryLog.destoryTime,
      destoryReason: destoryLog.destoryReason,
      destoryCodes: destoryLog.destoryCodes,
      createTime: new Date(),
    });
    // 统计销毁的产品码所代表的产品的数量
    const products = await this.itemCodeCodeEntity
      .createQueryBuilder('itemCodeCode')
      .select('SUM(itemCodeCode.productQuantity)', 'count')
      .addSelect('itemCodeCode.productId', 'productId')
      .groupBy('itemCodeCode.productId')
      .where('itemCodeCode.codeValue IN (:...codes)', {
        codes: destoryLog.destoryCodes,
      })
      .getRawMany();
    for (const product of products) {
      await this.handleStockIncrease(
        1, // 只有总部有销毁权限
        parseInt(product.productId, 10),
        parseInt(product.count, 10),
        '撤销产品码销毁' + 'destroyLogId:' + destoryLog.id,
        'revertDestory'
      );
    }
  }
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
        '出库' + '流转单号:' + transfer.transferOrderNumber
      );
    }
  }
  @Event('inventory.transfer.revoke')
  async handleTransferReset(transfer: InventoryTransferEntity) {
    this.logger.info('撤销出库事件处理:更新产品库存', {
      transferId: transfer.id,
      orderNumber: transfer.transferOrderNumber,
      transferType: '撤销出库',
      fromDealerId: transfer.fromDealerId,
      toDealerId: transfer.toDealerId,
      createTime: new Date(),
    });
    // 3. 重置库存状态（恢复出库前的库存数量）
    const productStats = transfer.productStats;
    for (const productIdStr in productStats) {
      if (productIdStr === 'unknown') {
        continue;
      }
      await this.handleStockIncrease(
        transfer.fromDealerId,
        parseInt(productIdStr, 10),
        productStats[productIdStr].totalProductCount,
        '撤销出库' + '流转单号:' + transfer.transferOrderNumber,
        'revokeOutBound'
      );
    }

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
      // 校验统计信息是否存在
      // 扫码核验收货按实际收货数量入账；整单人工/自动确认按声称数量入账
      const useScanStats =
        transfer.receiptMode === 'scan' &&
        transfer.receiptMeta &&
        transfer.receiptMeta.receivedStats &&
        typeof transfer.receiptMeta.receivedStats === 'object';
      const statsSource = useScanStats
        ? transfer.receiptMeta.receivedStats
        : transfer.productStats;
      if (!statsSource || typeof statsSource !== 'object') {
        this.logger.error('无效的统计信息', {
          transferId: transfer.id,
          receiptMode: transfer.receiptMode,
        });
        throw new CoolCommException('无效的统计信息');
      }
      // 遍历统计信息更新库存
      for (const productIdStr in statsSource) {
        if (productIdStr === 'unknown') {
          continue;
        }
        // 确保遍历的是对象自身的属性，而不是原型链上的
        if (
          Object.prototype.hasOwnProperty.call(
            statsSource,
            productIdStr
          )
        ) {
          const productInfo = statsSource[productIdStr];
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
              '收货入库' + '流转单号:' + transfer.transferOrderNumber,
              'normal'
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
  @Event('inventory.transfer.cancelled')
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
              '快捷退货出库' + 'transferId:' + transfer.id
            );

            // 2. 在目标经销商增库存
            await this.handleStockIncrease(
              transfer.toDealerId,
              productId,
              quantity,
              '快捷退货入库' + '流转单号:' + transfer.transferOrderNumber,
              'quickReturn'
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
              '快捷退货撤销出库' + '流转单号:' + transfer.transferOrderNumber
            );

            // 2. 在源经销商增库存（撤销时逆向操作）
            await this.handleStockIncrease(
              transfer.fromDealerId,
              productId,
              quantity,
              '快捷退货撤销入库' + '流转单号:' + transfer.transferOrderNumber,
              'quickReturn'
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
  @Event('itemcode.code.sold')
  async handleItemCodeSold(code: ItemCodeCodeEntity) {
    await this.handleStockDecrease(
      code.currentDealerId,
      code.productId,
      1,
      '售出：' + code.codeValue
    );

    // 售出箱内单品时同步"拆箱"：把所属整箱标记为已拆包（纯拆箱动作，不清 relatedBoxCode）
    // 与发货时单独发一件箱内产品触发的拆箱保持一致（见 transfer.updateBoxCodeStatus）
    if (code.relatedBoxCode) {
      try {
        const result = await this.itemCodePacklogEntity
          .createQueryBuilder()
          .update(ItemCodePackLogEntity)
          .set({
            packStatus: 2, // 已拆包
            unpackTime: new Date(),
            unpackOperatorId: code.buyerId,
            unpackOperatorName: '消费者扫码售出',
          })
          .where('boxCode = :boxCode', { boxCode: code.relatedBoxCode })
          .andWhere('status = 1') // 已确认的箱
          .andWhere('packStatus = 1') // 仅已打包的箱需拆；已拆或无效行不覆盖
          .execute();

        if (result.affected > 0) {
          this.logger.info('售出触发拆箱', {
            boxCode: code.relatedBoxCode,
            codeValue: code.codeValue,
          });
        }
      } catch (error) {
        // 拆箱失败不能阻断已完成的售出，仅记录，避免箱体状态残留
        this.logger.error('售出触发拆箱失败', {
          boxCode: code.relatedBoxCode,
          codeValue: code.codeValue,
          error: error.message,
        });
      }
    }
  }

  /**
   * 处理库存增加
   */
  private async handleStockIncrease(
    dealerId: number,
    productId: number,
    quantity: number,
    reason?: string,
    type?: string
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
      stock = await this.inventoryStockEntity.save({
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
    if (type === 'normal') {
      stock.totalProductionQuantity += quantity;
    }
    await this.inventoryStockEntity.save(stock);

    // 检查库存预警
    await this.checkWarning(stock.id);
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

    // 检查库存预警
    await this.checkWarning(stock.id);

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

  private async checkWarning(stockId: number) {
    const stock = await this.inventoryStockEntity.findOne({
      where: { id: stockId },
    });

    if (!stock) {
      return;
    }

    // 获取经销商信息
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: stock.dealerId },
    });

    if (!dealer) {
      return;
    }

    // 获取全局配置
    const globalConf = await this.globalConfigEntity.findOne({
      where: {},
    });

    if (!globalConf) {
      return;
    }

    // 根据经销商级别确定预警阈值
    let lowStockThreshold: number;
    let highStockThreshold: number;

    // 根据经销商级别设置不同的阈值
    // dealer.level: 1-总部, 2-地区, 3-门店
    if (dealer.level === 1) {
      // 地区经销商
      lowStockThreshold = globalConf.regionalDealerLowStockThreshold;
      highStockThreshold = globalConf.regionalDealerHighStockThreshold;
    } else if (dealer.level === 2) {
      // 门店
      lowStockThreshold = globalConf.storeLowStockThreshold;
      highStockThreshold = globalConf.storeHighStockThreshold;
    } else {
      // 总部或其他级别，使用门店阈值作为默认值
      lowStockThreshold = globalConf.regionalDealerLowStockThreshold;
      highStockThreshold = globalConf.regionalDealerHighStockThreshold;
    }

    // 检查低库存预警
    if (stock.currentStockQuantity <= lowStockThreshold) {
      await this.coolEventManager.emit('warning.create', {
        dealerId: stock.dealerId,
        warningType: 'STOCK_LOW',
        level: 3,
        detail: `产品${stock.productName}当前库存${
          stock.currentStockQuantity
        }，低于${
          dealer.level === 1
            ? '总部'
            : dealer.level === 2
            ? '地区经销商'
            : '门店'
        }预警值${lowStockThreshold}`,
      });
    }

    // 检查高库存预警
    if (stock.currentStockQuantity >= highStockThreshold) {
      await this.coolEventManager.emit('warning.create', {
        dealerId: stock.dealerId,
        warningType: 'STOCK_HIGH',
        level: 2,
        detail: `产品${stock.productName}当前库存${
          stock.currentStockQuantity
        }，高于${
          dealer.level === 1
            ? '总部'
            : dealer.level === 2
            ? '地区经销商'
            : '门店'
        }预警值${highStockThreshold}`,
      });
    }
  }
}

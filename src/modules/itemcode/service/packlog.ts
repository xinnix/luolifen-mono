import { Provide, Inject, App, Logger, ILogger } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, In, QueryRunner } from 'typeorm';
import { ItemCodeCodeEntity } from '../entity/code';
import { ItemCodePackLogEntity } from '../entity/packlog';
import { InventoryStockService } from '../../inventory/service/stock';
import { Application } from '@midwayjs/koa';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { ProductProductEntity } from '../../product/entity/product';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { InventoryStockEntity } from '../../inventory/entity/stock';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { InventoryAdjustEntity } from '../../inventory/entity/adjust';
/**
 * 包装记录服务
 */
@Provide()
export class ItemCodePackLogService extends BaseService {
  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePackLogEntity: Repository<ItemCodePackLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandEntity: Repository<BrandBrandEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  inventoryStockService: InventoryStockService;

  @App()
  app: Application;

  @Logger()
  logger: ILogger;

  // /**
  //  * 第二步：确认封箱信息并执行绑定
  //  */
  // @CoolTransaction({ isolation: 'SERIALIZABLE' })
  // async confirmPackLog(
  //   params: {
  //     ids: number[];
  //     confirmerId: number;
  //     confirmerName: string;
  //   },
  //   queryRunner?: QueryRunner
  // ) {
  //   const { ids, confirmerId, confirmerName } = params;

  //   // 获取待确认的封箱信息
  //   const packlogList = await queryRunner.manager.find(ItemCodePackLogEntity, {
  //     where: {
  //       id: In(ids),
  //       status: 0, // 只处理待确认的记录
  //     },
  //   });

  //   if (!packlogList || packlogList.length === 0) {
  //     throw new CoolCommException('没有找到待确认的记录');
  //   }

  //   // 收集库存更新信息
  //   const stockUpdates = new Map<number, number>();
  //   const dealerId = 1;
  //   const dealer = await this.dealerDealerEntity.findOne({
  //     where: { id: dealerId },
  //   });

  //   for (const packlog of packlogList) {
  //     // 1. 创建或更新箱码
  //     // let boxCodeEntity = await queryRunner.manager.findOne(
  //     //   ItemCodeCodeEntity,
  //     //   {
  //     //     where: {
  //     //       codeValue: packlog.boxCode,
  //     //       type: 'box', // 箱码类型
  //     //     },
  //     //   }
  //     // );

  //     // if (!boxCodeEntity) {
  //     //   boxCodeEntity = new ItemCodeCodeEntity();
  //     //   boxCodeEntity.codeValue = packlog.boxCode;
  //     //   boxCodeEntity.type = 'box';
  //     //   boxCodeEntity.status = 1;
  //     //   boxCodeEntity.brandId = packlog.brandId;
  //     //   boxCodeEntity.productId = packlog.productId;
  //     //   boxCodeEntity.productQuantity = packlog.productQuantity;
  //     //   boxCodeEntity.inboundDealerId = 1;
  //     //   boxCodeEntity.inboundDealerName = '总部';
  //     //   boxCodeEntity.inboundTime = packlog.packTime; // 使用封箱时间作为箱码入库时间
  //     //   boxCodeEntity.batchId = -1;
  //     //   await queryRunner.manager.save(boxCodeEntity);
  //     // }

  //     // 2. 逐个更新产品码状态和信息
  //     for (const productCodeValue of packlog.productCodes) {
  //       await queryRunner.manager
  //         .createQueryBuilder()
  //         .update(ItemCodeCodeEntity)
  //         .set({
  //           status: 1, // 已打包
  //           productId: packlog.productId,
  //           relatedBoxCode: packlog.boxCode,
  //           currentDealerId: dealer.id,
  //           currentDealerName: dealer.name,
  //           productName: packlog.productName,
  //           brandName: packlog.brandName,
  //           catNumber: packlog.catNumber,
  //           // inboundTime: new Date(),
  //           metadata: JSON.stringify({
  //             // 直接使用 JSON 字符串
  //             warehouseNo: packlog.warehouseNo,
  //             storageNo: packlog.storageNo,
  //             packTime: packlog.packTime,
  //             boxCode: packlog.boxCode,
  //           }),
  //         })
  //         .where('codeValue = :codeValue AND type = :type', {
  //           codeValue: productCodeValue,
  //           type: 'product',
  //         })
  //         .execute();
  //     }

  //     // 3. 累计库存更新信息
  //     const currentQuantity = stockUpdates.get(packlog.productId) || 0;
  //     stockUpdates.set(
  //       packlog.productId,
  //       currentQuantity + packlog.productQuantity
  //     );

  //     // 4. 更新封箱信息状态
  //     await queryRunner.manager.update(
  //       ItemCodePackLogEntity,
  //       { id: packlog.id },
  //       {
  //         status: 1,
  //         confirmerId,
  //         confirmerName,
  //         confirmTime: new Date(),
  //         currentDealerId: dealer.id,
  //         currentDealerName: dealer.name,
  //         packStatus: 1,
  //       }
  //     );
  //   }

  //   // 5. 批量更新库存 (移到循环外，确保所有产品码更新完再更新库存)
  //   for (const [productId, quantity] of stockUpdates.entries()) {
  //     await this.inventoryStockService.updateProductStock({
  //       dealerId: 1, // 总部经销商ID
  //       productId,
  //       count: quantity,
  //     });
  //   }

  //   return {
  //     code: 0,
  //     message: '确认成功',
  //   };
  // }

  /**
   * 根据箱码获取箱内产品列表
   */
  async getInfoByBoxCode(params: { boxCode: string }, operatorId?: number) {
    const { boxCode } = params;
    let boxCodeEntity = await this.itemCodePackLogEntity.findOne({
      where: {
        boxCode,
      },
    });

    if (!boxCodeEntity) {
      boxCodeEntity = await this.itemCodePackLogEntity.save({
        boxCode,
        status: 1,
        packStatus: 1,
        transferStatus: 0,
        productCodes: [],
        productQuantity: 0,
        source: 'miduo',
      });
      if (operatorId) {
        const operator = await this.baseSysUserEntity.findOne({
          where: { id: operatorId },
        });
        if (operator) {
          boxCodeEntity.currentDealerId = operator.dealerId;
          boxCodeEntity.currentDealerName = operator.dealerName;
          await this.itemCodePackLogEntity.save(boxCodeEntity);
        }
      }

      return {
        ...boxCodeEntity,
        brandName: null,
        productName: null,
        catNumber: null,
      };
    }

    // 获取该箱码对应的品牌和产品
    const brand = await this.brandBrandEntity.findOne({
      where: {
        id: boxCodeEntity.brandId,
      },
    });

    const product = await this.productProductEntity.findOne({
      where: {
        id: boxCodeEntity.productId,
      },
    });

    return {
      ...boxCodeEntity,
      brandName: brand?.name,
      productName: product?.name,
      catNumber: product?.catNumber,
    };
  }
  /**
   * 撤销收包操作
   * 重置相关产品码的状态，回退库存的增量，把packlog置为撤销状态
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async revertPackLog(
    packLogId: number,
    operatorId?: number,
    operatorName?: string,
    queryRunner?: QueryRunner
  ) {
    try {
      // 1. 获取封箱信息
      const packLog = await queryRunner.manager.findOne(ItemCodePackLogEntity, {
        where: { id: packLogId },
      });

      if (!packLog) {
        throw new Error('封箱信息不存在');
      }

      // 检查状态，只有已确认的封箱才能撤销
      if (packLog.status !== 1) {
        throw new Error('只有已确认的封箱才能撤销');
      }

      this.logger.info(
        `开始撤销封箱操作，封箱ID: ${packLog.id}, 箱码: ${packLog.boxCode}, 产品码数量: ${packLog.productCodes.length}`
      );

      // 2. 重置产品码状态
      this.logger.info(`开始重置 ${packLog.productCodes.length} 个产品码状态`);
      const updateResult = await queryRunner.manager.update(
        ItemCodeCodeEntity,
        {
          codeValue: In(packLog.productCodes),
          status: 1, // 已打包状态
          relatedBoxCode: packLog.boxCode, // 确保是同一个箱码
        },
        {
          status: 0, // 重置为未打包状态
          productId: null,
          relatedBoxCode: null,
          currentDealerId: null,
          currentDealerName: null,
          productName: null,
          brandName: null,
          catNumber: null,
          metadata: null,
        }
      );

      if (updateResult.affected !== packLog.productCodes.length) {
        this.logger.warn(
          `撤销封箱时产品码状态重置失败，预期重置 ${packLog.productCodes.length} 个，实际重置 ${updateResult.affected} 个`
        );
        throw new Error(
          `撤销封箱时产品码状态重置失败，预期重置 ${packLog.productCodes.length} 个，实际重置 ${updateResult.affected} 个`
        );
      }

      this.logger.info('产品码状态重置完成');

      // 3 回退库存增量
      if (packLog.productId && packLog.currentDealerId) {
        this.logger.info('开始回退库存增量');
        const stock = await queryRunner.manager.findOne(InventoryStockEntity, {
          where: {
            productId: packLog.productId,
            dealerId: packLog.currentDealerId,
          },
        });

        if (stock) {
          const oldQuantity = stock.currentStockQuantity;
          const newQuantity = Math.max(
            0,
            oldQuantity - packLog.productQuantity
          ); // 确保库存不会为负数
          const totalProductionQuantity = Math.max(
            0,
            stock.totalProductionQuantity - packLog.productQuantity
          );

          await queryRunner.manager.update(InventoryStockEntity, stock.id, {
            currentStockQuantity: newQuantity,
            totalProductionQuantity,
          });

          await queryRunner.manager.save(InventoryAdjustEntity, {
            dealerId: 1,
            productId: packLog.productId,
            adjustType: 2,
            adjustQuantity: packLog.productQuantity,
            beforeStockQuantity: oldQuantity,
            afterStockQuantity: newQuantity,
            operatorId: 0,
            operatorName: '系统',
            reason: '撤销收箱',
          });

          this.logger.info(
            `库存回退完成: ${oldQuantity} -> ${newQuantity} (减少 ${packLog.productQuantity})，累计产量回退: ${totalProductionQuantity}`
          );
        } else {
          this.logger.warn('未找到对应的库存记录，跳过库存回退');
        }
      }

      // 4. 更新封箱信息状态为撤销
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        { id: packLog.id },
        {
          status: 2, // 已撤销
          revertTime: new Date(),
          revertOperatorId: operatorId,
          revertOperatorName: operatorName,
          remark: `撤销收包操作，操作人: ${operatorName || '系统'}`,
        }
      );

      this.logger.info(`封箱撤销完成，封箱ID: ${packLog.id}`);

      return {
        code: 0,
        message: '撤销收包成功',
        data: {
          packLogId: packLog.id,
          boxCode: packLog.boxCode,
          resetProductCodes: packLog.productCodes.length,
          resetStockQuantity: packLog.productQuantity,
        },
      };
    } catch (error) {
      this.logger.error('撤销收包过程中发生错误', {
        error: error.message,
        stack: error.stack,
        packLogId,
        operatorId,
        operatorName,
      });

      // 重新抛出错误，让 @CoolTransaction 装饰器处理回滚
      throw new Error(`撤销收包失败: ${error.message}`);
    }
  }
}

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
  /**
   * 根据箱码获取箱内产品列表
   */
  async getInfoByBoxCode(params: { boxCode: string }, operatorId?: number) {
    const { boxCode } = params;
    let boxCodeEntity = await this.itemCodePackLogEntity.findOne({
      where: {
        boxCode,
      },
      order: {
        id: 'DESC',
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

      // 收货异常挂起的箱/码不可撤销（会清空归属造成异常解决时库存错乱）
      if (packLog.exceptionPending === 1) {
        throw new Error(
          `箱码${packLog.boxCode}处于收货异常挂起状态，不能撤销收包`
        );
      }

      this.logger.info(
        `开始撤销封箱操作，封箱ID: ${packLog.id}, 箱码: ${packLog.boxCode}, 产品码数量: ${packLog.productCodes.length}`
      );

      // 区分实际入箱的码和已提前出库的码
      const codesToRevert =
        packLog.alreadyDepartedCodes?.length > 0
          ? packLog.productCodes.filter(
              code => !packLog.alreadyDepartedCodes.includes(code)
            )
          : packLog.productCodes;
      const departedCodes = packLog.alreadyDepartedCodes || [];
      const isDelayedReconciliation = packLog.reconcileType === 1;

      this.logger.info(
        `需要回滚产品码: ${codesToRevert.length} 个，已提前出库（仅清除箱码关联）: ${departedCodes.length} 个`
      );

      // 2. 重置实际入箱的产品码状态
      if (codesToRevert.length > 0) {
        this.logger.info(`开始重置 ${codesToRevert.length} 个产品码状态`);
        const updateResult = await queryRunner.manager.update(
          ItemCodeCodeEntity,
          {
            codeValue: In(codesToRevert),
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

        if (updateResult.affected !== codesToRevert.length) {
          this.logger.warn(
            `撤销封箱时产品码状态重置数量不匹配，预期重置 ${codesToRevert.length} 个，实际重置 ${updateResult.affected} 个`
          );
          throw new Error(
            `撤销封箱时产品码状态重置失败，预期重置 ${codesToRevert.length} 个，实际重置 ${updateResult.affected} 个`
          );
        }
      }

      // 2.1 对已提前出库的码，清除箱码关联（它们此前只被关联了 relatedBoxCode）
      if (departedCodes.length > 0) {
        this.logger.info(
          `清除 ${departedCodes.length} 个已提前出库码的箱码关联`
        );
        await queryRunner.manager.update(
          ItemCodeCodeEntity,
          {
            codeValue: In(departedCodes),
            relatedBoxCode: packLog.boxCode,
          },
          {
            relatedBoxCode: null,
          }
        );
      }

      this.logger.info('产品码状态重置完成');

      // 3 回退库存增量（只回退实际入箱部分）
      const actualPackQuantity = codesToRevert.length;
      if (
        actualPackQuantity > 0 &&
        packLog.productId &&
        packLog.currentDealerId
      ) {
        this.logger.info(
          `开始回退库存增量，实际入箱数量: ${actualPackQuantity}`
        );
        const stock = await queryRunner.manager.findOne(InventoryStockEntity, {
          where: {
            productId: packLog.productId,
            dealerId: packLog.currentDealerId,
          },
        });

        if (stock) {
          const oldQuantity = stock.currentStockQuantity;
          const newQuantity = Math.max(0, oldQuantity - actualPackQuantity); // 确保库存不会为负数
          const totalProductionQuantity = Math.max(
            0,
            stock.totalProductionQuantity - actualPackQuantity
          );

          await queryRunner.manager.update(InventoryStockEntity, stock.id, {
            currentStockQuantity: newQuantity,
            totalProductionQuantity,
          });

          await queryRunner.manager.save(InventoryAdjustEntity, {
            dealerId: 1,
            productId: packLog.productId,
            adjustType: 2,
            adjustQuantity: actualPackQuantity,
            beforeStockQuantity: oldQuantity,
            afterStockQuantity: newQuantity,
            operatorId: 0,
            operatorName: '系统',
            reason: isDelayedReconciliation
              ? '撤销延迟收箱(仅回滚实际入箱部分)'
              : '撤销收箱',
          });

          this.logger.info(
            `库存回退完成: ${oldQuantity} -> ${newQuantity} (减少 ${actualPackQuantity})，累计产量回退: ${totalProductionQuantity}`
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
          resetProductCodes: codesToRevert.length,
          clearedDepartedCodes: departedCodes.length,
          resetStockQuantity: actualPackQuantity,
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

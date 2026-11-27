import { Provide, Inject, App, Logger, ILogger } from '@midwayjs/core';
import { BaseService, CoolTransaction } from '@cool-midway/core';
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

  @Inject()
  inventoryStockService: InventoryStockService;

  @App()
  app: Application;

  @Logger()
  logger: ILogger;
  /**
   * 根据箱码获取箱内产品列表
   */
  async getInfoByBoxCode(params: { boxCode: string }) {
    const { boxCode } = params;
    const boxCodeEntity = await this.itemCodePackLogEntity.findOne({
      where: {
        boxCode,
      },
      order: {
        id: 'DESC',
      },
    });

    // 箱码在本系统无收箱记录（未建档/被撤销/收箱失败），返回 null，由调用方提示“该箱码未关联任何产品”。
    // 注意：不再像旧逻辑那样自动落库创建 source=miduo 的占位记录——
    // 占位记录会造成“空箱已收箱”的假象污染列表，并会阻塞后续该箱的真实收箱（重复箱校验命中）。
    if (!boxCodeEntity) {
      return null;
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

      // 已拆箱（packStatus=2，含真拆箱发货与延迟收包）的箱不可撤销：
      // 拆包发货时码已脱离箱籍、延迟收包时有码提前出库，撤销会造成库存双重回退，
      // 撤销仅限未动过的整箱。
      if (packLog.packStatus === 2) {
        throw new Error(`箱码${packLog.boxCode}已拆箱，不能撤销收箱`);
      }

      // 箱已不在总部（总部ID固定为1）不可撤销：箱被流转后撤销会回退错库存
      if (packLog.currentDealerId !== 1) {
        throw new Error(`箱码${packLog.boxCode}不在总部，不能撤销收箱`);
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

      // 门禁已保证箱在总部且未拆箱（packStatus=2 的延迟收包箱已在上方被拦），
      // 入箱码即为需回滚的全部码
      const codesToRevert = packLog.productCodes;

      this.logger.info(`需要回滚产品码: ${codesToRevert.length} 个`);

      // 1.5 校验待回滚码的当前状态（单码兜底）。
      // 上方箱级门禁已拦掉整箱拆包/流转的情况，这里再兜底个别码脱离箱籍的异常数据：
      // 被消费者扫码售出（isSold=1）、销毁（isDestroyed=1）、收货异常挂起（exceptionPending=1）
      // 或 currentDealerId 被单独改动。直接重置会造成库存双重回退、售出记录悬空、挂起对账错乱，
      // 必须整体拦截（校验口径与 transfer.ts 的 canRepackBox 一致）。
      // 注意：售出/挂起都不会改码的 status 和 relatedBoxCode，所以仅靠下方重置语句的
      // 条件（status=1 + relatedBoxCode=本箱码）拦不住这些码，必须显式校验。
      if (codesToRevert.length > 0) {
        const codeEntities = await queryRunner.manager.find(
          ItemCodeCodeEntity,
          {
            where: { codeValue: In(codesToRevert) },
          }
        );
        const codeMap = new Map(
          codeEntities.map(
            c => [c.codeValue, c] as [string, ItemCodeCodeEntity]
          )
        );

        // 按原因分桶，逐码首命中即归类
        const inTransitCodes: string[] = []; // 已随流转单发出（在途）
        const movedOutCodes: string[] = []; // 已收货入库至其他经销商
        const soldCodes: string[] = []; // 已被消费者扫码售出
        const destroyedCodes: string[] = []; // 已销毁
        const pendingCodes: string[] = []; // 收货异常挂起
        const missingCodes: string[] = []; // 码记录不存在
        for (const code of codesToRevert) {
          const e = codeMap.get(code);
          if (!e) {
            missingCodes.push(code);
          } else if (e.transferStatus === 1) {
            inTransitCodes.push(code);
          } else if (
            packLog.currentDealerId != null &&
            e.currentDealerId !== packLog.currentDealerId
          ) {
            movedOutCodes.push(code);
          } else if (e.isSold === 1) {
            soldCodes.push(code);
          } else if (e.isDestroyed === 1) {
            destroyedCodes.push(code);
          } else if (e.exceptionPending === 1) {
            pendingCodes.push(code);
          }
        }

        // 报错明细最多列 5 个码，超出用「等 N 个」收尾
        const fmtCodes = (codes: string[]) =>
          codes.length > 5
            ? `${codes.slice(0, 5).join('、')} 等共${codes.length}个`
            : codes.join('、');
        const reasonTexts: string[] = [];
        if (inTransitCodes.length > 0) {
          reasonTexts.push(
            `已随流转单发出（在途）: ${fmtCodes(inTransitCodes)}`
          );
        }
        if (movedOutCodes.length > 0) {
          reasonTexts.push(
            `已收货入库至其他经销商: ${fmtCodes(movedOutCodes)}`
          );
        }
        if (soldCodes.length > 0) {
          reasonTexts.push(`已被消费者扫码售出: ${fmtCodes(soldCodes)}`);
        }
        if (destroyedCodes.length > 0) {
          reasonTexts.push(`已销毁: ${fmtCodes(destroyedCodes)}`);
        }
        if (pendingCodes.length > 0) {
          reasonTexts.push(`处于收货异常挂起: ${fmtCodes(pendingCodes)}`);
        }
        if (missingCodes.length > 0) {
          reasonTexts.push(`码记录不存在: ${fmtCodes(missingCodes)}`);
        }

        if (reasonTexts.length > 0) {
          this.logger.warn(`撤销收箱被拦截，封箱ID: ${packLog.id}`, {
            inTransit: inTransitCodes.length,
            movedOut: movedOutCodes.length,
            sold: soldCodes.length,
            destroyed: destroyedCodes.length,
            pending: pendingCodes.length,
            missing: missingCodes.length,
          });
          throw new Error(
            `撤销收箱失败：箱内有产品码已被发出或售出等，不能撤销。明细：${reasonTexts.join(
              '；'
            )}。请先处理相关流转单（撤销出库或退货）后再试`
          );
        }
      }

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
            bindTime: null, // 复原绑定时间（收箱确认时设置）
            transferStatus: 0, // 复原转运状态：在库
            isInStore: 0, // 复原门店标记
            transferStartTime: null, // 复原转运开始时间
            metadata: null,
          }
        );

        if (updateResult.affected !== codesToRevert.length) {
          // 前置校验已拦住已流转/已售出的码，走到这里说明存在并发变更等异常情况，
          // 找出未被重置（状态仍非未使用）的码，便于定位
          const afterEntities = await queryRunner.manager.find(
            ItemCodeCodeEntity,
            {
              where: { codeValue: In(codesToRevert) },
              select: ['codeValue', 'status'],
            }
          );
          const failedCodes = afterEntities
            .filter(c => c.status !== 0)
            .map(c => c.codeValue);
          this.logger.warn(
            `撤销封箱时产品码状态重置数量不匹配，预期重置 ${
              codesToRevert.length
            } 个，实际重置 ${
              updateResult.affected
            } 个，未重置: ${failedCodes.join('、')}`
          );
          throw new Error(
            `撤销封箱时产品码状态重置失败，预期重置 ${
              codesToRevert.length
            } 个，实际重置 ${updateResult.affected} 个，未重置: ${
              failedCodes.join('、') || '（详情见日志）'
            }`
          );
        }
      }

      this.logger.info('产品码状态重置完成');

      // 3 回退收箱时增加的库存增量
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
            reason: '撤销收箱',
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
          clearedDepartedCodes: 0,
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

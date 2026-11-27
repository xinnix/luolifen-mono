import { Inject, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, QueryRunner, Repository } from 'typeorm';
import { ItemCodeDestoryLogEntity } from '../entity/destorylog';
import { BaseSysUserService } from '../../base/service/sys/user';
import { ItemCodeCodeEntity } from '../entity/code';
import { ItemCodePackLogEntity } from '../entity/packlog';
import { InventoryStockService } from '../../inventory/service/stock';

/**
 * 码销毁记录
 */
@Provide()
export class ItemCodeDestoryLogService extends BaseService {
  @InjectEntityModel(ItemCodeDestoryLogEntity)
  itemCodeDestoryLogEntity: Repository<ItemCodeDestoryLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ItemCodePackLogEntity)
  itemCodePackLogEntity: Repository<ItemCodePackLogEntity>;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  inventoryStockService: InventoryStockService;

  /**
   * 批量销毁（码状态、拆包、日志与总部库存扣减在同一事务内，
   * 替代原事件异步扣减，避免静默丢失）
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async batchDestory(userId: number, params: any, queryRunner?: QueryRunner) {
    const user = await this.baseSysUserService.info(userId);
    // 批量销毁
    const { codes, reason } = params;
    const destoryLog = new ItemCodeDestoryLogEntity();
    destoryLog.destoryUserId = user.id;
    destoryLog.destoryUserName = user.name;
    destoryLog.destoryTime = new Date();
    destoryLog.destoryReason = reason || '';
    destoryLog.destoryCodes = codes;
    destoryLog.status = 1; //正常
    await queryRunner.manager.save(destoryLog);

    // 收货异常挂起的码不可销毁（会与异常解决的状态/库存交错）
    const pendingCodes = await queryRunner.manager.find(ItemCodeCodeEntity, {
      where: { codeValue: In(codes), exceptionPending: 1 },
      select: ['codeValue'],
    });
    if (pendingCodes.length > 0) {
      throw new CoolCommException(
        `产品码${pendingCodes
          .map(c => c.codeValue)
          .join(',')}处于收货异常挂起状态，不能销毁`
      );
    }

    // 更新码状态
    await queryRunner.manager.update(
      ItemCodeCodeEntity,
      { codeValue: In(codes) },
      { isDestroyed: 1, destroyedTime: new Date(), destroyerId: user.id }
    );
    // 若销毁的码处于整箱中，把对应箱标记为已拆包（packStatus 1→2）
    // 复用流转模块拆包写法：inventory/service/transfer.ts:411-423
    const boxedCodes = await queryRunner.manager
      .createQueryBuilder(ItemCodeCodeEntity, 'code')
      .select('DISTINCT code.relatedBoxCode', 'boxCode')
      .where('code.codeValue IN (:...codes)', { codes })
      .andWhere('code.relatedBoxCode IS NOT NULL')
      .getRawMany();
    const boxCodes = boxedCodes.map(c => c.boxCode).filter(Boolean);
    if (boxCodes.length > 0) {
      // where 带 packStatus:1 天然幂等：已被拆包的箱不再动，避免覆盖拆包记录
      await queryRunner.manager.update(
        ItemCodePackLogEntity,
        { boxCode: In(boxCodes), packStatus: 1 },
        {
          packStatus: 2,
          unpackTime: new Date(),
          unpackOperatorId: user.id,
          unpackOperatorName: user.name,
        }
      );
    }
    // 按产品统计销毁数量并扣减总部库存（销毁只有总部有权限）
    // 与原事件逻辑一致：SUM(productQuantity) GROUP BY productId，扣库存不累加累计存量
    const products = await queryRunner.manager
      .createQueryBuilder(ItemCodeCodeEntity, 'code')
      .select('SUM(code.productQuantity)', 'count')
      .addSelect('code.productId', 'productId')
      .where('code.codeValue IN (:...codes)', { codes })
      .groupBy('code.productId')
      .getRawMany();
    for (const product of products) {
      await this.inventoryStockService.handleStockDecrease(
        1, // 总部经销商ID
        parseInt(product.productId, 10),
        parseInt(product.count, 10),
        '系统',
        '产品码销毁' + 'destroyLogId:' + destoryLog.id,
        queryRunner
      );
    }
    return destoryLog;
  }

  /**
   * 恢复销毁（码状态、日志与总部库存回冲在同一事务内，
   * 替代原事件异步回冲，避免静默丢失；回冲不累加累计存量，与原事件语义一致）
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async revertDestory(
    userId: number,
    destoryLogId: number,
    queryRunner?: QueryRunner
  ) {
    const user = await this.baseSysUserService.info(userId);
    const destoryLog = await queryRunner.manager.findOne(
      ItemCodeDestoryLogEntity,
      { where: { id: destoryLogId } }
    );
    if (!destoryLog) {
      throw new Error('销毁记录不存在');
    }
    const { destoryCodes } = destoryLog;
    await queryRunner.manager.update(
      ItemCodeCodeEntity,
      { codeValue: In(destoryCodes) },
      { isDestroyed: 0, destroyedTime: null, destroyerId: null }
    );
    await queryRunner.manager.update(ItemCodeDestoryLogEntity, destoryLogId, {
      status: 2,
      revertUserId: user.id,
      revertUserName: user.name,
      revertTime: new Date(),
    });
    // 恢复总部库存（与原事件统计口径一致）
    const products = await queryRunner.manager
      .createQueryBuilder(ItemCodeCodeEntity, 'code')
      .select('SUM(code.productQuantity)', 'count')
      .addSelect('code.productId', 'productId')
      .where('code.codeValue IN (:...codes)', { codes: destoryCodes })
      .groupBy('code.productId')
      .getRawMany();
    for (const product of products) {
      await this.inventoryStockService.handleStockIncrease(
        1, // 总部经销商ID
        parseInt(product.productId, 10),
        parseInt(product.count, 10),
        '撤销产品码销毁' + 'destroyLogId:' + destoryLog.id,
        '系统',
        queryRunner,
        { accumulateTotal: false }
      );
    }
    return destoryLog;
  }
}

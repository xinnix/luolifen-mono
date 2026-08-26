import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { ItemCodeDestoryLogEntity } from '../entity/destorylog';
import { BaseSysUserService } from '../../base/service/sys/user';
import { ItemCodeCodeEntity } from '../entity/code';
import { ItemCodePackLogEntity } from '../entity/packlog';

/**
 * 描述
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

  /**
   * 描述
   */
  async batchDestory(userId: number, params: any) {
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
    await this.itemCodeDestoryLogEntity.save(destoryLog);

    // 收货异常挂起的码不可销毁（会与异常解决的状态/库存交错）
    const pendingCodes = await this.itemCodeCodeEntity.find({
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
    await this.itemCodeCodeEntity.update(
      { codeValue: In(codes) },
      { isDestroyed: 1, destroyedTime: new Date(), destroyerId: user.id }
    );
    // 若销毁的码处于整箱中，把对应箱标记为已拆包（packStatus 1→2）
    // 复用流转模块拆包写法：inventory/service/transfer.ts:411-423
    const boxedCodes = await this.itemCodeCodeEntity
      .createQueryBuilder('code')
      .select('DISTINCT code.relatedBoxCode', 'boxCode')
      .where('code.codeValue IN (:...codes)', { codes })
      .andWhere('code.relatedBoxCode IS NOT NULL')
      .getRawMany();
    const boxCodes = boxedCodes.map(c => c.boxCode).filter(Boolean);
    if (boxCodes.length > 0) {
      // where 带 packStatus:1 天然幂等：已被拆包的箱不再动，避免覆盖拆包记录
      await this.itemCodePackLogEntity.update(
        { boxCode: In(boxCodes), packStatus: 1 },
        {
          packStatus: 2,
          unpackTime: new Date(),
          unpackOperatorId: user.id,
          unpackOperatorName: user.name,
        }
      );
    }
    // 统计销毁的产品码所代表的产品的数量
    const productCount = await this.itemCodeCodeEntity
      .createQueryBuilder('itemCodeCode')
      .select('COUNT(DISTINCT itemCodeCode.productId)', 'count')
      .where('itemCodeCode.codeValue IN (:...codes)', { codes })
      .getRawOne();
    await this.coolEventManager.emit('itemcode.code.destroy', destoryLog);
    return destoryLog;
  }
  async revertDestory(userId: number, destoryLogId: number) {
    const user = await this.baseSysUserService.info(userId);
    const destoryLog = await this.itemCodeDestoryLogEntity.findOne({
      where: { id: destoryLogId },
    });
    if (!destoryLog) {
      throw new Error('销毁记录不存在');
    }
    const { destoryCodes } = destoryLog;
    await this.itemCodeCodeEntity.update(
      { codeValue: In(destoryCodes) },
      { isDestroyed: 0, destroyedTime: null, destroyerId: null }
    );
    await this.itemCodeDestoryLogEntity.update(
      { id: destoryLogId },
      {
        status: 2,
        revertUserId: user.id,
        revertUserName: user.name,
        revertTime: new Date(),
      }
    );
    await this.coolEventManager.emit('itemcode.code.revertDestroy', destoryLog);
    return destoryLog;
  }
}

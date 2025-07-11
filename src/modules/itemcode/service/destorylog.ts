import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { ItemCodeDestoryLogEntity } from '../entity/destorylog';
import { BaseSysUserService } from '../../base/service/sys/user';
import { ItemCodeCodeEntity } from '../entity/code';

/**
 * 描述
 */
@Provide()
export class ItemCodeDestoryLogService extends BaseService {
  @InjectEntityModel(ItemCodeDestoryLogEntity)
  itemCodeDestoryLogEntity: Repository<ItemCodeDestoryLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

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
    // 更新码状态
    await this.itemCodeCodeEntity.update(
      { codeValue: In(codes) },
      { isDestroyed: 1, destroyedTime: new Date(), destroyerId: user.id }
    );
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
      { isDestroyed: 0 }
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
    return destoryLog;
  }
}

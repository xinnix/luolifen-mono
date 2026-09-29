import { Inject, Provide, Schedule, CommonSchedule } from '@midwayjs/core';
import { ILogger } from '@midwayjs/logger';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeBatchEntity } from '../entity/batch';
import { CoolEventManager } from '@cool-midway/core';

/**
 * 【临时】txt 码包链路验证任务（验证完成后删除本文件）
 * 守卫标记：progressText='TXTVERIFY' 且 status=0 的批次，触发一次后即清除标记
 */
@Provide()
@Schedule({
  cron: '* * * * *',
  type: 'worker',
})
export class TxtVerifySchedule implements CommonSchedule {
  @InjectEntityModel(ItemCodeBatchEntity)
  itemCodeBatchEntity: Repository<ItemCodeBatchEntity>;

  @Inject()
  coolEventManager: CoolEventManager;

  @Inject()
  logger: ILogger;

  async exec() {
    const batch = await this.itemCodeBatchEntity.findOne({
      where: { progressText: 'TXTVERIFY', status: 0 },
    });
    if (!batch) return;
    this.logger.info(`[TXTVERIFY] 触发批次 ${batch.id} 生成`);
    // 先清标记防重复触发（emit 是异步的，事件内很快会覆盖 progressText）
    await this.itemCodeBatchEntity.update(batch.id, {
      progressText: '准备生成',
    });
    this.coolEventManager.emit('batch.create', batch);
  }
}

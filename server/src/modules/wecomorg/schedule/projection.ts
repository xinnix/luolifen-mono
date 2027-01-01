import { Inject, Logger } from '@midwayjs/core';
import { Job } from '@midwayjs/cron';
import { ILogger } from '@midwayjs/logger';
import { OrgProjectionService } from '../service/projection';

/**
 * 组织/人员投影增量扫描：每 5 分钟扫一次自上次水位以来变更的成员，
 * 生成 org.projection 事件写入 open_notify_outbox，由发件箱派发器投递。
 * 首次无水位时自动发 full=true 全量快照。
 * 定时写法复用本仓已装的 @midwayjs/cron @Job（见 mall/schedule/outbox.ts）。
 */
@Job({
  cronTime: '*/5 * * * *',
  start: true,
})
export class OrgProjectionSchedule {
  @Inject()
  orgProjectionService: OrgProjectionService;

  @Logger()
  logger: ILogger;

  async onTick() {
    try {
      await this.orgProjectionService.runOnce({ trigger: 'cron' });
    } catch (e: any) {
      // 投影生成异常不影响下一轮
      this.logger?.error?.(
        `[组织投影] 定时生成投影事件异常：${e?.message || e}`
      );
    }
  }
}

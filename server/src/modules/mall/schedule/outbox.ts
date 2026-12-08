import { Inject, Logger } from '@midwayjs/core';
import { Job } from '@midwayjs/cron';
import { ILogger } from '@midwayjs/logger';
import { MallOutboxService } from '../service/outbox';

/**
 * 事件发件箱投递:每分钟捞待投递事件 POST 目标商城事件端点。
 * 失败按定制方案固定退避表重试,连续 7 次或非重试型 4xx 进死信;
 * staging 只记日志不发真实外发请求。
 *
 * M3-P0 修复:原 `@Schedule`(来自 @midwayjs/core)注册到 common:schedule,
 * 本仓无人消费该注册表(midway 3.20 中消费方 @midwayjs/schedule 未安装),
 * 定时任务从未真正执行;改用本仓已装的 @midwayjs/cron 的 @Job
 * (其私有依赖 cron@2.4.4 支持对象参数),回调方法名按 cron 组件约定为 onTick。
 */
@Job({
  cronTime: '* * * * *',
  start: true,
})
export class MallOutboxDeliverSchedule {
  @Inject()
  mallOutboxService: MallOutboxService;

  @Logger()
  logger: ILogger;

  async onTick() {
    try {
      await this.mallOutboxService.deliverPending();
    } catch (e) {
      // 投递轮询异常不影响下一轮
      this.logger.error('[事件发件箱] 投递轮询异常', e);
    }
  }
}

import {
  Provide,
  Schedule,
  CommonSchedule,
  Inject,
  Logger,
} from '@midwayjs/core';
import { ILogger } from '@midwayjs/logger';
import { MallOutboxService } from '../service/outbox';

/**
 * 事件发件箱投递:每分钟捞待投递事件 POST 目标商城事件端点。
 * 失败按定制方案固定退避表重试,连续 7 次或非重试型 4xx 进死信;
 * staging 只记日志不发真实外发请求。
 */
@Provide()
@Schedule({
  cron: '* * * * *',
  type: 'worker',
})
export class MallOutboxDeliverSchedule implements CommonSchedule {
  @Inject()
  mallOutboxService: MallOutboxService;

  @Logger()
  logger: ILogger;

  async exec() {
    try {
      await this.mallOutboxService.deliverPending();
    } catch (e) {
      // 投递轮询异常不影响下一轮
      this.logger.error('[事件发件箱] 投递轮询异常', e);
    }
  }
}

import { Inject, Logger } from '@midwayjs/core';
import { Job } from '@midwayjs/cron';
import { ILogger } from '@midwayjs/logger';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, And, MoreThan, LessThan } from 'typeorm';
import { InventoryTransferEntity } from '../../inventory/entity/transfer';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { MallOutboxService } from '../service/outbox';
import { OUTBOX_EVENT_TYPES } from '../open_mall_contract';
import * as dayjs from 'dayjs';

/**
 * 「即将自动确认」每日扫描(拆分方案 §5.5 埋点表最后一项):
 * 流转中且距自动确认不超过 2 天的单,发 transfer.near_auto_confirm 事件,
 * 商城侧生成提醒任务;dedupeKey 带日期,同一天重复扫描只发一次
 *
 * M3-P0 修复:原 `@Schedule`(来自 @midwayjs/core)注册到 common:schedule,
 * 本仓无人消费该注册表,定时任务从未真正执行;改用 @midwayjs/cron 的 @Job,
 * 回调方法名按 cron 组件约定为 onTick(同 outbox.ts 修复)。
 */
@Job({
  cronTime: '0 9 * * *',
  start: true,
})
export class MallNearAutoConfirmScanSchedule {
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;

  @InjectEntityModel(ConfConfEntity)
  confEntity: Repository<ConfConfEntity>;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Logger()
  logger: ILogger;

  async onTick() {
    try {
      const globalConfig = await this.confEntity.findOne({
        where: {},
        order: { id: 'DESC' },
      });
      if (!globalConfig?.confirmTransferInDays) {
        this.logger.warn(
          '[事件发件箱] 未配置自动收货天数,跳过即将自动确认扫描'
        );
        return;
      }
      const confirmDays = globalConfig.confirmTransferInDays;

      // 距自动确认 ≤2 天:发起时间早于 now-(confirmDays-2) 天,
      // 但尚未到达自动确认点(晚于 now-confirmDays 天,那个区间归自动确认任务)
      const nearDeadline = (dayjs as any)()
        .subtract(confirmDays - 2, 'day')
        .toDate();
      const autoDeadline = (dayjs as any)()
        .subtract(confirmDays, 'day')
        .toDate();

      const rows = await this.transferEntity.find({
        where: {
          status: 0, // 流转中
          transferStartTime: And(
            MoreThan(autoDeadline),
            LessThan(nearDeadline)
          ),
        },
      });
      if (rows.length === 0) {
        return;
      }
      const today = (dayjs as any)().format('YYYY-MM-DD');
      for (const transfer of rows) {
        // M3-P0 契约对齐：id String() 化、transferNo 键名、补 dealerExternalId/dealerPath（收货方范围）
        await this.mallOutboxService.emit({
          type: OUTBOX_EVENT_TYPES.TRANSFER_NEAR_AUTO_CONFIRM,
          payload: {
            brandId: transfer.brandId ?? null,
            transferId: String(transfer.id),
            transferNo: transfer.transferOrderNumber ?? undefined,
            toDealerId: transfer.toDealerId,
            toDealerName: transfer.toDealerName,
            dealerExternalId: transfer.toDealerId,
            dealerPath: [transfer.toDealerId],
            expectedConfirmDays: confirmDays,
            startTime: transfer.transferStartTime,
          },
          brandId: transfer.brandId ?? 0,
          relatedType: 'transfer',
          relatedId: transfer.id,
          dedupeKey: `transfer-${transfer.id}-near-auto-confirm-${today}`,
        });
      }
      this.logger.info(
        `[事件发件箱] 即将自动确认扫描完成,发送 ${rows.length} 单`
      );
    } catch (e) {
      this.logger.error('[事件发件箱] 即将自动确认扫描异常', e);
    }
  }
}

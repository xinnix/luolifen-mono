import {
  Provide,
  Schedule,
  CommonSchedule,
  Inject,
  Logger,
} from '@midwayjs/core';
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
 */
@Provide()
@Schedule({
  cron: '0 9 * * *',
  type: 'worker',
})
export class MallNearAutoConfirmScanSchedule implements CommonSchedule {
  @InjectEntityModel(InventoryTransferEntity)
  transferEntity: Repository<InventoryTransferEntity>;

  @InjectEntityModel(ConfConfEntity)
  confEntity: Repository<ConfConfEntity>;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Logger()
  logger: ILogger;

  async exec() {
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
        await this.mallOutboxService.emit({
          type: OUTBOX_EVENT_TYPES.TRANSFER_NEAR_AUTO_CONFIRM,
          payload: {
            brandId: transfer.brandId ?? null,
            transferId: transfer.id,
            transferOrderNumber: transfer.transferOrderNumber,
            toDealerId: transfer.toDealerId,
            toDealerName: transfer.toDealerName,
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

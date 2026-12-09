import { Inject, Logger } from '@midwayjs/core';
import { Job } from '@midwayjs/cron';
import { ILogger } from '@midwayjs/logger';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, IsNull, MoreThan, LessThanOrEqual, And, Repository } from 'typeorm';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { UserGuidePerformanceRecordEntity } from '../../user/entity/guidePerformanceRecord';
import { UserGuideEntity } from '../../user/entity/guide';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { MallOutboxService } from '../service/outbox';
import { OUTBOX_EVENT_TYPES } from '../open_mall_contract';
import * as dayjs from 'dayjs';

/**
 * 业绩登记窗口将到期每日扫描（M3-R，拆分方案 §5.4 埋点表）：
 * 顾客已扫码领分、登记窗口（guidePerformanceRecordDays）还剩 ≤2 天、
 * 且该码尚未登记业绩 → 逐个码归属门店的美导发 performance.window_expiring，
 * 商城侧生成「业绩登记到期」任务派对应美导；dedupeKey 带到期日，同一天重复扫描只发一次。
 *
 * 语义对齐 recordForGuideLocked 的滚动窗口口径：截止 = soldTime + N 天整，
 * 超过截止（已过期）不再提醒（登记入口同刻拦截，提醒已无意义）。
 * 扫描复用 @midwayjs/cron @Job 写法（本仓 @Schedule 注册表无人消费，M3-P0 结论）。
 */
@Job({
  cronTime: '30 9 * * *',
  start: true,
})
export class MallPerformanceWindowExpiringScanSchedule {
  @InjectEntityModel(ItemCodeCodeEntity)
  codeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  performanceRecordEntity: Repository<UserGuidePerformanceRecordEntity>;

  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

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
      const recordDays = globalConfig?.guidePerformanceRecordDays || 0;
      if (recordDays <= 0) {
        // 0 = 不限制登记窗口，无「到期」可言
        return;
      }

      // 窗口截止 = soldTime + N 天；将到期（未过期且剩 ≤2 天）：
      //   soldTime > now - N 天（截止未过）
      //   soldTime ≤ now - (N-2) 天（剩 ≤2 天）
      const expiredBoundary = (dayjs as any)()
        .subtract(recordDays, 'day')
        .toDate();
      const nearBoundary = (dayjs as any)()
        .subtract(recordDays - 2, 'day')
        .toDate();

      const codes = await this.codeEntity.find({
        where: {
          isSold: 1,
          soldTime: And(
            MoreThan(expiredBoundary), // 截止未过（soldTime > now - N 天）
            LessThanOrEqual(nearBoundary), // 剩 ≤2 天（soldTime ≤ now - (N-2) 天）
          ),
        },
      });
      const expiring = codes;
      if (expiring.length === 0) {
        return;
      }

      // 已登记业绩的码排除（窗口已消费）
      const registeredCodes = new Set(
        (
          await this.performanceRecordEntity.find({
            where: { code: In(expiring.map(c => c.codeValue)) },
            select: ['code'],
          })
        ).map(r => r.code),
      );
      const pending = expiring.filter(c => !registeredCodes.has(c.codeValue));
      if (pending.length === 0) {
        return;
      }

      const today = (dayjs as any)().format('YYYY-MM-DD');
      let sent = 0;
      for (const code of pending) {
        const expiry = (dayjs as any)(code.soldTime)
          .add(recordDays, 'day')
          .format('YYYY-MM-DD');
        // 码归属门店的美导（登记资格人）：启用、未删除；一店多美导逐个发
        const guides = await this.guideEntity.find({
          where: [
            { dealerId: code.currentDealerId, status: 1, isDeleted: 0 },
            { dealerId: code.currentDealerId, status: 1, isDeleted: IsNull() as any },
          ],
        });
        if (guides.length === 0) {
          this.logger.warn(
            `[事件发件箱] 码 ${code.codeValue} 登记窗口将到期（${expiry}）但门店 ${code.currentDealerId} 无美导，跳过`
          );
          continue;
        }
        for (const guide of guides) {
          await this.mallOutboxService.emit({
            type: OUTBOX_EVENT_TYPES.PERFORMANCE_WINDOW_EXPIRING,
            payload: {
              brandId: code.brandId ?? 0,
              guidePhone: guide.phone ?? '',
              guideExtId: guide.id,
              productId: code.productId,
              productName: code.productName ?? undefined,
              dealerExternalId: code.currentDealerId,
              dealerPath:
                code.currentDealerId != null ? [code.currentDealerId] : [],
              expiryDate: expiry,
              // M4-C：码值随事件进商城任务 payload（copilot_tasks），
              // staffapp 任务详情「去处理」跳业绩登记页预填（契约键表同步两仓）
              codeValue: code.codeValue,
            },
            brandId: code.brandId ?? 0,
            relatedType: 'item_code_code',
            relatedId: code.id,
            dedupeKey: `performance-window-${guide.id}-${code.codeValue}-${expiry}`,
          });
          sent++;
        }
      }
      this.logger.info(
        `[事件发件箱] 业绩登记窗口到期扫描完成：${pending.length} 码，发送 ${sent} 条`
      );
    } catch (e) {
      this.logger.error('[事件发件箱] 业绩登记窗口到期扫描异常', e);
    }
  }
}

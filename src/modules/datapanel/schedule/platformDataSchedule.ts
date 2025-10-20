import { Provide, Inject, Schedule, Logger } from '@midwayjs/core';
import { format, subDays } from 'date-fns';
import { IJob } from '@midwayjs/cron';
import { ILogger } from '@midwayjs/logger';
import { PlatformDataCalculationService } from '../service/platformDataCalculationService';

@Provide()
@Schedule({
  cron: '0 3 1 * *', // 每月1号凌晨3点执行
  type: 'worker',
})
export class PlatformMonthlyReportSchedule implements IJob {
  @Inject()
  platformDataCalculationService: PlatformDataCalculationService;

  @Logger()
  logger: ILogger;

  /**
   * 生成平台月度汇总报告
   */
  async onTick() {
    try {
      this.logger.info('开始生成平台月度汇总报告...');

      // 获取上个月的日期
      const lastMonth = subDays(new Date(), 30);
      const reportDate = format(lastMonth, 'yyyy-MM-dd');

      // 调用月报统计服务
      const monthlyReport =
        await this.platformDataCalculationService.generateMonthlyReport(
          reportDate
        );

      this.logger.info(`平台月度报告生成完成 - 日期: ${reportDate}`, {
        genCodesCount: monthlyReport.genCodesCount,
        bindProductsCount: monthlyReport.bindProductsCount,
        bindProductsValue: monthlyReport.bindProductsValue,
        salesCount: monthlyReport.salesCount,
        salesValue: monthlyReport.salesValue,
      });
    } catch (error) {
      this.logger.error('平台月度报告生成失败:', error);
    }
  }
}

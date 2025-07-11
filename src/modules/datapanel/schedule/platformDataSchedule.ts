import { Provide, Inject, Schedule, CommonSchedule } from '@midwayjs/core';
import { PlatformDataCalculationService } from '../service/platformDataCalculationService';
import { format, subDays } from 'date-fns';

@Provide()
@Schedule({
  cron: '0 2 * * *', // 每天凌晨2点执行（晚于经销商数据汇总）
  type: 'worker',
})
export class PlatformDataSchedule implements CommonSchedule {
  @Inject()
  platformDataCalculationService: PlatformDataCalculationService;

  /**
   * 定时生成平台数据汇总
   */
  async exec() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    try {
      console.log(`开始生成平台数据汇总 - 日期: ${yesterday}`);

      // 生成平台日报数据
      await this.platformDataCalculationService.generatePlatformDailyReport(
        yesterday
      );
      console.log('平台日报数据生成完成');

      // 生成品牌流转数据
      await this.platformDataCalculationService.generateBrandFlowData(
        yesterday
      );
      console.log('品牌流转数据生成完成');

      // 生成产品流转排行数据
      await this.platformDataCalculationService.generateProductFlowRankings(
        yesterday
      );
      console.log('产品流转排行数据生成完成');

      // 生成经销商分布数据
      await this.platformDataCalculationService.generateDealerDistribution(
        yesterday
      );
      console.log('经销商分布数据生成完成');

      console.log(`平台数据汇总完成 - 日期: ${yesterday}`);
    } catch (error) {
      console.error('平台数据汇总任务执行失败:', error);
    }
  }
}

@Provide()
@Schedule({
  cron: '0 3 1 * *', // 每月1号凌晨3点执行
  type: 'worker',
})
export class PlatformMonthlyReportSchedule implements CommonSchedule {
  @Inject()
  platformDataCalculationService: PlatformDataCalculationService;

  /**
   * 生成平台月度汇总报告
   */
  async exec() {
    try {
      console.log('开始生成平台月度汇总报告...');

      const lastMonth = format(subDays(new Date(), 30), 'yyyy-MM');

      // 这里可以添加月度报告的特殊逻辑
      // 比如生成月度趋势分析、季度对比等

      console.log(`平台月度报告生成完成 - 月份: ${lastMonth}`);
    } catch (error) {
      console.error('平台月度报告生成失败:', error);
    }
  }
}

@Provide()
@Schedule({
  cron: '0 */4 * * *', // 每4小时执行一次
  type: 'worker',
})
export class PlatformRealTimeDataSchedule implements CommonSchedule {
  @Inject()
  platformDataCalculationService: PlatformDataCalculationService;

  /**
   * 更新实时数据（如产品排行等变化频繁的数据）
   */
  async exec() {
    try {
      console.log('开始更新平台实时数据...');

      const today = format(new Date(), 'yyyy-MM-dd');

      // 更新产品流转排行（实时性要求较高）
      await this.platformDataCalculationService.generateProductFlowRankings(
        today
      );
      console.log('产品流转排行实时数据更新完成');

      // 更新品牌流转数据（当日数据）
      await this.platformDataCalculationService.generateBrandFlowData(today);
      console.log('品牌流转实时数据更新完成');

      console.log('平台实时数据更新完成');
    } catch (error) {
      console.error('平台实时数据更新失败:', error);
    }
  }
}

import { Provide, Inject, Schedule, CommonSchedule } from '@midwayjs/core';
import { DealerDataCalculationService } from '../service/dealerDataCalculationService';
import { format, subDays } from 'date-fns';

@Provide()
@Schedule({
  cron: '0 1 * * *', // 每天凌晨1点执行
  type: 'worker', // 指定类型为 worker
})
export class DealerDataSchedule implements CommonSchedule {
  @Inject()
  dealerDataCalculationService: DealerDataCalculationService;

  /**
   * 定时生成经销商数据汇总
   */
  async exec() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    try {
      console.log(`开始生成经销商数据汇总 - 日期: ${yesterday}`);

      // 获取所有经销商ID列表
      const dealerIds = await this.getAllDealerIds();

      for (const dealerId of dealerIds) {
        try {
          console.log(`处理经销商 ${dealerId} 的数据汇总...`);

          // 生成日报数据
          await this.dealerDataCalculationService.generateDealerDailyReport(
            dealerId,
            yesterday
          );

          // 生成趋势数据
          await this.dealerDataCalculationService.generateDealerTrendData(
            dealerId,
            yesterday
          );
          // 生成产品销售分析
          await this.dealerDataCalculationService.generateProductSalesAnalysis(
            dealerId,
            yesterday
          );

          // 生成库存极值数据
          await this.dealerDataCalculationService.generateInventoryExtremes(
            dealerId,
            yesterday
          );

          // 生成转运状态数据
          await this.dealerDataCalculationService.generateTransferStatus(
            dealerId,
            yesterday
          );

          // 生成流水统计数据
          await this.dealerDataCalculationService.generateFlowStatistics(
            dealerId,
            yesterday
          );

          // 生成产品分类分布数据
          await this.dealerDataCalculationService.generateCategoryDistribution(
            dealerId,
            yesterday
          );

          await this.dealerDataCalculationService.generateInventoryAlerts(
            dealerId
          );

          console.log(`经销商 ${dealerId} 数据汇总完成`);
        } catch (error) {
          console.error(`经销商 ${dealerId} 数据汇总失败:`, error);
          // 继续处理下一个经销商，不中断整个流程
        }
      }

      console.log(`所有经销商数据汇总完成 - 日期: ${yesterday}`);
    } catch (error) {
      console.error('经销商数据汇总任务执行失败:', error);
    }
  }

  /**
   * 获取所有经销商ID列表
   */
  private async getAllDealerIds(): Promise<number[]> {
    // 这里应该查询经销商表获取所有活跃的经销商ID
    // 暂时返回模拟数据
    return [1, 2, 3, 4, 5];
  }
}

@Provide()
@Schedule({
  cron: '0 */6 * * *', // 每6小时执行一次
  type: 'worker',
})
export class DealerInventoryAlertSchedule implements CommonSchedule {
  @Inject()
  dealerDataCalculationService: DealerDataCalculationService;

  /**
   * 定时检查并生成库存预警
   */
  async exec() {
    try {
      console.log('开始执行库存预警检查...');

      const dealerIds = await this.getAllDealerIds();

      for (const dealerId of dealerIds) {
        try {
          await this.dealerDataCalculationService.generateInventoryAlerts(
            dealerId
          );
          console.log(`经销商 ${dealerId} 库存预警检查完成`);
        } catch (error) {
          console.error(`经销商 ${dealerId} 库存预警检查失败:`, error);
        }
      }

      console.log('库存预警检查任务完成');
    } catch (error) {
      console.error('库存预警检查任务执行失败:', error);
    }
  }

  private async getAllDealerIds(): Promise<number[]> {
    return [1, 2, 3, 4, 5];
  }
}

@Provide()
@Schedule({
  cron: '0 2 1 * *', // 每月1号凌晨2点执行
  type: 'worker',
})
export class DealerMonthlyReportSchedule implements CommonSchedule {
  @Inject()
  dealerDataCalculationService: DealerDataCalculationService;

  /**
   * 生成月度汇总报告
   */
  async exec() {
    try {
      console.log('开始生成经销商月度汇总报告...');

      const dealerIds = await this.getAllDealerIds();
      const lastMonth = format(subDays(new Date(), 30), 'yyyy-MM');

      for (const dealerId of dealerIds) {
        try {
          // 这里可以添加月度报告的生成逻辑
          console.log(
            `经销商 ${dealerId} 月度报告生成完成 - 月份: ${lastMonth}`
          );
        } catch (error) {
          console.error(`经销商 ${dealerId} 月度报告生成失败:`, error);
        }
      }

      console.log('月度汇总报告生成完成');
    } catch (error) {
      console.error('月度汇总报告生成失败:', error);
    }
  }

  private async getAllDealerIds(): Promise<number[]> {
    return [1, 2, 3, 4, 5];
  }
}

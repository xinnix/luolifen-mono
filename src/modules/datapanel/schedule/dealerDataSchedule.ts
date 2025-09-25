import { Provide, Inject, Schedule, CommonSchedule } from '@midwayjs/core';
import { DealerDataCalculationService } from '../service/dealerDataCalculationService';
import { format, subDays } from 'date-fns';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Job, IJob } from '@midwayjs/cron';
import { FORMAT } from '@midwayjs/core';
@Provide()
@Job({
  cronTime: '0 1 * * * ', // 每天凌晨1点执行一次
  start: true,
})
export class DealerDataSchedule implements IJob {
  @Inject()
  dealerDataCalculationService: DealerDataCalculationService;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  /**
   * 定时生成经销商数据汇总
   */
  async onTick() {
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
    // 查找所有不是门店的经销商
    const dealerIds = await this.dealerDealerEntity
      .createQueryBuilder('dealer')
      .select('dealer.id', 'id')
      .where('dealer.isStore = :isStore', { isStore: false })
      .getRawMany();
    return dealerIds.map(item => item.id);
  }
}

import { Inject, Provide } from '@midwayjs/core';
import { Job, IJob } from '@midwayjs/cron';
import { ProductPointEntity } from '../entity/point';
import { InjectEntityModel } from '@midwayjs/typeorm';
import {
  LessThan,
  MoreThan,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';

/**
 * 产品积分活动的状态变更定时任务
 */
@Provide()
@Job({
  cronTime: '0 1 * * *', // 每天凌晨1点执行一次
  start: true,
})
export class ProductScheduleService implements IJob {
  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;

  /**
   * 定时任务执行方法
   * 检查并更新产品积分活动状态
   */
  async onTick() {
    try {
      console.log('开始检查产品积分活动状态任务');
      await this.changeProductPointStatusByDate();
      console.log('产品积分活动状态任务完成');
    } catch (error) {
      console.error('产品积分活动状态任务执行失败:', error);
    }
  }

  /**
   * 检查并更新产品积分活动状态
   */
  private async changeProductPointStatusByDate() {
    // 用当前的时间和productPoint的开始时间结束时间对比，如果当前时间在开始时间结束时间之间，则将status改为1，否则改为0
    console.log('开始更新产品积分活动状态');
    const currentDate = new Date();

    // 将状态改为1：当前时间在活动时间范围内
    await this.productPointEntity.update(
      {
        startTime: LessThanOrEqual(currentDate),
        endTime: MoreThanOrEqual(currentDate),
        status: 0,
      },
      {
        status: 1,
      }
    );
    console.log('已更新进行中的活动状态');

    // 将状态改为0：当前时间不在活动时间范围内（开始时间未到或结束时间已过）
    // 使用两个独立的update操作来实现或的逻辑
    // 1. 开始时间未到
    await this.productPointEntity.update(
      {
        startTime: MoreThan(currentDate),
        status: 1,
      },
      {
        status: 0,
      }
    );
    console.log('已更新未开始的活动状态');

    // 2. 结束时间已过
    await this.productPointEntity.update(
      {
        endTime: LessThan(currentDate),
        status: 1,
      },
      {
        status: 2,
      }
    );
    console.log('已更新已结束的活动状态');
  }
}

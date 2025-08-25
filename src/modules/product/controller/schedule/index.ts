import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { ProductPointEntity } from '../../entity/point';
import { InjectEntityModel } from '@midwayjs/typeorm';
import {
  LessThan,
  MoreThan,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';

/**
 * 任务执行的demo示例
 */
@Provide()
export class ProductScheduleService extends BaseService {
  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;

  /**
   * 测试任务执行
   * @param params 接收的参数 数组 [] 可不传
   */
  async changeProductPointStatusByDate(params?: []) {
    //用当前的时间和productPoint的开始时间结束时间对比，如果当前时间在开始时间结束时间之间，则将status改为1，否则改为0
    try {
      console.log('changeProductPointStatusByDate');
      const currentDate = new Date();

      // 将状态改为1：当前时间在活动时间范围内
      this.productPointEntity.update(
        {
          startTime: LessThanOrEqual(currentDate),
          endTime: MoreThanOrEqual(currentDate),
          status: 0,
        },
        {
          status: 1,
        }
      );

      // 将状态改为0：当前时间不在活动时间范围内（开始时间未到或结束时间已过）
      // 使用两个独立的update操作来实现或的逻辑
      // 1. 开始时间未到
      this.productPointEntity.update(
        {
          startTime: MoreThan(currentDate),
          status: 1,
        },
        {
          status: 0,
        }
      );

      // 2. 结束时间已过
      this.productPointEntity.update(
        {
          endTime: LessThan(currentDate),
          status: 2,
        },
        {
          status: 0,
        }
      );
    } catch (error) {
      console.log('changeProductPointStatusByDate', error);
      return '触发失败' + error;
    }
    return '触发成功';
  }
}

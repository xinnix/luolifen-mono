import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductPointEntity } from '../entity/point';
import dayjs = require('dayjs');

/**
 * 产品信息
 */
@Provide()
export class ProductPointService extends BaseService {
  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;

  async add(data: any) {
    //需要根据时间确定当前的状态 0未开始 1进行中 2已结束
    const currentDate = new Date();
    if (
      dayjs(currentDate).isAfter(dayjs(data.startTime)) &&
      dayjs(currentDate).isBefore(dayjs(data.endTime))
    ) {
      data.status = 1;
    } else if (dayjs(currentDate).isBefore(dayjs(data.startTime))) {
      data.status = 0;
    } else {
      data.status = 2;
    }
    const point = await this.productPointEntity.save(data);
    return point;
  }
}

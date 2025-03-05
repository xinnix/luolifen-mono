import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { PointsRecordEntity } from '../entity/record';

/**
 * 积分记录
 */
@Provide()
export class PointsRecordService extends BaseService {
  @InjectEntityModel(PointsRecordEntity)
  pointsRecordEntity: Repository<PointsRecordEntity>;
}

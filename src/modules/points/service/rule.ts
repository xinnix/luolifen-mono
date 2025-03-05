import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { PointsRuleEntity } from '../entity/rule';

/**
 * 积分规则
 */
@Provide()
export class PointsRuleService extends BaseService {
  @InjectEntityModel(PointsRuleEntity)
  pointsRuleEntity: Repository<PointsRuleEntity>;
}

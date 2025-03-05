import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PointsRuleEntity } from '../../entity/rule';
import { PointsRuleService } from '../../service/rule';

/**
 * 积分规则
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PointsRuleEntity,
  service: PointsRuleService,
})
export class AdminPointsRuleController extends BaseController {
  @Inject()
  pointsRuleService: PointsRuleService;
}

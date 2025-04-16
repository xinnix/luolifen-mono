import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PointsProductPointsEntity } from '../../entity/product-points';
import { PointsProductPointsService } from '../../service/product-points';
import { PointsActivityEntity } from '../../entity/activity';

/**
 * 产品积分调整
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PointsProductPointsEntity,
  service: PointsProductPointsService,
  pageQueryOp: {
    join: [
      {
        entity: PointsActivityEntity,
        alias: 'b',
        condition: 'a.activityId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*'],
  },
})
export class AdminPointsProductPointsController extends BaseController {
  @Inject()
  pointsProductPointsService: PointsProductPointsService;
}

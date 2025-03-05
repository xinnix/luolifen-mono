import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PointsProductEntity } from '../../entity/product';
import { PointsProductService } from '../../service/product';

/**
 * 积分商品
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PointsProductEntity,
  service: PointsProductService,
  pageQueryOp: {
    keyWordLikeFields: ['a.productName'],
    fieldEq: [],
    where: async ctx => {
      const { minPoints, maxPoints } = ctx.request.body;
      const where = [];
      if (minPoints) {
        where.push(['a.requiredPoints >= :minPoints', { minPoints }]);
      }
      if (maxPoints) {
        where.push(['a.requiredPoints <= :maxPoints', { maxPoints }]);
      }
      return where;
    },
  },
})
export class AdminPointsProductController extends BaseController {
  @Inject()
  pointsProductService: PointsProductService;
}

import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeCodeEntity } from '../../entity/code';
import { ItemCodeCodeService } from '../../service/code';
import { ProductProductEntity } from '../../../product/entity/product';

/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeCodeEntity,
  service: ItemCodeCodeService,
  pageQueryOp: {
    fieldEq: ['productId', 'batchId'],
    fieldLike: [],
    where: async ctx => {
      const { type, status } = ctx.request.body;
      const where = [];
      if (type) {
        where.push(['a.type IN (:type)', { type }]);
      }
      if (status) {
        where.push(['a.status IN (:status)', { status }]);
      }
      return where;
    },
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'a.productId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as productName'],
  },
})
export class AdminItemCodeCodeController extends BaseController {
  @Inject()
  itemCodeCodeService: ItemCodeCodeService;
}

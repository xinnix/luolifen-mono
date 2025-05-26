import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductPointEntity } from '../../entity/point';
import { ProductPointService } from '../../service/point';
import { ProductProductEntity } from '../../entity/product';
import { BrandBrandEntity } from '../../../brand/entity/brand';

/**
 * 产品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductPointEntity,
  service: ProductPointService,
  pageQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: [
      {
        column: 'a.brandId',
        requestParam: 'brandId',
      },
      {
        column: 'a.productId',
        requestParam: 'productId',
      },
      {
        column: 'a.status',
        requestParam: 'status',
      },
    ],
    select: ['a.*', 'b.name as productName', 'c.name as brandName'],
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'b.id = a.productId',
      },
      {
        entity: BrandBrandEntity,
        alias: 'c',
        condition: 'c.id = a.brandId',
      },
    ],
  },
  listQueryOp: {
    fieldEq: ['productId', 'status'],
  },
})
export class AppProductPointController extends BaseController {
  @Inject()
  productPointService: ProductPointService;
}

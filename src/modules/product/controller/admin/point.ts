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
        column: 'a.status',
        requestParam: 'status',
      },
      {
        column: 'a.isActivity',
        requestParam: 'isActivity',
      },
    ],
    fieldLike: [
      {
        column: 'b.name',
        requestParam: 'productName',
      },
    ],
    select: [
      'a.*',
      'b.name as productName',
      'c.name as brandName',
      'b.catNumber as productCatNumber',
      'b.price as productPrice',
    ],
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
})
export class AdminProductPointController extends BaseController {
  @Inject()
  productPointService: ProductPointService;
}

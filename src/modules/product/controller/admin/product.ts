import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductProductEntity } from '../../entity/product';
import { ProductProductService } from '../../service/product';
import { BrandBrandEntity } from '../../../brand/entity/brand';

/**
 * 产品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductProductEntity,
  service: ProductProductService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name'],
    fieldEq: ['a.brandId', 'a.status'],
    join: [
      {
        entity: BrandBrandEntity,
        alias: 'b',
        condition: 'a.brandId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as brandName'],
  },
})
export class AdminProductInfoController extends BaseController {
  @Inject()
  productInfoService: ProductProductService;
}

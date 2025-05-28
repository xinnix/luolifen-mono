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
    keyWordLikeFields: ['name'],
    fieldEq: ['brandId', 'status'],
    fieldLike: ['tags'],
  },
  listQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: ['brandId', 'status'],
  },
})
export class AppProductInfoController extends BaseController {
  @Inject()
  productInfoService: ProductProductService;
}

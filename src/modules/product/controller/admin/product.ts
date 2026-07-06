import { Body, Inject, Post } from '@midwayjs/core';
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
    fieldLike: ['name', 'productno', 'catNumber'],
    fieldEq: ['brandId', 'status', 'isEcommerce'],
  },
  listQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: ['brandId', 'status', 'isEcommerce'],
  },
})
export class AdminProductInfoController extends BaseController {
  @Inject()
  productProductService: ProductProductService;

  @Post('/import')
  async import(@Body() data: any) {
    return this.ok(await this.productProductService.import(data));
  }
}

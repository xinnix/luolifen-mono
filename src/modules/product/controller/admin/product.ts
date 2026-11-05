import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductProductEntity } from '../../entity/product';
import { ProductProductService } from '../../service/product';

/**
 * 产品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductProductEntity,
  service: ProductProductService,
  pageQueryOp: {
    fieldLike: ['name', 'productno', 'catNumber'],
    // 支持前端传 keyWord 参数按名称/货号模糊搜索（下拉远程搜索场景）
    keyWordLikeFields: ['name', 'catNumber'],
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

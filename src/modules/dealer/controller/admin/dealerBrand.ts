import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { DealerBrandEntity } from '../../entity/dealerBrand';
import { DealerBrandService } from '../../service/dealerBrand';

/**
 * 经销商品牌关系
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: DealerBrandEntity,
  service: DealerBrandService,
  pageQueryOp: {
    fieldEq: ['a.dealerId', 'a.level'],
  },
})
export class AdminProductDealerBrandController extends BaseController {
  @Inject()
  dealerBrandService: DealerBrandService;
}

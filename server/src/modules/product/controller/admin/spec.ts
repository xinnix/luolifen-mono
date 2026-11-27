import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductSpecEntity } from '../../entity/spec';
import { ProductSpecService } from '../../service/spec';

/**
 * 规格信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductSpecEntity,
  service: ProductSpecService,
})
export class AdminProductSpecController extends BaseController {
  @Inject()
  productSpecService: ProductSpecService;
}

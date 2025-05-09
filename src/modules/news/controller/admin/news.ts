import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { NewsNewsEntity } from '../../entity/news';
import { NewsNewsService } from '../../service/news';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: NewsNewsEntity,
  service: NewsNewsService,
  pageQueryOp: {
    keyWordLikeFields: ['title'],
    fieldEq: ['status'],
  },
})
export class AdminNewsNewsController extends BaseController {
  @Inject()
  newsNewsService: NewsNewsService;
}

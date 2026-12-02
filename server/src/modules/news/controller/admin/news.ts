import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { NewsNewsEntity } from '../../entity/news';
import { NewsNewsService } from '../../service/news';
import { BrandBrandEntity } from '../../../brand/entity/brand';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: NewsNewsEntity,
  service: NewsNewsService,
  pageQueryOp: {
    keyWordLikeFields: ['title'],
    // a. 前缀:join brand_brand 同有 status 列,裸列名歧义报 500
    fieldEq: ['a.status'],
    select: ['a.*', 'b.name as brandName'],
    join: [
      {
        entity: BrandBrandEntity,
        alias: 'b',
        condition: 'b.id = a.brandId',
      },
    ],
  },
})
export class AdminNewsNewsController extends BaseController {
  @Inject()
  newsNewsService: NewsNewsService;
}

import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PosterPosterEntity } from '../../entity/poster';
import { PosterPosterService } from '../../service/poster';
import { BrandBrandEntity } from '../../../brand/entity/brand';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PosterPosterEntity,
  service: PosterPosterService,
  pageQueryOp: {
    keyWordLikeFields: ['title'],
    fieldEq: ['status'],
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
export class AdminPosterPosterController extends BaseController {
  @Inject()
  posterPosterService: PosterPosterService;
}

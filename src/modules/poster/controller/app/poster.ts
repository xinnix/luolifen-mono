import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PosterPosterEntity } from '../../entity/poster';
import { PosterPosterService } from '../../service/poster';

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
  },
})
export class AppPosterPosterController extends BaseController {
  @Inject()
  posterPosterService: PosterPosterService;
}

import { Inject } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { PosterPosterEntity } from '../../entity/poster';
import { PosterPosterService } from '../../service/poster';

/**
 * 商品信息
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['list', 'page'],
})
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PosterPosterEntity,
  service: PosterPosterService,
  pageQueryOp: {
    keyWordLikeFields: ['title'],
    fieldEq: ['status', 'brandId'],
  },
  listQueryOp: {
    keyWordLikeFields: ['title'],
    fieldEq: ['status', 'brandId'],
  },
})
export class AppPosterPosterController extends BaseController {
  @Inject()
  posterPosterService: PosterPosterService;
}

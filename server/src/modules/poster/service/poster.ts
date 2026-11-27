import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { PosterPosterEntity } from '../entity/poster';

/**
 * 商品信息
 */
@Provide()
export class PosterPosterService extends BaseService {
  @InjectEntityModel(PosterPosterEntity)
  posterPosterEntity: Repository<PosterPosterEntity>;
}

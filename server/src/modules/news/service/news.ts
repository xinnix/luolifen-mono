import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { NewsNewsEntity } from '../entity/news';

/**
 * 商品信息
 */
@Provide()
export class NewsNewsService extends BaseService {
  @InjectEntityModel(NewsNewsEntity)
  newsNewsEntity: Repository<NewsNewsEntity>;
}

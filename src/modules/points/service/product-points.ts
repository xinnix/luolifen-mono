import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { PointsProductPointsEntity } from '../entity/product-points';

/**
 * 产品积分调整
 */
@Provide()
export class PointsProductPointsService extends BaseService {
  @InjectEntityModel(PointsProductPointsEntity)
  pointsProductPointsEntity: Repository<PointsProductPointsEntity>;

  // /**
  //  * 新增产品积分
  //  * @param param
  //  */
  // async add(param: PointsProductPointsEntity): Promise<void> {
  //   await this.pointsProductPointsEntity.insert(param);
  // }

  // /**
  //  * 更新产品积分
  //  * @param id
  //  * @param param
  //  */
  // async update(id: number, param: PointsProductPointsEntity): Promise<void> {
  //   await this.pointsProductPointsEntity.update(id, param);
  // }
}

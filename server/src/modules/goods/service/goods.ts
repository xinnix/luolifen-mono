import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsGoodsEntity } from '../entity/goods';
import { BaseSysUserEntity } from '../../base/entity/sys/user';

/**
 * 商品信息
 */
@Provide()
export class GoodsGoodsService extends BaseService {
  @InjectEntityModel(GoodsGoodsEntity)
  goodsGoodsEntity: Repository<GoodsGoodsEntity>;
  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  async add(params) {
    const goods = await this.goodsGoodsEntity.save(params);
    const operator = await this.baseSysUserEntity.findOne({
      where: { id: params.operatorId },
    });
    if (params.stockEnabled) {
      this.coolEventManager.emit('goods.stock.increase', {
        goodsId: goods.id,
        quantity: params.initStock,
        reason: '商品初始库存',
        operatorId: params.operatorId,
        operatorName: operator?.name,
      });
    }
    return goods;
  }

  async update(params: any) {
    delete params.initStock;
    return await super.update(params);
  }

  async delete(ids: any): Promise<void> {
    await this.goodsGoodsEntity.update(ids, { isDeleted: true });
  }
}

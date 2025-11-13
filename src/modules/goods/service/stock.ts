import { Init, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsStockEntity } from '../entity/stock';
import { BaseSysUserEntity } from '../../base/entity/sys/user';

/**
 * 描述
 */
@Provide()
export class GoodsStockService extends BaseService {
  @InjectEntityModel(GoodsStockEntity)
  goodsStockEntity: Repository<GoodsStockEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  /**
   * 人工库存调整
   */
  async reStock(params: any, operatorId: number) {
    const { goodsId, adjustQuantity, reason } = params;
    const operator = await this.baseSysUserEntity.findOne({
      where: { id: params.operatorId },
    });

    // 查找库存记录
    const stock = await this.goodsStockEntity.findOne({
      where: { goodsId },
    });
    if (!stock) {
      throw new CoolCommException('库存记录不存在');
    }
    if (adjustQuantity > 0) {
      this.coolEventManager.emit('goods.stock.increase', {
        goodsId: stock.goodsId,
        quantity: Math.abs(adjustQuantity),
        operatorName: operator?.name || '系统',
        reason,
      });
    } else {
      this.coolEventManager.emit('goods.stock.decrease', {
        goodsId: stock.goodsId,
        quantity: Math.abs(adjustQuantity),
        operatorName: operator?.name || '系统',
        reason,
      });
    }

    return true;
  }
}

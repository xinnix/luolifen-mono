import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsStockEntity } from '../entity/stock';
import { GoodsGoodsEntity } from '../entity/goods';
import { BaseSysUserEntity } from '../../base/entity/sys/user';

/**
 * 描述
 */
@Provide()
export class GoodsStockService extends BaseService {
  @InjectEntityModel(GoodsStockEntity)
  goodsStockEntity: Repository<GoodsStockEntity>;

  @InjectEntityModel(GoodsGoodsEntity)
  goodsGoodsEntity: Repository<GoodsGoodsEntity>;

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
    const operatorName = operator?.name || '系统';

    // 查找库存记录
    let stock = await this.goodsStockEntity.findOne({
      where: { goodsId },
    });
    if (!stock) {
      // 库存记录不存在时自动创建，并启用库存管理
      stock = await this.goodsStockEntity.save({
        goodsId,
        currentStockQuantity: 0,
        totalStockQuantity: 0,
      });
      await this.goodsGoodsEntity.update(goodsId, { stockEnabled: true });
    }
    if (adjustQuantity > 0) {
      this.coolEventManager.emit('goods.stock.increase', {
        goodsId: stock.goodsId,
        quantity: Math.abs(adjustQuantity),
        operatorName,
        reason,
      });
    } else {
      this.coolEventManager.emit('goods.stock.decrease', {
        goodsId: stock.goodsId,
        quantity: Math.abs(adjustQuantity),
        operatorName,
        reason,
      });
    }

    return true;
  }
}

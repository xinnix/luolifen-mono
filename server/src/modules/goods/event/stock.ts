import { Inject, Logger } from '@midwayjs/core';
import {
  CoolCommException,
  CoolEvent,
  CoolEventManager,
  Event,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsStockEntity } from '../entity/stock';
import { ILogger } from '@midwayjs/logger';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { OrderOrderEntity } from '../../order/entity/order';
import { GoodsStockRecordEntity } from '../entity/stockRecord';
import { GoodsGoodsEntity } from '../entity/goods';
import { OrderGoodsEntity } from '../../order/entity/goods';
/**
 * 库存事件处理服务
 */
@CoolEvent()
export class GoodsStockEvent {
  @InjectEntityModel(GoodsStockEntity)
  goodsStockEntity: Repository<GoodsStockEntity>;
  @InjectEntityModel(GoodsGoodsEntity)
  goodsGoodsEntity: Repository<GoodsGoodsEntity>;

  @InjectEntityModel(OrderGoodsEntity)
  orderGoodsEntity: Repository<OrderGoodsEntity>;

  @InjectEntityModel(GoodsStockRecordEntity)
  goodsStockRecordEntity: Repository<GoodsStockRecordEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(ConfConfEntity)
  globalConfigEntity: Repository<ConfConfEntity>;

  @Inject()
  coolEventManager: CoolEventManager;
  @Logger()
  logger: ILogger;

  /**
   * 处理入库事件
   */
  @Event('goods.stock.increase')
  async handleIncrease({
    goodsId,
    quantity,
    reason,
    operatorId,
    operatorName,
  }) {
    await this.handleStockChange(
      goodsId,
      quantity,
      'increase',
      reason,
      operatorId,
      operatorName
    );
  }
  @Event('goods.stock.decrease')
  async handleDecrease({
    goodsId,
    quantity,
    reason,
    operatorId,
    operatorName,
  }) {
    await this.handleStockChange(
      goodsId,
      quantity,
      'decrease',
      reason,
      operatorId,
      operatorName
    );
  }
  private async handleStockChange(
    goodsId: number,
    quantity: number,
    changeType: 'increase' | 'decrease',
    reason?: string,
    operatorId?: number,
    operatorName?: string
  ) {
    let stock = await this.goodsStockEntity.findOne({
      where: { goodsId },
    });
    if (!stock) {
      stock = await this.goodsStockEntity.save({
        goodsId,
        currentStockQuantity: 0,
        minimumStockWarningValue: 0,
        totalProductionQuantity: 0,
      });
    }
    // 未启用库存管理的商品跳过库存处理
    const goods = await this.goodsGoodsEntity.findOne({ where: { id: goodsId } });
    if (goods && !goods.stockEnabled) return;

    const beforeStockQuantity = stock.currentStockQuantity;
    if (changeType === 'increase') {
      stock.totalStockQuantity += quantity;
      stock.currentStockQuantity += quantity;
    } else if (changeType === 'decrease') {
      if (stock.currentStockQuantity < quantity) {
        throw new CoolCommException('库存不足');
      }
      stock.currentStockQuantity -= quantity;
    }

    await this.goodsStockEntity.save(stock);

    // 增加变动记录
    await this.goodsStockRecordEntity.save({
      goodsId,
      changeType,
      changeQuantity: quantity,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason,
      createTime: new Date(),
      operatorId: operatorId || 0,
      operatorName: operatorName || '系统',
    });

    if (stock.currentStockQuantity <= 0) {
      this.goodsGoodsEntity.update(goodsId, {
        status: 0,
      });
    }
    if (beforeStockQuantity <= 0 && stock.currentStockQuantity > 0) {
      this.goodsGoodsEntity.update(goodsId, {
        status: 1,
      });
    }
  }
}

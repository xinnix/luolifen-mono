import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsShoppingCartEntity } from '../entity/shoppingCart';
import { GoodsGoodsEntity } from '../entity/goods';
import { GoodsStockEntity } from '../entity/stock';

/**
 * 购物车服务
 */
@Provide()
export class GoodsShoppingCartService extends BaseService {
  @InjectEntityModel(GoodsShoppingCartEntity)
  shoppingCartEntity: Repository<GoodsShoppingCartEntity>;

  @InjectEntityModel(GoodsGoodsEntity)
  goodsEntity: Repository<GoodsGoodsEntity>;

  /**
   * 添加商品到购物车
   */
  async addToCart(params: any) {
    const { userId, goodsId, quantity = 1 } = params;

    // 检查商品是否存在
    const goods = await this.goodsEntity.findOne({
      where: { id: goodsId },
    });

    if (!goods) {
      throw new Error('商品不存在');
    }

    // 检查购物车中是否已存在该商品
    const existCart = await this.shoppingCartEntity.findOne({
      where: { userId, goodsId },
    });

    if (existCart) {
      // 如果已存在，更新数量
      existCart.quantity += quantity;

      return await this.shoppingCartEntity.save(existCart);
    }

    // 新增购物车项
    const cartItem = new GoodsShoppingCartEntity();
    cartItem.userId = userId;
    cartItem.goodsId = goodsId;
    cartItem.quantity = quantity;

    return await this.shoppingCartEntity.save(cartItem);
  }

  /**
   * 更新购物车项
   */
  async updateCartItem(params: any) {
    const { id, quantity } = params;
    const cartItem = await this.shoppingCartEntity.findOne({
      where: { id },
    });

    if (!cartItem) {
      throw new Error('购物车项不存在');
    }

    if (quantity !== undefined) {
      cartItem.quantity = quantity;
    }

    return await this.shoppingCartEntity.save(cartItem);
  }

  /**
   * 删除购物车项
   */
  async deleteCartItems(ids: number[]) {
    return await this.shoppingCartEntity.delete(ids);
  }

  /**
   * 清空用户购物车
   */
  async clearCart(userId: number) {
    return await this.shoppingCartEntity.delete({ userId });
  }

  /**
   * 获取购物车数量
   */
  async getCartCount(userId: number) {
    return await this.shoppingCartEntity.count({
      where: { userId },
    });
  }

  /**
   * 按品牌获取购物车列表
   */
  async listByUserIdAndBrand(userId: number, brandId: number) {
    return await this.shoppingCartEntity
      .createQueryBuilder('a')
      .leftJoin(GoodsGoodsEntity, 'goods', 'goods.id = a.goodsId')
      .leftJoin(GoodsStockEntity, 'stock', 'stock.goodsId = a.goodsId')
      .select([
        'a.*',
        'goods.name as goodsName',
        'goods.squarePic as goodsPic',
        'goods.costPoints as costPoints',
        'goods.price as price',
        'goods.description as goodsDescription',
        'goods.brandId as brandId',
        'goods.status as goodsStatus',
        'COALESCE(stock.currentStockQuantity, 0) as stock',
        'goods.stockEnabled as stockEnabled',
      ])
      .where('a.userId = :userId', { userId })
      .andWhere('goods.brandId = :brandId', { brandId })
      .getRawMany();
  }
}

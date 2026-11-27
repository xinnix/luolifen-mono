import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsShoppingCartEntity } from '../../entity/shoppingCart';
import { GoodsShoppingCartService } from '../../service/shoppingCart';
import { GoodsStockEntity } from '../../entity/stock';
import { Context } from '@midwayjs/koa';

/**
 * 购物车
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsShoppingCartEntity,
  service: GoodsShoppingCartService,
  listQueryOp: {
    select: [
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
    ],
    fieldEq: [
      {
        requestParam: 'userId',
        column: 'a.userId',
      },
    ],

    join: [
      {
        // 关联查询
        type: 'leftJoin',
        entity: 'GoodsGoodsEntity',
        alias: 'goods',
        condition: 'goods.id=a.goodsId',
      },
      {
        type: 'leftJoin',
        entity: GoodsStockEntity,
        alias: 'stock',
        condition: 'stock.goodsId = a.goodsId',
      },
    ],
  },
})
export class AppGoodsShoppingCartController extends BaseController {
  @Inject()
  ctx: Context;

  @Inject()
  goodsShoppingCartService: GoodsShoppingCartService;

  /**
   * 添加商品到购物车
   */
  @Post('/addToCart')
  async addToCart(@Body() body: any) {
    const userId = this.ctx.user.id;
    return this.ok(
      await this.goodsShoppingCartService.addToCart({ ...body, userId })
    );
  }
  /**
   * 更新购物车项
   */
  @Post('/updateCartItem')
  async updateCartItem(@Body() body: any) {
    const userId = this.ctx.user.id;
    return this.ok(
      await this.goodsShoppingCartService.updateCartItem({
        ...body,
        userId,
      })
    );
  }

  /**
   * 删除购物车项
   */
  @Post('/deleteCartItems')
  async deleteCartItems(@Body('ids') ids: number[]) {
    return this.ok(await this.goodsShoppingCartService.deleteCartItems(ids));
  }

  /**
   * 清空购物车
   */
  @Post('/clearCart')
  async clearCart() {
    const userId = this.ctx.user.id;
    return this.ok(await this.goodsShoppingCartService.clearCart(userId));
  }

  /**
   * 获取购物车数量
   */
  @Get('/getCartCount')
  async getCartCount() {
    const userId = this.ctx.user.id;
    return this.ok(await this.goodsShoppingCartService.getCartCount(userId));
  }

  /**
   * 按品牌获取购物车列表
   */
  @Get('/getCartListByBrand')
  async getCartListByBrand(@Query('brandId') brandId: number) {
    const userId = this.ctx.user.id;
    return this.ok(
      await this.goodsShoppingCartService.listByUserIdAndBrand(userId, brandId)
    );
  }
}

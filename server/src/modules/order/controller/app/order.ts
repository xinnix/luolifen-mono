import { CoolController, BaseController } from '@cool-midway/core';
import { OrderOrderEntity } from '../../entity/order';
import { Body, Inject, Post } from '@midwayjs/core';
import { OrderOrderService } from '../../service/order';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: OrderOrderEntity,
  pageQueryOp: {
    fieldEq: ['userId', 'status', 'brandId'],
    extend: async (find: SelectQueryBuilder<OrderOrderEntity>) => {
      find.andWhere('status != 0');
    },
  },
  listQueryOp: {
    fieldEq: ['userId', 'status', 'brandId'],
  },
})
export class AppOrderOrderController extends BaseController {
  @Inject()
  orderService: OrderOrderService;
  @Inject()
  ctx;

  @Post('/unExchangeOrderCount', { summary: '未兑换订单数量' })
  async unExchangeOrderCount(@Body() body) {
    const { userId, brandId } = body;
    return this.ok(
      await this.orderService.unExchangeOrderCount(userId, brandId)
    );
  }

  @Post('/submitOrder', { summary: '提交订单' })
  async submitOrder(@Body() body) {
    const {
      pickupType,
      payType,
      dealerId,
      dealerName,
      receiveAddress,
      receiveContact,
      receivePhone,
      goodsInfo,
      pointsPool,
    } = body;
    const userId = this.ctx.user.id;

    return this.ok(
      await this.orderService.submitOrder(
        userId,
        goodsInfo,
        payType,
        pickupType,
        receiveAddress,
        receiveContact,
        receivePhone,
        dealerId,
        dealerName,
        pointsPool
      )
    );
  }

  @Post('/verifyOrder', { summary: '核销订单' })
  async verifyOrder(@Body() body) {
    const { ids } = body;
    const userId = this.ctx.user.id;
    return this.ok(await this.orderService.verifyOrder(ids, userId));
  }
}

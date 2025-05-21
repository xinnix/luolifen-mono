import { CoolController, BaseController } from '@cool-midway/core';
import { OrderOrderEntity } from '../../entity/order';
import { Body, Inject, Post } from '@midwayjs/core';
import { OrderOrderService } from '../../service/order';
import * as dayjs from 'dayjs';
/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: OrderOrderEntity,
  pageQueryOp: {
    fieldEq: ['userId', 'status', 'agentId', 'salerId', 'payType'],
    where: async ctx => {
      const { selectedDate, keyWord } = ctx.request.body;
      const startOfMonth = dayjs(selectedDate).startOf('month').toDate();
      const endOfMonth = dayjs(selectedDate).endOf('month').toDate();
      return [
        // 价格大于90
        ['a.status IN (:status) ', { status: [0, 1, 3] }],
        ['a.createTime<=:time', { time: endOfMonth }, selectedDate],
        ['a.createTime>=:time', { time: startOfMonth }, selectedDate],
        ['a.`desc` LIKE :keyWord ', { keyWord: '%' + keyWord + '%' }, keyWord],
      ];
    },
  },
})
export class AppOrderOrderController extends BaseController {
  @Inject()
  orderService: OrderOrderService;
  @Inject()
  ctx;

  @Post('/submitOrder', { summary: '提交订单' })
  async submitOrder(@Body() body) {
    const {
      appId,
      pickupType,
      payType,
      dealerId,
      receiveAddress,
      receiveContact,
      receivePhone,
      goodsInfo,
    } = body;
    const userId = this.ctx.user.id;

    return this.ok(
      await this.orderService.submitOrder(
        userId,
        appId,
        goodsInfo,
        payType,
        pickupType,
        dealerId,
        receiveAddress,
        receiveContact,
        receivePhone
      )
    );
  }
}

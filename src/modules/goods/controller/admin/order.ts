import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsOrderInfoEntity } from '../../entity/order_info';
import { GoodsOrderInfoService } from '../../service/order_info';
import { UserInfoEntity } from '../../../user/entity/info';
import { GoodsGoodsInfoEntity } from '../../entity/goods_info';

/**
 * 订单信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsOrderInfoEntity,
  service: GoodsOrderInfoService,
  pageQueryOp: {
    fieldEq: ['a.userId', 'a.logisticsNumber'],
    fieldLike: [],
    keyWordLikeFields: [],
    where: async ctx => {
      const { createTimeStart, createTimeEnd } = ctx.request.body;
      const where = [];
      if (createTimeStart) {
        where.push(['a.createTime >= :createTimeStart', { createTimeStart }]);
      }
      if (createTimeEnd) {
        where.push(['a.createTime <= :createTimeEnd', { createTimeEnd }]);
      }
      if (ctx.request.body.orderStatus) {
        where.push([
          'a.orderStatus IN (:orderStatus)',
          { orderStatus: ctx.request.body.orderStatus },
        ]);
      }
      if (ctx.request.body.payType) {
        where.push([
          'a.payType IN (:payType)',
          { payType: ctx.request.body.payType },
        ]);
      }
      return where;
    },
    join: [
      {
        entity: GoodsGoodsInfoEntity,
        alias: 'b',
        condition: 'a.goodsId = b.id',
        type: 'leftJoin',
      },
      {
        entity: UserInfoEntity,
        alias: 'c',
        condition: 'a.userId = c.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as goodsName', 'c.nickName as userName'],
  },
})
export class AdminGoodsOrderController extends BaseController {
  @Inject()
  goodsOrderInfoService: GoodsOrderInfoService;
}

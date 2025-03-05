import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryOutboundEntity } from '../../entity/outbound';
import { InventoryOutboundService } from '../../service/outbound';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { UserInfoEntity } from '../../../user/entity/info';

/**
 * 出库单
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryOutboundEntity,
  service: InventoryOutboundService,
  pageQueryOp: {
    keyWordLikeFields: ['a.outboundOrderNumber'],
    fieldEq: ['a.operatorId', 'a.warehouseId', 'a.recipientId'],
    select: [
      'a.*',
      'b.nickName as operatorName',
      'c.nickName as recipientName',
    ],
    join: [
      {
        entity: BaseSysUserEntity,
        alias: 'b',
        condition: 'a.operatorId = b.id',
        type: 'leftJoin',
      },
      {
        entity: UserInfoEntity,
        alias: 'c',
        condition: 'a.recipientId = c.id',
        type: 'leftJoin',
      },
    ],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      const where = [];
      if (startTime && endTime) {
        where.push([
          'a.outboundTime BETWEEN :startTime AND :endTime',
          { startTime, endTime },
        ]);
      }
      return where;
    },
  },
})
export class AdminInventoryOutboundController extends BaseController {
  @Inject()
  inventoryOutboundService: InventoryOutboundService;
}

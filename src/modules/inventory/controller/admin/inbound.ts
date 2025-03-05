import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryInboundEntity } from '../../entity/inbound';
import { InventoryInboundService } from '../../service/inbound';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';

/**
 * 入库单
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryInboundEntity,
  service: InventoryInboundService,
  pageQueryOp: {
    keyWordLikeFields: ['a.inboundOrderNumber'],
    fieldEq: ['a.operatorId', 'a.warehouseId'],
    select: ['a.*', 'b.nickName'],
    join: [
      {
        entity: BaseSysUserEntity,
        alias: 'b',
        condition: 'a.operatorId = b.id',
        type: 'leftJoin',
      },
    ],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      const where = [];
      if (startTime && endTime) {
        where.push([
          'a.inboundTime BETWEEN :startTime AND :endTime',
          { startTime, endTime },
        ]);
      }
      return where;
    },
  },
})
export class AdminInventoryInboundController extends BaseController {
  @Inject()
  inventoryInboundService: InventoryInboundService;
}

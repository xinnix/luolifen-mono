import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductInventoryLogEntity } from '../../entity/inventoryLog';
import { ProductInventoryLogService } from '../../service/inventoryLog';
import { ProductInventoryEntity } from '../../entity/inventory';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';

/**
 * 出入库记录
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductInventoryLogEntity,
  service: ProductInventoryLogService,
  pageQueryOp: {
    fieldEq: ['a.type', 'a.operateDate'],
    keyWordLikeFields: [],
    join: [
      {
        entity: ProductInventoryEntity,
        alias: 'b',
        condition: 'a.inventoryId = b.id',
        type: 'leftJoin',
      },
      {
        entity: BaseSysUserEntity,
        alias: 'c',
        condition: 'a.operatorId = c.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as productName', 'c.nickName as operatorName'],
    where: async ctx => {
      const { inventoryId } = ctx.request.body;
      if (inventoryId) {
        return [['a.inventoryId = :inventoryId', { inventoryId }]];
      }
    },
  },
})
export class AdminProductInventoryLogController extends BaseController {
  @Inject()
  productInventoryLogService: ProductInventoryLogService;
}

import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeBatchEntity } from '../../entity/batch';
import { ItemCodeBatchService } from '../../service/batch';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';

/**
 * 码批次
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeBatchEntity,
  service: ItemCodeBatchService,
  pageQueryOp: {
    fieldEq: ['brandId', 'productTypeId'],
    keyWordLikeFields: [],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      const where = [];
      if (startTime && endTime) {
        where.push([
          'a.generateTime >= :startTime AND a.generateTime <= :endTime',
          { startTime, endTime },
        ]);
      }
      return where;
    },
    join: [
      {
        entity: BaseSysUserEntity,
        alias: 'b',
        condition: 'a.operatorId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.username as operatorName'],
  },
})
export class AdminItemCodeBatchController extends BaseController {
  @Inject()
  itemCodeBatchService: ItemCodeBatchService;
}

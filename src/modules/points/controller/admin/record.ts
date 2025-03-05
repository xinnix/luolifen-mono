import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PointsRecordEntity } from '../../entity/record';
import { PointsRecordService } from '../../service/record';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';

/**
 * 积分记录
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PointsRecordEntity,
  service: PointsRecordService,
  pageQueryOp: {
    fieldEq: ['a.userId', 'a.productId'],
    keyWordLikeFields: [],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      const where = [];
      if (startTime) {
        where.push(['a.scanTime >= :startTime', { startTime }]);
      }
      if (endTime) {
        where.push(['a.scanTime <= :endTime', { endTime }]);
      }
      return where;
    },
    join: [
      {
        entity: BaseSysUserEntity,
        alias: 'b',
        condition: 'a.userId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.nickName as userName'],
  },
})
export class AdminPointsRecordController extends BaseController {
  @Inject()
  pointsRecordService: PointsRecordService;
}

import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PointsActivityEntity } from '../../entity/activity';
import { PointsActivityService } from '../../service/activity';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';

/**
 * 积分活动
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PointsActivityEntity,
  service: PointsActivityService,
  pageQueryOp: {
    keyWordLikeFields: ['a.activityName'],
    fieldEq: ['a.activityStatus'],
    where: async ctx => {
      const { dealerId, startTime, endTime } = ctx.request.body;
      const where: any = [];

      if (dealerId) {
        where.push(`JSON_CONTAINS(a.dealerIds, '${dealerId}')`);
      }

      if (startTime && endTime) {
        where.push(
          `a.startTime >= '${startTime}' AND a.endTime <= '${endTime}'`,
        );
      }

      return where.length > 0 ? where.join(' AND ') : null;
    },
    join: [
      {
        entity: BaseSysUserEntity,
        alias: 'c',
        condition: 'a.creatorId = c.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'c.nickName as creatorName'],
  },
})
export class AdminPointsActivityController extends BaseController {
  @Inject()
  pointsActivityService: PointsActivityService;
}

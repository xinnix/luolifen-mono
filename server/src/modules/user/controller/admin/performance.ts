import { CoolController, BaseController } from '@cool-midway/core';
import { UserGuidePerformanceRecordEntity } from '../../entity/guidePerformanceRecord';
import { UserGuidePerformanceService } from '../../service/performance';
import { UserGuideEntity } from '../../entity/guide';
import { ItemCodeCodeEntity } from '../../../itemcode/entity/code';
import { join } from 'path';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserGuidePerformanceRecordEntity,
  service: UserGuidePerformanceService,
  pageQueryOp: {
    // 不配 fieldEq:主表 user_guide_performance_record 无 status/userId/appId 列,
    // 配了必 500(裸列名歧义/Unknown column),且无调用方传过这些参数
    select: [
      'a.*',
      'g.name as guideName',
      'g.dealerName as dealerName',
      'g.guideCode  as guideCode',
      'c.currentDealerName as storeName',
    ],
    join: [
      {
        entity: UserGuideEntity,
        alias: 'g',
        condition: 'a.guideId = g.id',
      },
      {
        entity: ItemCodeCodeEntity,
        alias: 'c',
        condition: 'a.code = c.codeValue',
      },
    ],
  },
  listQueryOp: {
    // 不配 fieldEq:理由同 pageQueryOp(主表无这三列)
    select: [
      'a.*',
      'g.name as guideName',
      'g.dealerName as dealerName',
      'g.guideCode  as guideCode',
      'c.currentDealerName as storeName',
    ],
    join: [
      {
        entity: UserGuideEntity,
        alias: 'g',
        condition: 'a.guideId = g.id',
      },
      {
        entity: ItemCodeCodeEntity,
        alias: 'c',
        condition: 'a.code = c.codeValue',
      },
    ],
  },
})
export class AdminUserGuidePerformanceRecordController extends BaseController {}

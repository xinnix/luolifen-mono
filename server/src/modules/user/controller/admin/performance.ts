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
    fieldEq: ['status', 'userId', 'appId'],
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
    fieldEq: ['status', 'userId', 'appId'],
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

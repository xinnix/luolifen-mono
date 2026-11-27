import { CoolController, BaseController } from '@cool-midway/core';
import { UserGuidePerformanceRecordEntity } from '../../entity/guidePerformanceRecord';
import { UserGuidePerformanceService } from '../../service/performance';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserGuidePerformanceRecordEntity,
  service: UserGuidePerformanceService,
  pageQueryOp: {
    fieldEq: ['status', 'userId', 'appId'],
  },
})
export class AppUserGuidePerformanceRecordController extends BaseController {}

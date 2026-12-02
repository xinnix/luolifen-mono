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
  // 不配 pageQueryOp.fieldEq:主表无 status/userId/appId 列,配置必 500 且无调用方传参
})
export class AppUserGuidePerformanceRecordController extends BaseController {}

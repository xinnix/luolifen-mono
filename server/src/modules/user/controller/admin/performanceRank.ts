import { CoolController, BaseController } from '@cool-midway/core';
import { UserGuidePerformanceRecordEntity } from '../../entity/guidePerformanceRecord';
import { UserGuidePerformanceRankService } from '../../service/userGuidePerformanceRank';
/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserGuidePerformanceRecordEntity,
  service: UserGuidePerformanceRankService,
})
export class AdminUserGuidePerformanceRankController extends BaseController {}

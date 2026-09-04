import { CoolController, BaseController } from '@cool-midway/core';
import { UserAccountRecordEntity } from '../../entity/accountRecord';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountRecordEntity,
  pageQueryOp: {
    // pool：积分池（0购买/1销售），前端按浏览模式过滤流水；
    // brandId：品牌过滤（此前未列入 fieldEq，前端传参不生效、分页 total 跨品牌失真）
    fieldEq: ['status', 'userId', 'pool', 'brandId'],
  },
})
export class AppUserAccountRecordController extends BaseController {}

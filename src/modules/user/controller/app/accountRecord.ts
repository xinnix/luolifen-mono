import { CoolController, BaseController } from '@cool-midway/core';
import { UserAccountRecordEntity } from '../../entity/accountRecord';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountRecordEntity,
  pageQueryOp: {
    fieldEq: ['status', 'userId', 'appId'],
  },
})
export class AppUserAccountRecordController extends BaseController {}

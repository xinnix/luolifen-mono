import { CoolController, BaseController } from '@cool-midway/core';
import { UserAccountRecordEntity } from '../../entity/accountRecord';
import { UserAccountEntity } from '../../entity/account';
import { BrandBrandEntity } from '../../../brand/entity/brand';

/**
 * 用户微信信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountRecordEntity,
  pageQueryOp: {
    fieldEq: ['type', 'source', 'brandId'],
    keyWordLikeFields: ['phone', 'code'],
  },
})
export class AdminUserAccountRecordController extends BaseController {}

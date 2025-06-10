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
    fieldEq: [
      {
        requestParam: 'brandId',
        column: 'b.brandId',
      },
      {
        requestParam: 'type',
        column: 'a.type',
      },
      {
        requestParam: 'phone',
        column: 'b.phone',
      },
    ],
    keyWordLikeFields: ['b.phone', 'a.code'],
    select: ['a.*', 'b.phone', 'c.name as brandName'],
    join: [
      {
        entity: UserAccountEntity,
        alias: 'b',
        condition: 'a.accountId = b.id',
      },
      {
        entity: BrandBrandEntity,
        alias: 'c',
        condition: 'c.id = b.brandId',
      },
    ],
  },
})
export class AdminUserAccountRecordController extends BaseController {}

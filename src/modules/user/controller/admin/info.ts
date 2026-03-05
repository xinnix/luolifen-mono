import { CoolController, BaseController } from '@cool-midway/core';
import { UserInfoEntity } from '../../entity/info';
import { UserAccountEntity } from '../../entity/account';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserInfoEntity,
  pageQueryOp: {
    fieldEq: [
      'a.status',
      'a.gender',
      'a.loginType',
      'a.dealerId',
      'a.identity',
    ],
    keyWordLikeFields: ['a.nickName', 'a.phone'],
    select: [
      'a.*',
      'b.currentPoints as currentPoints',
      'b.totalPoints as totalPoints',
      'c.name as dealerName1',
    ],
    join: [
      {
        entity: UserAccountEntity,
        alias: 'b',
        condition: 'b.userId = a.id',
      },
      {
        entity: DealerDealerEntity,
        alias: 'c',
        condition: 'a.dealerId = c.id',
      },
    ],
  },
})
export class AdminUserInfoController extends BaseController {}

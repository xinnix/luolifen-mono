import { CoolController, BaseController } from '@cool-midway/core';
import { UserWxEntity } from '../../entity/wx';
import { UserAccountEntity } from '../../entity/account';

/**
 * 用户微信信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserWxEntity,
  pageQueryOp: {
    fieldEq: ['a.status', 'a.gender', 'a.brandId', 'a.identity'],
    keyWordLikeFields: ['a.nickName', 'a.phone'],
    select: [
      'a.*',
      'b.currentPoints as currentPoints',
      'b.totalPoints as totalPoints',
    ],
    join: [
      {
        entity: UserAccountEntity,
        alias: 'b',
        condition: 'b.userWxId = a.id',
      },
    ],
  },
})
export class AdminUserWxController extends BaseController {}

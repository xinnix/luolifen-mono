import { CoolController, BaseController } from '@cool-midway/core';
import { UserInfoEntity } from '../../entity/info';
import { UserAccountEntity } from '../../entity/account';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserInfoEntity,
  pageQueryOp: {
    fieldEq: ['a.status', 'a.gender', 'a.loginType'],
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
        condition: 'b.userId = a.id',
      },
    ],
  },
})
export class AdminUserInfoController extends BaseController {}

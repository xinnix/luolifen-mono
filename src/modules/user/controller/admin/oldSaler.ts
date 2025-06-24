import { CoolController, BaseController } from '@cool-midway/core';
import { OldSalerEntity } from '../../entity/oldSaler';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: OldSalerEntity,
  pageQueryOp: {
    fieldEq: ['a.status'],
    keyWordLikeFields: ['a.name', 'a.phone'],
    select: ['a.*'],
  },
})
export class AdminOldSalerController extends BaseController {}

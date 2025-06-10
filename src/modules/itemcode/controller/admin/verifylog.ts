import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeVerifyLogEntity } from '../../entity/verifylog';

/**
 * 码信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeVerifyLogEntity,
})
export class AdminItemCodeVerifylogController extends BaseController {}

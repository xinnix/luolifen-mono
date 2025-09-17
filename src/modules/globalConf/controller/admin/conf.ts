import { CoolController, BaseController } from '@cool-midway/core';
import { ConfConfEntity } from '../../entity/conf';
/**
 * 全局配置
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ConfConfEntity,
})
export class AdminConfController extends BaseController {}

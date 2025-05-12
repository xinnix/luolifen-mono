import { Inject } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { MsgMsgEntity } from '../../entity/msg';

/**
 * 消息
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['list'],
})
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: MsgMsgEntity,
  pageQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: ['status', 'userId', 'appId'],
  },
  listQueryOp: {
    fieldEq: ['status', 'userId', 'appId'],
  },
})
export class AppMsgMsgController extends BaseController {}

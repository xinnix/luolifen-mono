import { CoolController, BaseController } from '@cool-midway/core';
import { OpenNotifyOutboxEntity } from '../../entity/outbox';
import { MallOutboxAdminService } from '../../service/outbox_admin';

/**
 * 事件发件箱后台：状态/类型筛选、死信列表与手工重发。
 * 不开放增删改，事件行只由业务事务与派发器维护。
 */
@CoolController({
  api: ['info', 'page'],
  entity: OpenNotifyOutboxEntity,
  service: MallOutboxAdminService,
  pageQueryOp: {
    fieldEq: ['status', 'type'],
    select: [
      'a.id',
      'a.eventId',
      'a.type',
      'a.payload',
      'a.target',
      'a.targetAppId',
      'a.status',
      'a.retryCount',
      'a.nextRetryTime',
      'a.deadLetterTime',
      'a.lastError',
      'a.relatedType',
      'a.relatedId',
      'a.createTime',
      'a.updateTime',
    ],
  },
  serviceApis: [
    { method: 'redeliver', summary: '死信手工重发（重置为待投递）' },
  ],
})
export class AdminMallOutboxController extends BaseController {}

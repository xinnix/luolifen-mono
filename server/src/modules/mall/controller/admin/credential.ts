import { CoolController, BaseController } from '@cool-midway/core';
import { OpenAppCredentialEntity } from '../../entity/credential';
import { MallCredentialService } from '../../service/credential';

/**
 * 开放通道凭据 - 后台维护
 * secret 仅在 add/resetSecret 响应中出现一次；列表与详情均不回显
 * 排序用 cool 默认（order=id desc）——不要在 pageQueryOp.extend 里 orderBy('a.id')：
 * 该列名同时出现在 select 时 TypeORM 会生成输出别名 a_id 并 ORDER BY `a_id`，而 SELECT 并无该别名
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'page'],
  entity: OpenAppCredentialEntity,
  service: MallCredentialService,
  // 详情剥离 secret
  infoIgnoreProperty: ['appSecret'],
  pageQueryOp: {
    // 分页剥离 secret
    select: [
      'a.id',
      'a.brandIds',
      'a.scopes',
      'a.appId',
      'a.status',
      'a.remark',
      'a.createTime',
      'a.updateTime',
    ],
  },
  serviceApis: [
    { method: 'resetSecret', summary: '重置开放通道Secret（仅本次响应展示）' },
    { method: 'scopes', summary: '接口作用域字典（与后端 OPEN_SCOPES 同源）' },
  ],
})
export class AdminMallCredentialController extends BaseController {}

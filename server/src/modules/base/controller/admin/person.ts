import { CoolController, BaseController } from '@cool-midway/core';
import { BasePersonAdminService } from '../../service/person_admin';

/**
 * 人员主档 / 身份对账（管理端）
 *
 * 路由前缀 /admin/base/person/*；全部接口为 POST 扁平路径。
 * 权限点（菜单 type=2，逗号分隔，见 sql/base_person_admin_20261227.sql）：
 * - base:person:personPage / personDetail / conflictList / opLogs（查询）
 * - base:person:mergePersons / unbindIdentity / bindIdentityManual /
 *   setPhoneShared / moveSourceRow / changeStatus（人工操作）
 */
@CoolController({
  description: '人员主档 / 身份对账',
  service: BasePersonAdminService,
  serviceApis: [
    { method: 'personPage', summary: '人员主档分页列表' },
    { method: 'personDetail', summary: '人员主档详情（标识/关联档案/冲突）' },
    { method: 'conflictList', summary: '身份对账冲突清单' },
    { method: 'mergePersons', summary: '合并两个人员主档' },
    { method: 'unbindIdentity', summary: '解绑人员身份标识' },
    { method: 'bindIdentityManual', summary: '手工绑定身份标识到人员主档' },
    { method: 'setPhoneShared', summary: '标记/恢复手机号为公用号' },
    { method: 'moveSourceRow', summary: '改挂源表行到指定主档或新建主档' },
    { method: 'changeStatus', summary: '人员状态变更（在职/离职停用）' },
    { method: 'opLogs', summary: '人员主档人工操作审计日志' },
  ],
})
export class AdminBasePersonController extends BaseController {}

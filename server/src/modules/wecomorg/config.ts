import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置：企微通讯录同步
 *
 * 把 mono 真理源（经销商部门树 + 后台/美容师/美导成员）经企微通讯录同步 API
 * 推送到企业微信通讯录。企微凭据统一取自系统自建应用配置（GroupWecomService，
 * env WX_WORK_CORP_ID/SECRET 优先，缺省回落 conf_conf）；mono 库
 * wecom_org_sync_config 仅保留根部门 id（默认 1）。
 */
export default () => {
  return {
    name: '企微通讯录同步',
    description: 'mono 组织人员 → 企业微信通讯录的手动预览、同步与错导数据清理',
    // 中间件，只对本模块有效
    middlewares: [],
    // 中间件，全局有效
    globalMiddlewares: [],
    // 模块加载顺序，默认为0，值越大越优先加载
    order: 0,
  } as ModuleConfig;
};

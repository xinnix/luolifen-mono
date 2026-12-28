import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置：企微通讯录同步
 *
 * 把 mono 真理源（经销商部门树 + 后台/美容师/美导成员）经企微通讯录 API
 * 推送到企业微信通讯录。读写凭据分离（企微文档 96079）：
 * - 写（建/改/删部门与成员、清理）使用管理端页面维护的 corpid + 通讯录同步
 *   Secret（wecom_org_sync_config 表）；
 * - 读（现有部门/成员、差异预览、测试连接读取校验）使用系统集团自建应用凭据
 *   （GroupWecomService：env WX_WORK_CORP_ID/WX_WORK_SECRET 优先，缺省回落 conf_conf）。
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

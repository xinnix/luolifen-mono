import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    name: '品牌模块',
    description: '管理品牌信息',
    globalMiddlewares: [],
    middlewares: [],
    entities: [],
    services: [],
  } as ModuleConfig;
};

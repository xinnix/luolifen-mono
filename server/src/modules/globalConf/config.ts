import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    name: '全局配置模块',
    description: '用于设置系统的全局配置',
    globalMiddlewares: [],
    middlewares: [],
    entities: [],
    services: [],
  } as ModuleConfig;
};

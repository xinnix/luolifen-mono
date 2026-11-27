import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    name: '新闻模块',
    description: '新闻管理模块',
    globalMiddlewares: [],
    order: 0,
  } as ModuleConfig;
};

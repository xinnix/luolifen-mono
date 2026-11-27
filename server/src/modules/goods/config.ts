import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    name: '商品模块',
    description: '商品管理模块',
    globalMiddlewares: [],
    order: 0,
  } as ModuleConfig;
};

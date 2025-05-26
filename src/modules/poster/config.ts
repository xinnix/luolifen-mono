import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    name: '海报模块',
    description: '海报管理模块',
    globalMiddlewares: [],
    order: 0,
  } as ModuleConfig;
};

import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    name: '消息模块',
    description: '消息管理模块',
    globalMiddlewares: [],
    order: 0,
  } as ModuleConfig;
};

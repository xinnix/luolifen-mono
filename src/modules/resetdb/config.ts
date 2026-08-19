import { ModuleConfig } from '@cool-midway/core';

/**
 * 数据重置模块
 */
export default () => {
  return {
    name: '数据重置模块',
    description: '测试期结束进入生产前，勾选数据表执行数据重置（清空表数据并重置自增ID）',
    globalMiddlewares: [],
    middlewares: [],
    entities: [],
    services: [],
  } as ModuleConfig;
};

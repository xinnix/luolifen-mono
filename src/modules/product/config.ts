import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    // 必须，模块名称
    name: '产品模块',
    // 必须，模块描述
    description: '产品、品牌、规格等信息的管理',
  } as ModuleConfig;
};

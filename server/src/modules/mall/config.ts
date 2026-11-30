import { ModuleConfig } from '@cool-midway/core';
import { OpenSignMiddleware } from './middleware/open';

/**
 * 模块配置：商城开放通道
 */
export default () => {
  return {
    name: '开放通道',
    description: '外部系统（商城等）凭签名调用的一物一码开放接口',
    // 签名中间件全局注册（/open/mall/* 强制 + /open/itemcode/* 按模式）
    globalMiddlewares: [OpenSignMiddleware],
    // /open/itemcode/* 产线接口签名模式：log-仅日志（默认）| enforce-强制 | off-跳过
    // 私密开关走环境变量（.env 由 src/comm/load-env.ts 加载）；/open/mall/* 恒为强制
    signMode: process.env.OPEN_MALL_SIGN_MODE || 'log',
  } as ModuleConfig;
};

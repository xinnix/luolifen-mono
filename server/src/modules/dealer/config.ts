import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    // 必须，模块名称
    name: '经销商模块',
    // 必须，模块描述
    description: '经销商管理',
    // 可选，中间件，只对本模块有效
    middlewares: [],
    // 可选，全局中间件
    globalMiddlewares: [],
    // 可选，模块加载顺序，默认为0，值越大越优先加载
    order: 0,
    // 高德地图配置
    amap: {
      // 高德 Web服务 key（地理编码/逆地理编码用，需在高德开放平台申请「Web服务」key）
      // 注：前端 JS key 不能用于后端服务端调用；key 为空时自动补坐标功能优雅降级（不补、不报错）
      // 只从环境变量来（本地放不入库的 .env）；不填则地址与坐标互查自动降级
      webKey: process.env.AMAP_WEB_KEY || '',
    },
  } as ModuleConfig;
};

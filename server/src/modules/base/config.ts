import { BaseLogMiddleware } from './middleware/log';
import { BaseAuthorityMiddleware } from './middleware/authority';
import { ModuleConfig } from '@cool-midway/core';
import { BaseTranslateMiddleware } from './middleware/translate';

/**
 * 模块的配置
 */
export default () => {
  return {
    // 模块名称
    name: '权限管理',
    // 模块描述
    description: '基础的权限管理功能，包括登录，权限校验',
    // 中间件
    globalMiddlewares: [
      BaseTranslateMiddleware,
      BaseAuthorityMiddleware,
      BaseLogMiddleware,
    ],
    // 模块加载顺序，默认为0，值越大越优先加载
    order: 10,
    // 短信验证码（统一身份 P2：后台/员工端短信登录共用，按场景分 key）
    sms: {
      // 验证码有效期（秒）
      codeTimeout: 300,
      // 同手机号同场景重发间隔（秒）
      resendInterval: 60,
      // 同手机号同场景每日发送上限
      dailyLimit: 10,
      // 单个验证码最大错误尝试次数
      maxAttempts: 5,
    },
    // app参数配置允许读取的key
    allowKeys: [],
    // jwt 生成解密token的
    jwt: {
      // 单点登录
      sso: false,
      // 注意： 最好重新修改，防止破解
      // 线上测试环境用环境变量 JWT_SECRET_BASE 覆盖，未设置时沿用下面的值
      secret:
        process.env.JWT_SECRET_BASE || '2b0b9091-5c1b-4002-a1cf-8b2921ef40ff',
      // token
      token: {
        // 2小时过期，需要用刷新token
        expire: 2 * 3600,
        // 15天内，如果没操作过就需要重新登录
        refreshExpire: 24 * 3600 * 15,
      },
    },
  } as ModuleConfig;
};

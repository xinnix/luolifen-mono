import { ModuleConfig } from '@cool-midway/core';
import { UserMiddleware } from './middleware/app';

/**
 * 模块配置
 */
export default () => {
  return {
    // 模块名称
    name: '用户模块',
    // 模块描述
    description: 'APP、小程序、公众号等用户',
    // 中间件，只对本模块有效
    middlewares: [],
    // 中间件，全局有效
    globalMiddlewares: [UserMiddleware],
    // 模块加载顺序，默认为0，值越大越优先加载
    order: 0,
    // 短信
    sms: {
      // 验证码有效期，单位秒
      timeout: 60 * 3,
    },
    // jwt
    jwt: {
      // token 过期时间，单位秒
      expire: 60 * 60 * 24,
      // 刷新token 过期时间，单位秒
      refreshExpire: 60 * 60 * 24 * 30,
      // jwt 秘钥
      // 线上测试环境用环境变量 JWT_SECRET_USER 覆盖，未设置时沿用下面的值
      secret:
        process.env.JWT_SECRET_USER || '59cdcd83-101e-4673-a174-8f2f6a8813d4x',
    },
    wx: {
      // 小程序
      mini: {
        appid: 'wx09a73131fb812d58', //罗丽芬认证小程序
        secret: '356fb84f262bb2bf1504f4d87ce1d0f9', //罗丽芬认证小程序
      },
      // 公众号正式版
      mp: {
        appid: 'wx9bbe29113d175916',
        secret: 'beb425c28d71ffa7ed04ff2a3c2c633c',
        token: 'helloworld',
      },
    },

    youzan: {
      client_id: '9b3c0abd1d9efd4116',
      client_secret: '390714addb6fa723bbfc978795766241',
      shop_id: 151528232,
    },
  } as ModuleConfig;
};

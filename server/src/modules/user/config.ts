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
    // 顾客端小程序和公众号的参数在数据库里（后台「插件管理」的 wx 插件），由 service/wx.ts 读取。
    // 下面这份只被 service/wxmp.ts 读取，而它没有任何调用方；密钥已清空，不再入库
    wx: {
      // 小程序
      mini: {
        appid: '',
        secret: '',
      },
      // 公众号正式版
      mp: {
        appid: '',
        secret: '',
        token: '',
      },
    },

    // 只被 service/youzan.ts 读取，而它唯一的调用点已注释掉；密钥已清空，不再入库
    youzan: {
      client_id: '',
      client_secret: '',
      shop_id: 151528232,
    },
  } as ModuleConfig;
};

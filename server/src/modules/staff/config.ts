import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    // 模块名称
    name: '员工模块',
    // 模块描述
    description: '员工模块',
    // 中间件，只对本模块有效
    middlewares: [],
    // 中间件，全局有效
    globalMiddlewares: [],
    // 模块加载顺序，默认为0，值越大越优先加载
    order: 0,
    // 短信
    sms: {
      // 验证码有效期，单位秒
      timeout: 60 * 3,
    },
    wx: {
      // 小程序
      mini: {
        appid: 'wx3d594b063b5e7f7f', //罗丽芬经销商助手
        secret: '1d1e4e0ffa51c6dac0fe49fd86af957b', //罗丽芬经销商助手
      },
      // 公众号正式版
      mp: {
        appid: 'wx9bbe29113d175916',
        secret: 'beb425c28d71ffa7ed04ff2a3c2c633c',
        token: 'helloworld',
      },
    },
    // jwt
    jwt: {
      // token 过期时间，单位秒
      expire: 60 * 60 * 24,
      // 刷新token 过期时间，单位秒
      refreshExpire: 60 * 60 * 24 * 30,
      // jwt 秘钥
      // 这里需要修改为员工模块的jwt秘钥
      // 线上测试环境用环境变量 JWT_SECRET_STAFF 覆盖，未设置时沿用下面的值
      secret: process.env.JWT_SECRET_STAFF || 'luolifen-staff-jwt-secret',
    },
  } as ModuleConfig;
};

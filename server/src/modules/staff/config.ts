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
        // 只从环境变量来，代码里不放密钥。本地放不入库的 .env（见 src/comm/load-env.ts）；
        // 测试环境和生产模式下缺失时后端拒绝启动，见 src/config/config.prod.ts
        appid: process.env.WX_STAFF_MINI_APPID || '',
        secret: process.env.WX_STAFF_MINI_SECRET || '',
      },
      // 公众号：全仓没有调用方，保留结构，值已清空
      mp: {
        appid: '',
        secret: '',
        token: '',
      },
      // 企业微信：员工端小程序在企微内登录用（wx.qy.login -> jscode2session）。
      // 缺失时不阻塞启动，只让企微登录不可用并返回明确错误；未配置时回退后台 conf_conf 已有企微应用配置
      work: {
        corpId: process.env.WX_WORK_CORP_ID || '',
        secret: process.env.WX_WORK_SECRET || '',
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

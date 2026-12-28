import { ModuleConfig } from '@cool-midway/core';

/** 环境变量布尔解析：1/true/yes/on 视为真 */
const envFlag = (raw: any): boolean =>
  ['1', 'true', 'yes', 'on'].includes(
    String(raw ?? '')
      .trim()
      .toLowerCase()
  );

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
    },
    // 集团企业微信自建应用配置（1+N 分层架构中的「1 个集团应用」，均可选，缺失不阻断启动；
    // 凭据逐字段 env 优先，缺省回落数据库 conf_conf 全局配置）
    qywx: {
      // 是否开启员工端首次登录 OAuth2 授权入口（默认关闭）；开启后 /app/staff/login/qywx
      // 的 QYWX_NOT_BOUND 失败体 data.oauthEnabled 为 true，员工端据此打开 mono 侧
      // /app/staff/login/qywx-oauth/start 完成授权绑定
      oauthEnabled: envFlag(process.env.STAFF_QYWX_OAUTH_ENABLED),
      // 集团企微应用凭据（可选，优先于全局配置表 conf_conf）
      corpId: process.env.WX_WORK_CORP_ID || '',
      secret: process.env.WX_WORK_SECRET || '',
      agentId: process.env.WX_WORK_AGENT_ID || '',
      // OAuth2 回调对外基址（可选；线上经 nginx /api/ 反代时须含 /api，如 https://yima.classmaster.cn/api）
      oauthPublicUrl: process.env.STAFF_OAUTH_PUBLIC_URL || '',
      // OAuth2 state 签名密钥（可选；缺省回落 module.staff.jwt.secret）
      oauthStateSecret: process.env.STAFF_OAUTH_STATE_SECRET || '',
      // 员工通知推送干跑开关（可选；仅显式设为 'true' 时拦截真实发送并返回 SENT）
      notifyDryRun: process.env.STAFF_WECOM_NOTIFY_DRY_RUN === 'true',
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

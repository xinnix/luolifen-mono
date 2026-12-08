import { CoolConfig } from '@cool-midway/core';
import { MidwayConfig } from '@midwayjs/core';
import { CoolCacheStore } from '@cool-midway/core';
import * as path from 'path';
import { envNumber } from '../comm/env';
import { pCachePath, pUploadPath } from '../comm/path';
import { availablePort } from '../comm/port';

export default {
  // 确保每个项目唯一，项目首次启动会自动生成
  keys: 'add5a84f-4d1e-44f2-8100-256f985a6189',
  koa: {
    port: availablePort(8082),
  },
  // 请求体解析大小限制（koa-bodyparser 配置）
  bodyParser: {
    formLimit: '10mb',
    jsonLimit: '10mb',
    textLimit: '10mb',
  },
  // 开启异步上下文管理
  asyncContextManager: {
    enable: true,
  },
  // 静态文件配置
  staticFile: {
    buffer: true,
    dirs: {
      default: {
        prefix: '/',
        dir: path.join(__dirname, '..', '..', 'public'),
      },
      static: {
        prefix: '/upload',
        dir: pUploadPath(),
      },
    },
  },
  // 文件上传
  upload: {
    fileSize: '200mb',
    whitelist: null,
  },
  // 缓存 可切换成其他缓存如：redis http://www.midwayjs.org/docs/extensions/caching
  cacheManager: {
    clients: {
      default: {
        store: CoolCacheStore,
        options: {
          path: pCachePath(),
          ttl: 0,
        },
      },
    },
  },
  cool: {
    // 已经插件化，本地文件上传查看 plugin/config.ts，其他云存储查看对应插件的使用
    file: {},
    // 是否开启多租户
    tenant: {
      // 是否开启多租户
      enable: false,
      // 需要过滤多租户的url, 支持通配符， 如/admin/**/* 表示admin模块下的所有接口都进行多租户过滤
      urls: [],
    },
    // 国际化配置
    i18n: {
      // 是否开启
      enable: false,
      // 语言
      languages: ['zh-cn', 'zh-tw', 'en'],
    },
    // crud配置
    crud: {
      // 插入模式，save不会校验字段(允许传入不存在的字段)，insert会校验字段
      upsert: 'save',
      // 软删除
      softDelete: true,
    },
    redis: {
      // 连接参数从环境变量来（server/.env 或外部注入），这里只留非敏感默认值；
      // 密码没有代码兜底，本地在 server/.env 里配置（见 .env.example）。
      host: process.env.REDIS_HOST || '127.0.0.1',
      // 显式端口/库号（含 0）生效；未设或空串回默认
      port: envNumber('REDIS_PORT', 6379),
      db: envNumber('REDIS_DB', 12),
      password: process.env.REDIS_PASSWORD ?? '',
    },
  } as CoolConfig,
} as MidwayConfig;

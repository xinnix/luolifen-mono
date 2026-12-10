import { CoolConfig } from '@cool-midway/core';
import { MidwayConfig } from '@midwayjs/core';
import { envNumber } from '../comm/env';
import { TenantSubscriber } from '../modules/base/db/tenant';

/**
 * 本地开发 npm run dev 读取的配置文件
 */
export default {
  // 本地端口默认 8082;同机并行会话(多 worktree 同时 dev)可用 SERVER_PORT 换端口
  koa: {
    port: envNumber('SERVER_PORT', 8082),
  },
  typeorm: {
    dataSource: {
      default: {
        type: 'mysql',
        // 连接参数从环境变量来（server/.env 或外部注入），这里只留非敏感默认值；
        // 密码没有代码兜底，缺了就是连不上，本地在 server/.env 里配置（见 .env.example）。
        // 已存在的环境变量优先于 .env 文件。
        host: process.env.MYSQL_HOST || '127.0.0.1',
        // 显式端口（含 0）生效；未设或空串回默认
        port: envNumber('MYSQL_PORT', 3306),
        username: process.env.MYSQL_USERNAME || 'root',
        password: process.env.MYSQL_PASSWORD ?? '',
        database: process.env.MYSQL_DATABASE || 'lily-dev',
        // 自动建表 注意：线上部署的时候不要使用，有可能导致数据丢失
        synchronize: true,
        // 打印日志
        logging: false,
        // 字符集
        charset: 'utf8mb4',
        // 是否开启缓存
        cache: true,
        // 实体路径
        entities: ['**/modules/*/entity'],
        // 订阅者
        subscribers: [TenantSubscriber],
      },
    },
  },
  cool: {
    // 实体与路径，跟生成代码、前端请求、swagger文档相关 注意：线上不建议开启，以免暴露敏感信息
    eps: true,
    // 是否自动导入模块数据库
    initDB: true,
    // 判断是否初始化的方式
    initJudge: 'db',
    // 是否自动导入模块菜单
    initMenu: true,
  } as CoolConfig,
} as MidwayConfig;

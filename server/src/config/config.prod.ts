import { CoolConfig } from '@cool-midway/core';
import { MidwayConfig } from '@midwayjs/core';
import { entities } from '../entities';
import { TenantSubscriber } from '../modules/base/db/tenant';

// 线上测试环境自检（APP_ENV=staging 时生效；生产不设 APP_ENV，行为不变）
// 测试库是生产库的副本，用户 id 相同。密钥若与生产相同，测试环境签发的 token 在生产上同样有效，
// 所以测试环境必须使用独立的 jwt 密钥，库名必须带 -staging 后缀。配置不对就直接拒绝启动。
const STAGING_JWT_SECRETS = [
  'JWT_SECRET_BASE',
  'JWT_SECRET_STAFF',
  'JWT_SECRET_USER',
];
const appEnv = process.env.APP_ENV || 'production';
const dbName = process.env.MYSQL_DATABASE || '';
const isStagingDb = /-staging$/.test(dbName);
if (appEnv === 'staging') {
  if (!isStagingDb) {
    throw new Error(
      `[env] 测试环境的库名必须以 -staging 结尾，当前是「${dbName}」`
    );
  }
  const missing = STAGING_JWT_SECRETS.filter(key => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `[env] 测试环境必须使用独立的 jwt 密钥，缺少环境变量：${missing.join(
        '、'
      )}`
    );
  }
} else if (appEnv !== 'production') {
  throw new Error(`[env] 无法识别的 APP_ENV「${appEnv}」`);
} else if (isStagingDb) {
  throw new Error('[env] 库名以 -staging 结尾，但没有设置 APP_ENV=staging');
}

/**
 * 本地开发 npm run prod 读取的配置文件
 */
export default {
  // 打开控制台日志输出：midway 默认在非 local/test/unittest 环境下禁用 console 输出，
  // 只写日志文件，导致 docker logs 里看不到报错（错误堆栈仅落在 logs/cool-admin/common-error.log）
  midwayLogger: {
    default: {
      transports: {
        console: {
          level: 'info',
        },
      },
    },
  },
  typeorm: {
    dataSource: {
      default: {
        type: 'mysql',
        host: process.env.MYSQL_HOST,
        port: process.env.MYSQL_PORT,
        username: process.env.MYSQL_USERNAME,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE,
        // 自动建表 注意：线上部署的时候不要使用，有可能导致数据丢失
        synchronize: false,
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
    eps: false,
    // 是否自动导入模块数据库
    initDB: false,
    // 判断是否初始化的方式
    initJudge: 'db',
    // 是否自动导入模块菜单
    initMenu: false,
    redis: {
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: process.env.REDIS_PORT || 6379,
      db: process.env.REDIS_DB || 1,
      password: process.env.REDIS_PASSWORD || '',
    },
  } as CoolConfig,
} as unknown as MidwayConfig;

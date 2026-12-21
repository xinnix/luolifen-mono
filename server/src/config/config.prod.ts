import { CoolConfig } from '@cool-midway/core';
import { MidwayConfig } from '@midwayjs/core';
import { envNumber } from '../comm/env';
import { entities } from '../entities';
import { TenantSubscriber } from '../modules/base/db/tenant';

// 线上环境自检（NODE_ENV=production 时生效，也就是测试环境和生产；本地开发不读这份配置）。配置不对就直接拒绝启动。
// 1. 员工端小程序的 appid/secret 只从环境变量来（代码里不再有），两种环境都必须给，否则员工端登录全挂。
// 2. 测试库是生产库的副本，用户 id 相同。密钥若与生产相同，测试环境签发的 token 在生产上同样有效，
//    所以测试环境（APP_ENV=staging）必须使用独立的 jwt 密钥。库名不强制后缀（2026-12-03 放宽：
//    部署机是专用测试机，库名由部署时自定，只留警告日志便于排查连错库）。
const STAGING_JWT_SECRETS = [
  'JWT_SECRET_BASE',
  'JWT_SECRET_STAFF',
  'JWT_SECRET_USER',
];
// 3. 企业微信登录配置 WX_WORK_CORP_ID / WX_WORK_SECRET 为可选（2026-12-21）：
//    缺失时不拒绝启动，仅员工端企业微信登录不可用（回退后台 conf_conf 企微配置；均无则接口返回明确错误）。
const STAFF_MINI_ENV = ['WX_STAFF_MINI_APPID', 'WX_STAFF_MINI_SECRET'];
const missingEnv = (keys: string[]) => keys.filter(key => !process.env[key]);

const appEnv = process.env.APP_ENV || 'production';
const dbName = process.env.MYSQL_DATABASE || '';
const isStagingDb = /-staging$/.test(dbName);

const missingStaffMini = missingEnv(STAFF_MINI_ENV);
if (missingStaffMini.length > 0) {
  throw new Error(
    `[env] 缺少员工端小程序的配置，缺少环境变量：${missingStaffMini.join('、')}`
  );
}

if (appEnv === 'staging') {
  if (!isStagingDb) {
    // 不再拒绝启动（2026-12-03）：只留线索，防将来连错库时无从查起
    console.warn(
      `[env] 提示：测试环境库名「${dbName}」不带 -staging 后缀，请确认连的是测试库`
    );
  }
  const missing = missingEnv(STAGING_JWT_SECRETS);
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
  // 容器化部署（staging/生产）固定监听 8001：Dockerfile EXPOSE、compose 端口映射
  // （如 staging 8011→8001）与 nginx 上游 server:8001 都按这个值接线。
  // 本地开发的端口在 config.default.ts（现 8082），不要跟随它变。
  koa: {
    port: 8001,
  },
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
        port: envNumber('MYSQL_PORT', 3306),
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
        // MySQL8 默认认证插件 caching_sha2_password:非 TLS 连接的首次完整握手
        // 需要向服务器检索 RSA 公钥,mysql2 默认禁用(防中间人窃密),否则镜像
        // 启动即报 PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED 退出。容器/内网直连场景
        // 放开此限制;若数据库侧已改用 mysql_native_password 或启用 TLS,此项不生效
        allowPublicKeyRetrieval: true,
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
      // 显式端口/库号（含 0）生效；未设或空串回默认
      port: envNumber('REDIS_PORT', 6379),
      db: envNumber('REDIS_DB', 1),
      password: process.env.REDIS_PASSWORD ?? '',
    },
  } as CoolConfig,
} as unknown as MidwayConfig;

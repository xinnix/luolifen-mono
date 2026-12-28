/**
 * 运行环境标识
 *
 * NODE_ENV 只有 local / production 两种，决定加载哪份 midway 配置。
 * 线上测试环境和生产共用 config.prod.ts，靠 APP_ENV 区分：
 * - production：生产（NODE_ENV=production 且未设置 APP_ENV）
 * - staging：线上测试环境，与生产同镜像，只是环境变量不同
 * - 其它：本地开发，原样返回 NODE_ENV
 */
/**
 * 解析当前运行环境标识
 *
 * 每次调用都读取 process.env，便于单测切换环境；
 * APP_ENV 缺失或无法识别时不会落到 production（除非 NODE_ENV=production 的既有口径）。
 */
export function resolveAppEnv(env: NodeJS.ProcessEnv = process.env): string {
  const nodeEnv = env.NODE_ENV || 'local';
  return env.APP_ENV || (nodeEnv === 'production' ? 'production' : nodeEnv);
}

export const APP_ENV = resolveAppEnv();

/**
 * 是否线上测试环境
 *
 * 测试库是生产库的副本，凡是会触达真人、动钱、把数据带出系统的出口，
 * 在这里都要拦下来，只留日志。
 */
export const isStaging = () => resolveAppEnv() === 'staging';

/**
 * 是否生产环境
 *
 * 仅 APP_ENV（按项目既有口径解析后）严格等于 production 才为 true；
 * 其它环境值（staging / dev / test / unittest 等）以及缺失、无法识别的情况一律返回 false（fail-closed）。
 */
export const isProduction = () => resolveAppEnv() === 'production';

/**
 * 读取数值型环境变量（端口、Redis 库号等）
 *
 * 未设或空串回默认值；显式 0 合法（如 REDIS_DB=0）；
 * 设了但不是合法数字直接抛错——NaN 流进连接配置只会得到难懂的底层报错。
 */
export function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const v = Number(raw);
  if (!Number.isFinite(v)) {
    throw new Error(`[env] 环境变量 ${name}=${raw} 不是合法数字`);
  }
  return v;
}

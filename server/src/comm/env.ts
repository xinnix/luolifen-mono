/**
 * 运行环境标识
 *
 * NODE_ENV 只有 local / production 两种，决定加载哪份 midway 配置。
 * 线上测试环境和生产共用 config.prod.ts，靠 APP_ENV 区分：
 * - production：生产（NODE_ENV=production 且未设置 APP_ENV）
 * - staging：线上测试环境，与生产同镜像，只是环境变量不同
 * - 其它：本地开发，原样返回 NODE_ENV
 */
const nodeEnv = process.env.NODE_ENV || 'local';

export const APP_ENV =
  process.env.APP_ENV || (nodeEnv === 'production' ? 'production' : nodeEnv);

/**
 * 是否线上测试环境
 *
 * 测试库是生产库的副本，凡是会触达真人、动钱、把数据带出系统的出口，
 * 在这里都要拦下来，只留日志。
 */
export const isStaging = () => APP_ENV === 'staging';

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

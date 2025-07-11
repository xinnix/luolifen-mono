import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    name: '数据面板',
    description: '数据面板汇总统计模块，提供各种业务数据的定时汇总和查询服务',
    // 模块加载顺序，默认为0，值越大越优先加载
    order: 0,
    // 模块配置
    config: {
      // 数据汇总配置
      dataAggregation: {
        // 是否启用定时任务
        enableSchedule: true,
        // 默认汇总时间（每日凌晨1点）
        defaultScheduleTime: '0 1 * * *',
        // 数据保留天数
        dataRetentionDays: 365
      },
      // 预警配置
      alertConfig: {
        // 预警检查频率（每6小时）
        checkInterval: '0 */6 * * *',
        // 预警级别配置
        levels: {
          urgent: { score: 80, color: '#ff4d4f' },
          high: { score: 60, color: '#ff7a45' },
          normal: { score: 40, color: '#faad14' }
        }
      }
    }
  } as ModuleConfig;
};

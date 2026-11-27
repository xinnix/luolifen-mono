import { ModuleConfig } from '@cool-midway/core';

/**
 * 模块配置
 */
export default () => {
  return {
    // 模块名称
    name: '订单模块',
    // 模块描述
    description: '用于处理积分兑换产品的订单',
    // 中间件，只对本模块有效
    middlewares: [],
    // 全局中间件
    globalMiddlewares: [],
    pay: {
      notify_url:
        process.env.NODE_ENV === 'production'
          ? 'https://ksdp53dg-8009.asse.devtunnels.ms/app/order/pay/wxNotify'
          : 'http://localhost:7001/app/order/pay/wxNotify',
      refund_url:
        process.env.NODE_ENV === 'production'
          ? 'https://ksdp53dg-8009.asse.devtunnels.ms/app/order/pay/wxRefundNotify'
          : 'http://localhost:7001/app/order/pay/wxRefundNotify',
      wxPayPublicId: '1600000109',
    },
    // 模块加载顺序，默认为0，值越大越优先加载
    order: 0,
  } as ModuleConfig;
};

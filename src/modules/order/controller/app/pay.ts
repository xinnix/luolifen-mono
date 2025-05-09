// import { Post, Inject, Body } from '@midwayjs/core';
// import {
//   BaseController,
//   CoolController,
//   CoolTag,
//   CoolUrlTag,
//   TagTypes,
// } from '@cool-midway/core';
// import { OrderPayService } from '../../service/pay';

// @CoolController()
// @CoolUrlTag()
// export class OrderPayController extends BaseController {
//   @Inject()
//   orderPayService: OrderPayService;
//   /**
//    * 小程序支付支付
//    */
//   @Post('/wxMiniPay')
//   async wxMiniPay(@Body('orderId') orderId: number) {
//     return this.ok(await this.orderPayService.wxMiniPay(orderId));
//   }

//   /**
//    * 微信支付通知回调
//    */
//   @CoolTag(TagTypes.IGNORE_TOKEN)
//   @Post('/wxNotify')
//   async wxNotify(@Body() body) {
//     console.log('body', body);
//     await this.orderPayService.wxNotify(body);
//     return this.ok();
//   }

//   /**
//    * 微信退款通知回调
//    */
//   @CoolTag(TagTypes.IGNORE_TOKEN)
//   @Post('/wxRefundNotify')
//   async wxRefundNotify(@Body() body) {
//     console.log('body', body);
//     await this.orderPayService.wxRefundNotify(body);
//     return this.ok();
//   }
// }

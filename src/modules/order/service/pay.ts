// import { Config, Inject, Provide } from '@midwayjs/core';
// import { BaseService, CoolCommException } from '@cool-midway/core';
// import { InjectEntityModel } from '@midwayjs/typeorm';
// import { Repository } from 'typeorm';
// import { UserInfoEntity } from '../../user/entity/info';
// import { OrderOrderEntity } from '../entity/order';
// import { UserWxEntity } from '../../user/entity/wx';
// import { UserInfoService } from '../../user/service/info';
// import { BrandConfEntity } from '../../brand/entity/conf';
// import * as fs from 'node:fs';
// import request from 'superagent';
// import path = require('path');
// const WxPay = require('@xinnix/wechatpay-node-v3');
// /* 描述
//  */
// @Provide()
// export class OrderPayService extends BaseService {
//   @InjectEntityModel(OrderOrderEntity)
//   orderOrderEntity: Repository<OrderOrderEntity>;
//   @InjectEntityModel(UserInfoEntity)
//   userInfoEntity: Repository<UserInfoEntity>;

//   @InjectEntityModel(BrandConfEntity)
//   brandConfEntity: Repository<BrandConfEntity>;
//   @InjectEntityModel(UserWxEntity)
//   userWxEntity: Repository<UserWxEntity>;
//   @Inject()
//   userInfoService: UserInfoService;

//   @Config('order.pay')
//   wxpayConfig;

//   @Inject()
//   ctx;

//   // todo 需要进一步优化，需要通过 appid 找到商户的证书

//   async initWxPay(appid) {
//     // 需要通过 appid 找到品牌的配置
//     const brandConf = await this.brandConfEntity.findOneBy({ appid });
//     const privateKey = fs.readFileSync(
//       path.resolve(__dirname, 'modules/order/certificate/apiclient_key.pem')
//     );
//     const publicKey = fs.readFileSync(
//       path.resolve(__dirname, 'modules/order/certificate/apiclient_cert.pem')
//     );
//     const client = new WxPay({
//       appid: appid,
//       mchid: brandConf.mchid,
//       privateKey: privateKey,
//       publicKey: publicKey,
//       key: brandConf.apiV3Key,
//       wxPayPublicKey: fs.readFileSync(
//         path.resolve(__dirname, 'modules/order/certificate/pub_key.pem')
//       ),
//       wxPayPublicId: this.wxpayConfig.wxPayPublicId,
//     });
//     return client;
//   }

//   /**
//    * 微信小程序支付
//    * @param orderId
//    */
//   async wxMiniPay(orderId) {
//     const order = await this.orderOrderEntity.findOne({
//       where: { id: orderId },
//     });
//     // if (!order.orderNum) order.orderNum = this.wxPay.createOrderNum();
//     // order.save();
//     // const userId = this.ctx.user.id;
//     const user = await this.userInfoService.person(order.userId);
//     const wxInfo = await this.userWxEntity.findOneBy({
//       unionid: user.unionid,
//       appid: order.appid,
//     });
//     const params = {
//       description: order.name,
//       out_trade_no: order?.orderNum,
//       notify_url: this.wxpayConfig.notify_url,
//       amount: {
//         total: order.costCash,
//       },
//       payer: {
//         openid: wxInfo.openid,
//       },
//     };
//     const wxPay = await this.initWxPay(order.appid);
//     const result = await wxPay.transactions_jsapi(params);
//     return result;
//   }

//   async wxRefund(orderId: number, refund_fee?: number) {
//     const order = await this.orderOrderEntity.findOneBy({ id: orderId });
//     const wxPay = await this.initWxPay(order.appid);
//     const result = await wxPay.refunds({
//       out_trade_no: order.orderNum,
//       out_refund_no: `refund-${order.orderNum}`,
//       notify_url: this.wxpayConfig.refund_url, // 退款回调地址
//       amount: {
//         refund: refund_fee || order.costCash,
//         total: order.costCash,
//         currency: 'CNY',
//       },
//     });
//     if (result.data.status == 'PROCESSING') {
//       // throw new CoolCommException(result.message);
//     } else if (result.data.status == 'SUCCESS') {
//       // 发送退款成功事件
//       this.coolEventManager.emit('refundSuccess', {
//         orderNum: order.orderNum,
//         refund_fee: refund_fee || order.costCash,
//       });
//     } else {
//       throw new CoolCommException(result.status + '');
//     }
//   }

//   /**
//    * 微信支付回调通知
//    */
//   async wxNotify(body: any) {
//     const { ciphertext, associated_data, nonce } = body.resource;
//     const data: any = this.wxPay
//       .getInstance()
//       .decipher_gcm(ciphertext, associated_data, nonce);
//     const check = await this.wxPay.signVerify(this.ctx);
//     // 验签通过，处理业务逻辑
//     if (check && data.trade_state == 'SUCCESS') {
//       await this.paySuccess(data.out_trade_no);
//     } else {
//       throw new CoolCommException('支付失败');
//     }
//     return 'success';
//   }

//   /**
//    * 微信支付回调通知
//    */
//   async wxRefundNotify(body: any) {
//     const { ciphertext, associated_data, nonce } = body.resource;
//     const data: any = this.wxPay
//       .getInstance()
//       .decipher_gcm(ciphertext, associated_data, nonce);
//     const check = await this.wxPay.signVerify(this.ctx);
//     // 验签通过，处理业务逻辑
//     if (check && data.refund_status == 'SUCCESS') {
//       this.coolEventManager.emit('refundSuccess', {
//         orderNum: data.out_trade_no,
//         refund_fee: data.amount.refund,
//       });
//     } else {
//       throw new CoolCommException('支付失败');
//     }
//     return 'success';
//   }
//   /**
//    * 支付成功
//    * @param orderNum
//    */
//   async paySuccess(orderNum: string) {
//     // 判断订单是否已支付
//     if ((await this.orderInfoEntity.findOneBy({ orderNum }))?.status == 1) {
//       return;
//     }
//     await this.orderInfoEntity.update(
//       { orderNum },
//       { status: 1, payTime: new Date() }
//     );
//     this.coolEventManager.emit('orderPayed', { orderNum });
//   }
//   async partnerJsapiPay(options) {
//     try {
//       const params = {
//         sp_appid: this.wxpayConfig.appid,
//         sp_mchid: this.wxpayConfig.mchid,
//         ...options,
//       };
//       const nonce_str = Math.random().toString(36).substr(2, 15), // 随机字符串
//         timestamp = parseInt(+new Date() / 1000 + '').toString(), // 时间戳 秒
//         url = '/v3/pay/partner/transactions/jsapi';

//       const signature = this.wxPay
//         .getInstance()
//         .getSignature('POST', nonce_str, timestamp, url, params);

//       const authorization = this.wxPay
//         .getInstance()
//         .getAuthorization(nonce_str, timestamp, signature);

//       const result = await request
//         .post('https://api.mch.weixin.qq.com' + url)
//         .send(params)
//         .set({
//           Accept: 'application/json',
//           'Content-Type': 'application/json',
//           'User-Agent':
//             'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0.4280.88 Safari/537.36',
//           Authorization: authorization,
//         });
//       if (result.status === 200 && result.body.prepay_id) {
//         const data = {
//           appId: this.wxpayConfig.appid,
//           timeStamp: timestamp,
//           nonceStr: nonce_str,
//           package: `prepay_id=${result.body.prepay_id}`,
//           signType: 'RSA',
//           paySign: '',
//         };
//         const str = [
//           data.appId,
//           data.timeStamp,
//           data.nonceStr,
//           data.package,
//           '',
//         ].join('\n');
//         data.paySign = this.wxPay.getInstance().sha256WithRsa(str);
//         return data;
//       }
//     } catch (error) {
//       const err = JSON.parse(JSON.stringify(error));
//       return {
//         status: err.status as number,
//         errRaw: err,
//         error: err?.response?.text,
//       };
//     }
//   }
// }

import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { OrderOrderEntity } from '../entity/order';
import { OrderGoodsEntity } from '../entity/goods';
import { GoodsGoodsEntity } from '../../goods/entity/goods';
import { UserAccountService } from '../../user/service/account';
import { BrandConfEntity } from '../../brand/entity/conf';
import { UserAccountRecordEntity } from '../../user/entity/accountRecord';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserInfoEntity } from '../../user/entity/info';
const QRCode = require('qrcode');
/**
 * 订单
 */
@Provide()
export class OrderOrderService extends BaseService {
  @InjectEntityModel(OrderOrderEntity)
  orderOrderEntity: Repository<OrderOrderEntity>;
  @InjectEntityModel(OrderGoodsEntity)
  orderGoodsEntity: Repository<OrderGoodsEntity>;
  @InjectEntityModel(GoodsGoodsEntity)
  goodsGoodsEntity: Repository<GoodsGoodsEntity>;
  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;
  @InjectEntityModel(UserAccountRecordEntity)
  userAccountRecordEntity: Repository<UserAccountRecordEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @Inject()
  userAccountService: UserAccountService;
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;
  async unExchangeOrderCount(userId: number, brandId: number) {
    return this.orderOrderEntity.count({
      where: {
        userId,
        brandId,
        status: 1,
      },
    });
  }
  async submitOrder(
    userId: number,
    appId: string,
    goodsInfo: any[],
    payType: number,
    pickupType: number,
    dealerId: number,
    receiveAddress: string,
    receiveContact: string,
    receivePhone: string
  ) {
    try {
      // 通过 appid 找到品牌
      const brandConf = await this.brandConfEntity.findOne({
        where: {
          appId,
        },
      });
      const dealer = await this.dealerDealerEntity.findOne({
        where: {
          id: dealerId,
        },
      });
      const order = new OrderOrderEntity();
      order.userId = userId;
      order.appId = appId;
      order.brandId = brandConf.brandId;
      order.pickupType = pickupType;
      order.orderNum = `O${Date.now()}`;
      order.name = goodsInfo[0].name;
      order.description =
        goodsInfo[0].name + '等' + goodsInfo.length + '件商品';
      order.goodsType = goodsInfo[0].type;
      order.payType = payType;
      order.dealerId = dealerId;
      order.dealerName = dealer.name;
      order.goodsInfo = [];
      if (pickupType === 0) {
        order.address = dealer.address;
        order.contact = dealer.contact;
        order.phone = dealer.phone;
      } else {
        order.address = receiveAddress;
        order.contact = receiveContact;
        order.phone = receivePhone;
      }
      order.verifyCode = `V${Date.now()}`;
      order.qrCode = await QRCode.toDataURL(order.verifyCode);
      order.status = 0; // 未支付
      await this.orderOrderEntity.save(order);

      let totalPoints = 0;
      let totalCash = 0;

      //找到商品信息
      for (const item of goodsInfo) {
        const goods = await this.goodsGoodsEntity.findOne({
          where: {
            id: item.id,
          },
        });

        // 创建订单商品
        const orderGoods = new OrderGoodsEntity();
        orderGoods.orderId = order.id;
        orderGoods.goodsId = goods.id;
        orderGoods.goodsName = goods.name;
        orderGoods.goodsCount = item.count;
        orderGoods.goodsPrice = goods.price;
        orderGoods.goodsTotalPrice = goods.price * item.count;
        orderGoods.goodsImage = goods.squarePic;
        orderGoods.goodsDescription = goods.description;
        orderGoods.goodsSnapshot = JSON.stringify(goods);
        await this.orderGoodsEntity.save(orderGoods);
        totalPoints += goods.costPoints * item.count;
        totalCash += goods.price * item.count;
        order.goodsInfo.push({
          id: goods.id,
          name: goods.name,
          image: goods.squarePic,
          type: goods.type,
          count: item.count,
          costPoints: goods.costPoints * item.count,
          price: goods.price,
        });
      }

      // 判断支付方式
      if (payType === 0) {
        order.points = totalPoints;
        order.cash = 0;
        order.price = totalCash;
        order.discount = totalCash;
        try {
          // 扣减用户积分
          await this.userAccountService.updateUserPoints({
            userId,
            brandId: brandConf.brandId,
            points: -totalPoints,
          });
          //增加积分变动记录
          this.coolEventManager.emit('useraccount.record.create', {
            userId,
            appId,
            points: -totalPoints,
            source: 'EXCHANGE_GIFT',
            description: order.name,
            status: 1,
            orderId: order.id,
          });
          // 积分支付
          order.status = 1; // 已支付
          await this.orderOrderEntity.save(order);
        } catch (error) {
          throw new CoolCommException(error.message);
        }
      } else {
        // 现金支付
      }
      return order;
    } catch (error) {
      throw new CoolCommException(error.message);
    }
  }
  async verifyOrder(ids: number[], userId: number) {
    try {
      const user = await this.userInfoEntity.findOne({
        where: {
          id: userId,
        },
      });
      await this.orderOrderEntity.update(ids, {
        status: 3,
        verifyTime: new Date(),
        verifyUserId: userId,
        verifyUserName: user.nickName,
      });
      return true;
    } catch (error) {
      throw new CoolCommException(error.message);
    }
  }
}

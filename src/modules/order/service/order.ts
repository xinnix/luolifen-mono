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
    goodsInfo: any[],
    payType: number,
    pickupType: string,
    receiveAddress?: string,
    receiveContact?: string,
    receivePhone?: string,
    dealerId?: number,
    dealerName?: string
  ) {
    try {
      const order = new OrderOrderEntity();
      order.userId = userId;
      order.pickupType = pickupType;
      order.orderNum = `O${Date.now()}`;
      order.name = goodsInfo[0].name;
      order.description =
        goodsInfo[0].name + '等' + goodsInfo.length + '件商品';
      order.goodsType = goodsInfo[0].type;
      order.payType = payType;
      order.dealerId = dealerId;
      order.dealerName = dealerName;
      order.goodsInfo = [];
      order.address = receiveAddress;
      order.contact = receiveContact;
      order.phone = receivePhone;
      order.verifyCode = `V${Date.now()}`;
      order.qrCode = await QRCode.toDataURL(order.verifyCode);
      order.status = 0; // 未支付
      await this.orderOrderEntity.save(order);

      let totalPoints = 0;
      let totalCash = 0;
      // 按品牌分组累计应扣积分（每个品牌从对应品牌账户扣减）
      const brandPointsMap = new Map<number, number>();
      let firstBrandId: number = null;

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
        brandPointsMap.set(
          goods.brandId,
          (brandPointsMap.get(goods.brandId) || 0) +
            goods.costPoints * item.count
        );
        if (firstBrandId === null) firstBrandId = goods.brandId;
        order.goodsInfo.push({
          id: goods.id,
          name: goods.name,
          image: goods.squarePic,
          type: goods.type,
          count: item.count,
          costPoints: goods.costPoints,
          totalPoints: goods.costPoints * item.count,
          price: goods.price,
          brandId: goods.brandId,
        });
      }
      // 订单归属品牌（单品牌取该品牌；跨品牌取首件品牌作记录）
      order.brandId = firstBrandId;

      // 判断支付方式
      if (payType === 0) {
        order.points = totalPoints;
        order.cash = 0;
        order.price = totalCash;
        order.discount = totalCash;
        try {
          // 按品牌分组扣减对应用户的品牌积分账户
          for (const [brandId, brandPoints] of brandPointsMap) {
            await this.userAccountService.updateUserPointsLocal({
              userId,
              points: -brandPoints,
              detail: {
                brandId,
                orderNum: order.orderNum,
                source: 'EXCHANGE_GIFT',
                description: order.name,
              },
            });
          }
          // 积分支付
          order.status = 1; // 已支付
          await this.orderOrderEntity.save(order);
          // 更新礼品库存
          for (const item of order.goodsInfo) {
            this.coolEventManager.emit('goods.stock.decrease', {
              goodsId: item.id,
              quantity: item.count,
              reason: '积分兑换, orderNum' + order.orderNum,
            });
          }
        } catch (error) {
          throw new CoolCommException(error.message);
        }
      } else {
        // 现金支付：保存订单品牌归属后保持待支付
        await this.orderOrderEntity.save(order);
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

import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { Equal, Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { UserAccountEntity } from '../entity/account';
import { UserAccountRecordEntity } from '../entity/accountRecord';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import { ProductPointEntity } from '../../product/entity/point';
import { BrandConfEntity } from '../../brand/entity/conf';
import { UserWxEntity } from '../entity/wx';
import { UserInfoEntity } from '../entity/info';
import { ItemCodeBatchService } from '../../itemcode/service/batch';
/**
 * 地址
 */
@Provide()
export class UserAccountService extends BaseService {
  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;
  @InjectEntityModel(UserAccountRecordEntity)
  userAccountRecordEntity: Repository<UserAccountRecordEntity>;
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;
  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;
  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;
  @InjectEntityModel(BrandConfEntity)
  brandConfEntity: Repository<BrandConfEntity>;
  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;
  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  ctx;

  async getAccountInfoByUserId(userId: number, appId: string) {
    const res = await this.userAccountEntity.findOneBy({
      userId: userId,
      appId: appId,
    });
    const brand = await this.brandConfEntity.findOneBy({
      appId: appId,
    });
    const user = await this.userInfoEntity.findOneBy({
      id: userId,
    });
    const userWx = await this.userWxEntity.findOneBy({
      unionid: user.unionid,
      appId: appId,
    });
    if (!res) {
      return await this.userAccountEntity.save({
        userId,
        appId,
        brandId: brand.id,
        userWxId: userWx.id,
        phone: userWx.phone,
        currentPoints: 10000, // 临时改成初始积分
        totalPoints: 10000, // 临时改成初始积分
      });
    } else {
      return res;
    }
  }

  async updateUserPoints({
    userId,
    appId,
    points,
  }: {
    userId: number;
    appId: string;
    points: number;
  }) {
    const account = await this.getAccountInfoByUserId(userId, appId);
    account.currentPoints += points;
    if (account.currentPoints < 0) {
      throw new CoolCommException('积分不足');
    }
    if (points > 0) {
      account.totalPoints += points;
      this.coolEventManager.emit('msg.create', {
        userId,
        appId,
        type: 'ADD_POINT',
        value: points,
      });
    }
    await this.userAccountEntity.save(account);
  }

  async addUserPointsByCode(
    userId: number,
    appId: string,
    EncryptedCode: string
  ) {
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
    // 先判断code是否存在切是否已经售卖
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    } else if (itemCode.isSold) {
      throw new CoolCommException('该产品积分已被领取');
    }
    // 判断当前code是否在门店
    if (!itemCode.isInStore) {
      // 生成窜货预警
      this.coolEventManager.emit('warning.create', {
        dealerId: itemCode.currentDealerId,
        warningType: 'CROSS_AREA',
        remark: `产品：${code}，在门店外售卖`,
      });
    }
    // 找到code背后的产品
    const productPoint = await this.productPointEntity.findOneBy({
      productId: itemCode.productId,
    });
    const product = await this.productProductEntity.findOneBy({
      id: productPoint.productId,
    });
    if (!productPoint) {
      throw new CoolCommException('该产品无积分');
    }
    //找到用户看看是否有归属的门店,没有就赋予扫码产品的门店
    const user = await this.userInfoEntity.findOneBy({
      id: userId,
    });
    const userWx = await this.userWxEntity.findOneBy({
      unionid: user.unionid,
      appId: appId,
    });
    if (!userWx) {
      throw new CoolCommException('用户不存在');
    }
    if (!userWx.dealerId) {
      userWx.dealerId = itemCode.currentDealerId;
      userWx.dealerName = itemCode.currentDealerName;
      await this.userWxEntity.save(userWx);
    }

    // 实际加积分
    await this.updateUserPoints({
      userId,
      appId,
      points: productPoint.point,
    });

    // 创建积分记录
    this.coolEventManager.emit('useraccount.record.create', {
      userId,
      appId,
      points: productPoint.point,
      source: 'BUY_PRODUCT',
      description: product.name,
      code: code,
      status: 1,
    });

    //找到与之相关的销售积分记录
    const salerPoints = await this.userAccountRecordEntity.find({
      where: {
        code: code,
        source: 'SALE_RECOMMEND',
        status: 0,
      },
      order: {
        id: 'DESC',
      },
    });
    if (salerPoints.length > 0) {
      const salerPoint = salerPoints[0];
      // 将最近的销售积分记录增加积分并设置为已到账
      await this.updateUserPoints({
        userId: salerPoint.userId,
        appId,
        points: salerPoint.points,
      });
      salerPoint.status = 1; // 已到账
      await this.userAccountRecordEntity.save(salerPoint);
      // 将其余销售积分记录设置为已过期
      await this.userAccountRecordEntity.update(
        {
          code: code,
          source: 'SALE_RECOMMEND',
          status: 0,
        },
        {
          status: 2,
        }
      );
      itemCode.recommenderId = salerPoint.userId; // 设置推荐人ID
    }
    itemCode.soldTime = new Date();
    itemCode.isSold = 1; // 已售卖
    itemCode.buyerId = userId; // 设置购买人ID

    await this.itemCodeCodeEntity.save(itemCode);
    return {
      code: itemCode.codeValue,
      points: productPoint.point,
    };
  }

  async addSalerPointsByCode(
    userId: number,
    appId: string,
    EncryptedCode: string
  ) {
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
    // 先判断code是否存在切是否已经售卖
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    } else if (itemCode.isSold) {
      throw new CoolCommException('该产品已售出，积分已被领取');
    }
    // 判断当前code是否在门店
    if (!itemCode.isInStore) {
      // 生成窜货预警
      this.coolEventManager.emit('warning.create', {
        dealerId: itemCode.currentDealerId,
        warningType: 'CROSS_AREA',
        remark: `产品：${code}，在门店外售卖`,
      });
    }
    // 找到code背后的产品
    const productPoint = await this.productPointEntity.findOneBy({
      productId: itemCode.productId,
    });
    const product = await this.productProductEntity.findOneBy({
      id: productPoint.productId,
    });
    if (!productPoint) {
      throw new CoolCommException('该产品无积分');
    }
    // 生成一条未到账的积分记录
    this.coolEventManager.emit('useraccount.record.create', {
      userId,
      appId,
      points: productPoint.salePoint,
      source: 'SALE_RECOMMEND',
      description: '推荐购买' + product.name,
      code: code,
      status: 0,
    });
    return {
      code: itemCode.codeValue,
      points: productPoint.salePoint,
    };
  }
}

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
import { YouzanService } from './youzan';
import { UserYzEntity } from '../entity/yz';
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

  @InjectEntityModel(UserYzEntity)
  userYzEntity: Repository<UserYzEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;
  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  youzanService: YouzanService;

  @Inject()
  ctx;

  async getAccountInfoByUserId(userId: number) {
    const res = await this.userAccountEntity.findOneBy({
      userId: userId,
    });
    const user = await this.userInfoEntity.findOneBy({
      id: userId,
    });
    if (!res) {
      return await this.userAccountEntity.save({
        userId,
        phone: user.phone,
        currentPoints: 0, // 临时改成初始积分
        totalPoints: 0, // 临时改成初始积分
      });
    } else {
      return res;
    }
  }

  async updateUserPointsInYz({
    userId,
    brandId,
    points,
    detail,
  }: {
    userId: number;
    brandId: number;
    points: number;
    detail?: any;
  }) {
    const userInfo = await this.userInfoEntity.findOneBy({
      id: userId,
    });
    if (!userInfo) {
      throw new CoolCommException('用户不存在');
    }

    //找到 品牌配置
    const brandConf = await this.brandConfEntity.findOneBy({
      brandId: brandId,
    });
    if (!brandConf) {
      throw new CoolCommException('品牌配置不存在');
    }

    const userAccountRecord = new UserAccountRecordEntity();
    userAccountRecord.userId = userId;
    userAccountRecord.phone = userInfo.phone;
    userAccountRecord.points = points;
    userAccountRecord.createTime = new Date();
    userAccountRecord.code = detail.code || '';
    userAccountRecord.source = detail.source || '';
    userAccountRecord.description = detail.description || '';
    await userAccountRecord.save();

    let userYz = await this.userYzEntity.findOneBy({
      userId,
      brandId,
    });

    try {
      if (!userYz) {
        let openid = '';
        const yzUser = await this.youzanService.getCustomerDetailByMobile(
          userInfo.phone,
          brandConf.youzanKdtId
        );

        if (!yzUser) {
          //创建有赞客户
          const yzCustomer = await this.youzanService.createYzCustomer(
            userInfo.phone,
            brandConf.youzanKdtId
          );
          await this.youzanService.createYzCustomerMember(
            yzCustomer.yz_open_id,
            brandConf.youzanKdtId
          );

          openid = yzCustomer.yz_open_id;
        } else {
          openid = yzUser.yz_open_id;
          if (!yzUser.is_level_member) {
            await this.youzanService.createYzCustomerMember(
              yzUser.yz_open_id,
              brandConf.youzanKdtId
            );
          }
        }
        userYz = new UserYzEntity();
        userYz.userId = userInfo.id;
        userYz.openid = openid;
        userYz.brandId = brandConf.brandId;
        await this.userYzEntity.save(userYz);
      }

      const res = await this.youzanService.addPoints(
        userYz.openid,
        points,
        '积分增加',
        brandConf.youzanKdtId
      );
      // 在系统里同步记录积分情况。
      userAccountRecord.status = 1;
      await userAccountRecord.save();
    } catch (error) {
      console.error('有赞积分增加失败:', error.message);
      throw new CoolCommException(`积分增加失败：${error.message}`);
    }
  }

  async updateUserPointsLocal({
    userId,
    points,
    detail,
  }: {
    userId: number;
    points: number;
    detail?: any;
    brandId?: number;
  }) {
    try {
      const account = await this.getAccountInfoByUserId(userId);
      //找到User
      const userInfo = await this.userInfoEntity.findOneBy({
        id: userId,
      });
      if (!userInfo) {
        throw new CoolCommException('用户不存在');
      }

      account.currentPoints += points;
      if (points > 0) {
        account.totalPoints += points;
      }
      await this.userAccountEntity.save(account);

      const userAccountRecord = new UserAccountRecordEntity();
      userAccountRecord.userId = userId;
      userAccountRecord.phone = userInfo.phone;
      userAccountRecord.points = points;
      userAccountRecord.type = points > 0 ? 0 : 1;
      userAccountRecord.createTime = new Date();
      userAccountRecord.code = detail.code || '';
      userAccountRecord.orderNum = detail.orderNum || '';
      userAccountRecord.source = detail.source || '';
      userAccountRecord.description = detail.description || '';
      userAccountRecord.brandId = detail.brandId || null;
      userAccountRecord.status = 1;
      await userAccountRecord.save();
    } catch (error) {
      console.error('本地积分更新失败:', error.message);
      throw new CoolCommException(`积分更新失败：${error.message}`);
    }
  }

  // 临时把有赞积分注释掉，现在用户也在系统内积分
  // async addUserPointsByCode(userId: number, EncryptedCode: string) {
  //   const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
  //   // 先判断code是否存在且是否已经售卖
  //   const itemCode = await this.itemCodeCodeEntity.findOneBy({
  //     codeValue: code,
  //   });
  //   if (!itemCode) {
  //     throw new CoolCommException('无效的积分码');
  //   } else if (itemCode.isSold) {
  //     throw new CoolCommException('该产品积分已被领取');
  //   }
  //   const product = await this.productProductEntity.findOneBy({
  //     id: itemCode.productId,
  //   });
  //   let buyPoint = product.buyPoint;
  //   const productPoint = await this.productPointEntity.findOneBy({
  //     productId: itemCode.productId,
  //     status: 1,
  //   });
  //   if (productPoint) {
  //     buyPoint = productPoint.buyPoint;
  //   }

  //   // 判断当前码的经销商和用户绑定的经销商是否一致
  //   const user = await this.userInfoEntity.findOneBy({
  //     id: userId,
  //   });
  //   if (!user) {
  //     throw new CoolCommException('用户不存在');
  //   }
  //   if (!user.dealerId && itemCode.isInStore) {
  //     user.dealerId = itemCode.currentDealerId;
  //     user.dealerName = itemCode.currentDealerName;
  //     await this.userInfoEntity.save(user);
  //   } else {
  //     if (user.dealerId !== itemCode.currentDealerId) {
  //       this.coolEventManager.emit('warning.create', {
  //         dealerId: 1, // 窜货预警处理单位都是总部
  //         warningType: 'CROSS_AREA',
  //         level: 1,
  //         detail: `产品码：${itemCode.codeValue}，用户绑定的经销商为${user.dealerName}，购买了归属经销商为${itemCode.currentDealerName}的产品`,
  //       });
  //     }
  //   }

  //   // 实际加积分
  //   await this.updateUserPointsInYz({
  //     userId,
  //     brandId: product.brandId,
  //     points: buyPoint,
  //     detail: {
  //       code: code,
  //       source: 'BUY_PRODUCT',
  //       description: product.name,
  //     },
  //   });

  //   // 临时屏蔽销售的积分逻辑
  //   // 找到与之相关的销售积分记录
  //   // const salerPoints = await this.userAccountRecordEntity.find({
  //   //   where: {
  //   //     code: code,
  //   //     source: 'SALE_RECOMMEND',
  //   //     status: 0,
  //   //   },
  //   //   order: {
  //   //     id: 'DESC',
  //   //   },
  //   // });
  //   // if (salerPoints.length > 0) {
  //   //   const salerPoint = salerPoints[0];
  //   //   // 将最近的销售积分记录增加积分并设置为已到账
  //   //   await this.updateUserPoints({
  //   //     userId: salerPoint.userId,
  //   //     appId,
  //   //     points: salerPoint.points,
  //   //   });
  //   //   salerPoint.status = 1; // 已到账
  //   //   await this.userAccountRecordEntity.save(salerPoint);
  //   //   // 将其余销售积分记录设置为已过期
  //   //   await this.userAccountRecordEntity.update(
  //   //     {
  //   //       code: code,
  //   //       source: 'SALE_RECOMMEND',
  //   //       status: 0,
  //   //     },
  //   //     {
  //   //       status: 2, // 已过期
  //   //     }
  //   //   );
  //   //   itemCode.recommenderId = salerPoint.userId; // 设置推荐人ID
  //   // }
  //   itemCode.soldTime = new Date();
  //   itemCode.isSold = 1; // 已售卖
  //   itemCode.buyerId = userId; // 设置购买人ID

  //   await this.itemCodeCodeEntity.save(itemCode);
  //   this.coolEventManager.emit('itemcode.code.sold', itemCode);
  //   return {
  //     code: itemCode.codeValue,
  //     points: buyPoint,
  //   };
  // }

  async addUserPointsByCode(userId: number, EncryptedCode: string) {
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
    // 先判断code是否存在切是否已经售卖
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    }
    // 找到code背后的产品
    const product = await this.productProductEntity.findOneBy({
      id: itemCode.productId,
    });
    let buyPoint = product.buyPoint;

    const productPoint = await this.productPointEntity.findOneBy({
      productId: itemCode.productId,
      status: 1,
    });
    if (productPoint) {
      buyPoint = productPoint.buyPoint;
    }

    const isExist = await this.userAccountRecordEntity.findOneBy({
      userId,
      code,
      source: 'BUY_PRODUCT',
      status: 1,
    });
    if (isExist) {
      throw new CoolCommException('该产品销售奖励已被领取');
    }

    // 判断当前码的经销商和用户绑定的经销商是否一致
    const user = await this.userInfoEntity.findOneBy({
      id: userId,
    });
    if (!user) {
      throw new CoolCommException('用户不存在');
    }
    if (!user.dealerId && itemCode.isInStore) {
      user.dealerId = itemCode.currentDealerId;
      user.dealerName = itemCode.currentDealerName;
      await this.userInfoEntity.save(user);
    } else {
      if (user.dealerId !== itemCode.currentDealerId) {
        this.coolEventManager.emit('warning.create', {
          dealerId: 1, // 窜货预警处理单位都是总部
          warningType: 'CROSS_AREA',
          level: 1,
          detail: `产品码：${itemCode.codeValue}，用户绑定的经销商为${user.dealerName}，购买了归属经销商为${itemCode.currentDealerName}的产品`,
        });
      }
    }
    await this.updateUserPointsLocal({
      userId,
      points: buyPoint,
      detail: {
        code: code,
        source: 'BUY_PRODUCT',
        description: product.name,
        brandId: product.brandId,
      },
    });
    return {
      code: itemCode.codeValue,
      points: buyPoint,
    };
  }

  async addSalerPointsByCode(userId: number, EncryptedCode: string) {
    const code = this.itemCodeBatchService.decryptCode(EncryptedCode);
    // 先判断code是否存在切是否已经售卖
    const itemCode = await this.itemCodeCodeEntity.findOneBy({
      codeValue: code,
    });
    if (!itemCode) {
      throw new CoolCommException('无效的积分码');
    }
    // 找到code背后的产品
    const product = await this.productProductEntity.findOneBy({
      id: itemCode.productId,
    });
    let salePoint = product.salePoint;

    const productPoint = await this.productPointEntity.findOneBy({
      productId: itemCode.productId,
      status: 1,
    });
    if (productPoint) {
      salePoint = productPoint.salePoint;
    }

    const isExist = await this.userAccountRecordEntity.findOneBy({
      userId,
      code,
      source: 'SALE_RECOMMEND',
      status: 1,
    });
    if (isExist) {
      throw new CoolCommException('该产品销售奖励已被领取');
    }
    await this.updateUserPointsLocal({
      userId,
      points: salePoint,
      detail: {
        code: code,
        source: 'SALE_RECOMMEND',
        description: product.name,
      },
    });
    return {
      code: itemCode.codeValue,
      points: salePoint,
    };
  }
}

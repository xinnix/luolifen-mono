import { Init, Inject, Provide } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolEventManager,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeVerifyLogEntity } from '../entity/verifylog';
import { ItemCodeCodeEntity } from '../entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import { ItemCodeBatchService } from './batch';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ProductPointEntity } from '../../product/entity/point';
import { UserAccountService } from '../../user/service/account';
import * as dayjs from 'dayjs';
/**
 * 描述
 */
@Provide()
export class ItemcodeVerifyLogService extends BaseService {
  @InjectEntityModel(ItemCodeVerifyLogEntity)
  itemCodeVerifyLogEntity: Repository<ItemCodeVerifyLogEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  itemCodeBatchService: ItemCodeBatchService;

  @Inject()
  coolEventManager: CoolEventManager;

  @Inject()
  userAccountService: UserAccountService;

  /**
   * 描述
   */
  async verifyCode(
    code: string,
    location?: {
      latitude: number;
      longitude: number;
    },
    userId?: number
  ) {
    // 对 code 进行解密
    const decryptedCode = this.itemCodeBatchService.decryptCode(code);

    // 位置信息为可选项：用户可能拒绝授权模糊位置或获取失败，不影响验真主流程
    // 有坐标时用于窜货(门店距离)判断，无坐标时日志中经纬度记为空
    const latitude: number | null =
      location && typeof location.latitude === 'number' ? location.latitude : null;
    const longitude: number | null =
      location && typeof location.longitude === 'number' ? location.longitude : null;

    // 扫码位置距码所在门店的距离（公里），用于美导记录业绩的距离限制
    let storeDistanceKm: number | null = null;

    // 先找到码信息
    const codeInfo = await this.itemCodeCodeEntity.findOne({
      where: { codeValue: decryptedCode },
    });

    // 验证时需要检查窜货逻辑

    if (!codeInfo) {
      //插入一条验证失败的log;
      const codeVerifyLog = await this.itemCodeVerifyLogEntity.findOne({
        where: { code: decryptedCode },
      });
      if (codeVerifyLog) {
        // 更新验证失败次数
        await this.itemCodeVerifyLogEntity.update(
          { id: codeVerifyLog.id },
          {
            verifyCount: codeVerifyLog.verifyCount + 1,
          }
        );
      } else {
        // 插入新的验证失败记录
        await this.itemCodeVerifyLogEntity.insert({
          code: decryptedCode,
          verifyResult: 0,
          verifyCount: 1,
          verifyUserIds: userId ? [userId.toString()] : [],
          verifyTime: new Date(),
          latitude,
          longitude,
        });
      }
      throw new CoolCommException('未找到该码信息');
    }
    if (codeInfo.status == 0) {
      await this.coolEventManager.emit('warning.create', {
        dealerId: 1, // 窜货预警处理单位都是总部
        warningType: 'CROSS_AREA',
        detail: `产品码：${decryptedCode}，并未收箱，但被扫码验证`,
      });
      throw new CoolCommException('该码已失效');
    }
    if (codeInfo.isInStore === 0) {
      // 发出窜货预警事件
      await this.coolEventManager.emit('warning.create', {
        dealerId: 1, // 窜货预警处理单位都是总部
        warningType: 'CROSS_AREA',
        level: 1,
        detail: `产品码：${decryptedCode}，当前所在经销商为${codeInfo.currentDealerName}，还未到达门店，但被扫码验证`,
      });
    } else {
      const store = await this.dealerDealerEntity.findOne({
        where: { id: codeInfo.currentDealerId },
      });
      if (!store) {
        throw new CoolCommException('门店不存在');
      }
      if (store.coordinates && latitude != null && longitude != null) {
        const [storeLatitude, storeLongitude] = store.coordinates;
        //要判断认证坐标和门店的距离
        const distance = this.distance(
          latitude,
          longitude,
          Number(storeLatitude),
          Number(storeLongitude)
        );
        storeDistanceKm = distance;
        if (distance > 100) {
          await this.coolEventManager.emit('warning.create', {
            dealerId: 1, // 窜货预警处理单位都是总部
            warningType: 'CROSS_AREA',
            level: 2,
            detail: `产品码：${decryptedCode}，归属门店为${codeInfo.currentDealerName},距离门店${distance}公里，被用户扫码验证`,
          });
        }
      }
    }
    if (codeInfo && codeInfo.transferStatus === 1) {
      // 发出窜货预警事件
      await this.coolEventManager.emit('warning.create', {
        dealerId: 1, // 窜货预警处理单位都是总部
        warningType: 'CROSS_AREA',
        level: 1,
        detail: `产品码：${decryptedCode}，当前所在经销商为${codeInfo.currentDealerName},正在转运中，但被扫码验证`,
      });
    }

    const codeVerifyLog = await this.itemCodeVerifyLogEntity.findOne({
      where: { code: decryptedCode },
    });
    const productInfo = await this.productProductEntity.findOne({
      where: { id: codeInfo.productId },
    });

    if (!productInfo) {
      throw new CoolCommException('未找到该产品信息');
    }

    const productPoint = await this.productPointEntity.findOne({
      where: { productId: codeInfo.productId, status: 1 },
    });

    if (!codeVerifyLog) {
      // 第一次验证，插入验证的成功的 log
      await this.itemCodeVerifyLogEntity.insert({
        code: decryptedCode,
        productId: codeInfo.productId,
        productName: codeInfo.productName,
        brandId: codeInfo.brandId,
        brandName: codeInfo.brandName,
        latitude,
        longitude,
        verifyResult: 1,
        verifyCount: 1,
        verifyUserIds: userId ? [userId.toString()] : [],
        verifyTime: new Date(),
      });
    } else {
      // 更新验证次数
      await this.itemCodeVerifyLogEntity.update(codeVerifyLog.id, {
        verifyCount: codeVerifyLog.verifyCount + 1,
        verifyUserIds: userId
          ? [...codeVerifyLog.verifyUserIds, userId.toString()]
          : codeVerifyLog.verifyUserIds,
      });
    }

    const result = await this.itemCodeVerifyLogEntity.findOne({
      where: { code: decryptedCode },
    });

    // 领取状态：让前端把「领取积分/销售奖励」按钮直接置为已领取，避免用户点击后才发现
    let claimStatus = {
      buyPointClaimed: false,
      salePointClaimed: false,
    };
    try {
      claimStatus = await this.userAccountService.getCodeClaimStatus(
        decryptedCode
      );
    } catch (e) {
      // 状态查询失败不阻塞验真主流程
    }

    //返回更新后的结果
    return {
      ...result,
      ...claimStatus,
      price: productInfo.price,
      buyPoint: productInfo.buyPoint,
      salePoint: productInfo.salePoint,
      activeBuyPoint: productPoint?.buyPoint || 0,
      activeSalePoint: productPoint?.salePoint || 0,
      isInActive: productPoint ? true : false,
      activeTimeRange: productPoint
        ? `${(dayjs as any)(productPoint.startTime).format(
            'YYYY-MM-DD HH:mm'
          )} - ${(dayjs as any)(productPoint.endTime).format(
            'YYYY-MM-DD HH:mm'
          )}`
        : '',
      isInStore: codeInfo.isInStore,
      isSold: codeInfo.isSold,
      isQualityIssue: codeInfo.isQualityIssue,
      storeDistanceKm,
      codeValue: decryptedCode,
      currentDealerId: codeInfo.currentDealerId,
      currentDealerName: codeInfo.currentDealerName,
    };
  }

  distance(lat1: number, lon1: number, lat2: number, lon2: number) {
    const R = 6371; // 地球半径，单位为公里
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c; // 单位为公里
    return distance;
  }
  toRadians(degrees: number) {
    return degrees * (Math.PI / 180);
  }
}

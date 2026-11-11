import { Init, Inject, Provide, Logger } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolEventManager,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { ItemCodeVerifyLogEntity } from '../entity/verifylog';
import { ItemCodeVerifyFlowEntity } from '../entity/verify_flow';
import { ItemcodeGeocodeQueue } from '../queue/geocode';
import { ItemCodeCodeEntity } from '../entity/code';
import { ItemCodeProductBatchEntity } from '../entity/productbatch';
import { ProductProductEntity } from '../../product/entity/product';
import { ItemCodeBatchService } from './batch';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ProductPointEntity } from '../../product/entity/point';
import { UserAccountService } from '../../user/service/account';
import { UserInfoEntity } from '../../user/entity/info';
import * as dayjs from 'dayjs';
/**
 * 描述
 */
@Provide()
export class ItemcodeVerifyLogService extends BaseService {
  @InjectEntityModel(ItemCodeVerifyLogEntity)
  itemCodeVerifyLogEntity: Repository<ItemCodeVerifyLogEntity>;

  @InjectEntityModel(ItemCodeVerifyFlowEntity)
  itemCodeVerifyFlowEntity: Repository<ItemCodeVerifyFlowEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @Logger()
  logger: ILogger;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ItemCodeProductBatchEntity)
  itemCodeProductBatchEntity: Repository<ItemCodeProductBatchEntity>;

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

  @Inject()
  itemcodeGeocodeQueue: ItemcodeGeocodeQueue;

  /**
   * 写入扫码流水(每次扫码一条)
   * 身份/昵称取扫码时刻快照落库,读取时无需联表
   * verifyTime 必须由调用方传入与汇总表相同的 now:
   * 两表 verifyTime 为 datetime(0),MySQL 对小数秒四舍五入,两个独立 new Date()
   * 跨舍入边界会让真实首扫的流水时间反而小于汇总时间,被永久误判为重复
   * 流水是审计增强数据:写入失败仅记日志、不阻断验真主流程(按码汇总表已有兜底)
   */
  private async saveVerifyFlow(param: {
    code: string;
    verifyResult: number;
    userId?: number | null;
    latitude: number | null;
    longitude: number | null;
    codeInfo?: ItemCodeCodeEntity | null;
    verifyTime?: Date;
  }) {
    try {
      let identity: string | null = null;
      let userNickName: string | null = null;
      if (param.userId) {
        const user = await this.userInfoEntity.findOne({
          where: { id: param.userId },
          select: ['identity', 'nickName'],
        });
        identity = user?.identity || null;
        userNickName = user?.nickName || null;
      }
      const res = await this.itemCodeVerifyFlowEntity.insert({
        code: param.code,
        verifyTime: param.verifyTime || new Date(),
        verifyResult: param.verifyResult,
        userId: param.userId || null,
        identity,
        userNickName,
        productId: param.codeInfo?.productId ?? null,
        productName: param.codeInfo?.productName ?? null,
        brandId: param.codeInfo?.brandId ?? null,
        brandName: param.codeInfo?.brandName ?? null,
        latitude: param.latitude,
        longitude: param.longitude,
      });
      // 异步补扫码地区:投递到逆地理编码队列解析省市区回填。
      // 不 await、投递失败静默(fire-and-forget),不阻断验真主流程;漏投的行由 fillMissingRegions 幂等补跑
      if (param.latitude != null && param.longitude != null) {
        this.itemcodeGeocodeQueue
          .add({
            id: Number(res.identifiers?.[0]?.id ?? res.raw?.insertId),
            latitude: param.latitude,
            longitude: param.longitude,
          })
          .catch(() => {});
      }
    } catch (e: any) {
      this.logger.error(`扫码流水写入失败 code=${param.code}: ${e?.message}`);
    }
  }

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

    // 本次验真的统一时间戳:汇总表与流水表共用,保证首扫两表时间一致(首/重复判定依赖)
    const now = new Date();

    // 位置信息为可选项：用户可能拒绝授权模糊位置或获取失败，不影响验真主流程
    // 有坐标时用于窜货(门店距离)判断，无坐标时日志中经纬度记为空
    const latitude: number | null =
      location && typeof location.latitude === 'number'
        ? location.latitude
        : null;
    const longitude: number | null =
      location && typeof location.longitude === 'number'
        ? location.longitude
        : null;

    // 扫码位置距码所在门店的距离（公里），用于美导记录业绩的距离限制
    let storeDistanceKm: number | null = null;

    // 先找到码信息
    const codeInfo = await this.itemCodeCodeEntity.findOne({
      where: { codeValue: decryptedCode },
    });

    // 验证时需要检查窜货逻辑

    if (!codeInfo) {
      // 扫码流水:码不存在,验真失败(此时无产品信息可快照)
      await this.saveVerifyFlow({
        code: decryptedCode,
        verifyResult: 0,
        userId,
        latitude,
        longitude,
        verifyTime: now,
      });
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
          verifyTime: now,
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
      // 扫码流水:码已失效(未收箱),验真失败;补上"何时被谁扫的"防伪留痕
      await this.saveVerifyFlow({
        code: decryptedCode,
        verifyResult: 0,
        userId,
        latitude,
        longitude,
        codeInfo,
        verifyTime: now,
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
        verifyTime: now,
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

    // 扫码流水:验真成功,记录完整产品/品牌/身份快照
    await this.saveVerifyFlow({
      code: decryptedCode,
      verifyResult: 1,
      userId,
      latitude,
      longitude,
      codeInfo,
      verifyTime: now,
    });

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

    // 产品批次检测报告：批次未指派 / 已禁用 / 无报告 时返回空数组，前端据此不展示入口。
    // 查询失败不阻塞验真主流程。
    let inspectionReports: { name: string; url: string }[] = [];
    let batchNo: string | null = null;
    if (codeInfo.productBatchId) {
      try {
        const batch = await this.itemCodeProductBatchEntity.findOne({
          where: {
            id: codeInfo.productBatchId,
            status: 1,
            isDeleted: 0,
          },
        });
        inspectionReports = batch?.reports || [];
        batchNo = batch?.batchNo || null;
      } catch (e) {
        // 忽略批次查询异常
      }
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
      // 售出（顾客扫码领取积分）时间，前端据此提示美导业绩登记期限
      soldTime: codeInfo.soldTime || null,
      isQualityIssue: codeInfo.isQualityIssue,
      // 电商产品标识：美容师领销售奖励不受门店归属限制（前端按钮展示同口径）
      isEcommerce: productInfo.isEcommerce,
      storeDistanceKm,
      codeValue: decryptedCode,
      currentDealerId: codeInfo.currentDealerId,
      currentDealerName: codeInfo.currentDealerName,
      // 产品批次检测报告（无批次/禁用/无报告时 inspectionReports 为空数组）
      productBatchId: codeInfo.productBatchId || null,
      batchNo,
      inspectionReports,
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

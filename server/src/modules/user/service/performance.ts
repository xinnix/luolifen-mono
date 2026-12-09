import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, EntityManager, DataSource } from 'typeorm';
import { InjectDataSource } from '@midwayjs/typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { UserGuideEntity } from '../entity/guide';
import { UserGuidePerformanceRecordEntity } from '../entity/guidePerformanceRecord';
import { ConfConfEntity } from '../../globalConf/entity/conf';
import { ConfConfService } from '../../globalConf/service/conf';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ItemCodeVerifyFlowEntity } from '../../itemcode/entity/verify_flow';
import { PHONE_AUTH_REQUIRED } from '../constant/errorCode';
import { MallOutboxService } from '../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../mall/open_mall_contract';
import dayjs = require('dayjs');

/**
 * 美导业绩查询参数
 */
interface PerformanceQuery {
  guideName?: string;
  guideCode?: string;
  dealerName?: string;
  startTime?: string;
  endTime?: string;
  page?: string | number;
  size?: string | number;
  [key: string]: any;
}

/**
 * 分页返回结果
 */
interface PaginationResult {
  list: any[];
  pagination: {
    page: number;
    size: number;
    total: number;
  };
}

/**
 * 描述
 */
@Provide()
export class UserGuidePerformanceService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  userGuidePerformanceRecordEntity: Repository<UserGuidePerformanceRecordEntity>;

  @InjectEntityModel(ConfConfEntity)
  confConfEntity: Repository<ConfConfEntity>;

  @Inject()
  confConfService: ConfConfService;

  @Inject()
  mallOutboxService: MallOutboxService;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ItemCodeVerifyFlowEntity)
  itemCodeVerifyFlowEntity: Repository<ItemCodeVerifyFlowEntity>;

  @InjectDataSource()
  dataSource: DataSource;

  @Inject()
  ctx;

  /**
   * 转义 LIKE 查询中的特殊字符
   */
  private escapeLikeString(str: string): string {
    return str.replace(/[%_\\]/g, '\\$&');
  }

  /**
   * 验证时间参数
   */
  private validateTimeRange(startTime?: string, endTime?: string): void {
    if (!startTime && !endTime) return;

    if (startTime) {
      const start = new Date(startTime);
      if (isNaN(start.getTime())) {
        throw new CoolCommException('开始时间格式无效');
      }
    }

    if (endTime) {
      const end = new Date(endTime);
      if (isNaN(end.getTime())) {
        throw new CoolCommException('结束时间格式无效');
      }
    }

    if (startTime && endTime) {
      if (new Date(startTime) > new Date(endTime)) {
        throw new CoolCommException('开始时间不能大于结束时间');
      }
    }
  }

  /**
   * 解析并验证分页参数
   */
  private parsePagination(query: PerformanceQuery): {
    page: number;
    size: number;
    skip: number;
  } {
    const page = Math.max(1, parseInt(query.page as string) || 1);
    const size = Math.min(
      100,
      Math.max(1, parseInt(query.size as string) || 20)
    );
    const skip = (page - 1) * size;
    return { page, size, skip };
  }

  async page(query: PerformanceQuery, option?: any): Promise<PaginationResult> {
    const {
      guideName,
      guideCode,
      dealerName,
      startTime,
      endTime,
      ...restQuery
    } = query;

    // 验证时间范围
    this.validateTimeRange(startTime, endTime);

    const queryBuilder = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('record')
      .leftJoinAndSelect('user_guide', 'guide', 'guide.id = record.guideId')
      // 关联产品码，取码最后所在的门店/经销商
      .leftJoinAndSelect('item_code_code', 'c', 'c.codeValue = record.code')
      .select([
        'record.*',
        'guide.name as guideName',
        'guide.guideCode as guideCode',
        'guide.dealerName as dealerName',
        'c.currentDealerName as storeName',
      ]);

    // 按美导名称筛选（带转义和空格处理）
    if (guideName?.trim()) {
      const trimmedName = guideName.trim();
      const escapedName = this.escapeLikeString(trimmedName);
      queryBuilder.andWhere('guide.name LIKE :guideName', {
        guideName: `%${escapedName}%`,
      });
    }

    // 按美导编号筛选（带转义和空格处理）
    if (guideCode?.trim()) {
      const trimmedCode = guideCode.trim();
      const escapedCode = this.escapeLikeString(trimmedCode);
      queryBuilder.andWhere('guide.guideCode LIKE :guideCode', {
        guideCode: `%${escapedCode}%`,
      });
    }

    // 按经销商筛选（带转义和空格处理）
    if (dealerName?.trim()) {
      const trimmedDealerName = dealerName.trim();
      const escapedDealerName = this.escapeLikeString(trimmedDealerName);
      queryBuilder.andWhere('guide.dealerName LIKE :dealerName', {
        dealerName: `%${escapedDealerName}%`,
      });
    }

    // 按时间范围筛选
    if (startTime) {
      queryBuilder.andWhere('record.createTime >= :startTime', {
        startTime,
      });
    }

    if (endTime) {
      queryBuilder.andWhere('record.createTime <= :endTime', {
        endTime,
      });
    }

    // 排序
    queryBuilder.orderBy('record.createTime', 'DESC');

    // 分页（安全的参数处理）
    const { page, size, skip } = this.parsePagination(restQuery);
    queryBuilder.skip(skip).take(size);

    const [list, total] = await Promise.all([
      queryBuilder.getRawMany(),
      queryBuilder.getCount(),
    ]);

    return {
      list,
      pagination: {
        page,
        size,
        total,
      },
    };
  }

  async add(param) {
    const user = await this.userInfoEntity.findOne({
      where: {
        id: param.userId,
      },
    });
    // 强制手机号：导购记业绩同样要求已授权手机号（前端弹窗拦截，此处后端兜底）
    if (!user) {
      throw new CoolCommException('用户不存在');
    }
    if (!user.phone) {
      throw new CoolCommException(
        '请先授权手机号后，才能记录业绩',
        PHONE_AUTH_REQUIRED
      );
    }
    const guide = await this.userGuideEntity.findOne({
      where: {
        id: user.identityId,
      },
    });
    if (!guide) {
      throw new CoolCommException('美导不存在');
    }
    return this.recordForGuide(guide, param);
  }

  /**
   * 以美导身份登记业绩（用户端与员工路由共用；身份与手机号校验由调用方负责）
   */
  async recordForGuide(guide: UserGuideEntity, param) {
    const { code } = param;
    // 同码并发登记:先锁住码行(item_code_code),串行化"查重 → 写入"
    return this.dataSource.transaction(async manager => {
      await manager.findOne(ItemCodeCodeEntity, {
        where: { codeValue: code },
        lock: { mode: 'pessimistic_write' },
      });
      return this.recordForGuideLocked(guide, param, manager);
    });
  }

  private async recordForGuideLocked(
    guide: UserGuideEntity,
    param,
    manager: EntityManager
  ) {
    const { code } = param;
    //先查找是否存在该码的业绩记录
    const isExist = await manager.findOne(UserGuidePerformanceRecordEntity, {
      where: {
        code,
      },
    });
    if (isExist) {
      throw new CoolCommException('该码已被记录业绩');
    }
    // 记录业绩前置校验：该码必须已在门店，且美导扫码位置距码所在门店在设定范围内
    const codeInfo = await manager.findOne(ItemCodeCodeEntity, {
      where: { codeValue: code },
    });
    // 码不在门店 → 禁止记录（与距离阈值无关）
    if (!codeInfo || codeInfo.isInStore !== 1) {
      throw new CoolCommException('该码不在门店，无法记录业绩');
    }
    // 产品码是否已超过积分期限
    if (await this.confConfService.isProductCodeExpired(codeInfo)) {
      throw new CoolCommException('该产品码已超过积分期限，无法记录业绩');
    }
    const conf = await manager.findOne(ConfConfEntity, {
      where: {},
    });
    // 顾客扫码领取积分后 N×24 小时内可登记业绩（N=guidePerformanceRecordDays，0 不限制）
    // 滚动 72 小时口径：领分时刻起算 N 天整，超过该时刻即拦截（2026-11-23 由自然日口径改为此口径）
    const recordDays = conf?.guidePerformanceRecordDays || 0;
    if (recordDays > 0 && codeInfo.isSold === 1 && codeInfo.soldTime) {
      const deadline = dayjs(codeInfo.soldTime).add(recordDays, 'day');
      if (dayjs().isAfter(deadline)) {
        throw new CoolCommException(
          `顾客已于${dayjs(codeInfo.soldTime).format(
            'YYYY-MM-DD HH:mm'
          )}扫码领取积分，登记已于${deadline.format(
            'YYYY-MM-DD HH:mm'
          )}截止（${recordDays}天期限），无法记录业绩`
        );
      }
    }
    const limitMeters = conf?.guidePerformanceDistanceLimit || 0;
    if (limitMeters > 0) {
      // 美导扫码位置：优先用前端传入，缺失则回退到该码最近一次验真日志中的坐标
      let lat = param.latitude;
      let lng = param.longitude;
      if (lat == null || lng == null) {
        // 回退到该码最近一次扫码流水中的坐标(流水每次扫码都记录,比原按码汇总行更准;
        // id DESC 兜同秒并列时排序稳定)
        const log = await manager.findOne(ItemCodeVerifyFlowEntity, {
          where: { code },
          order: { verifyTime: 'DESC', id: 'DESC' },
        });
        lat = log?.latitude;
        lng = log?.longitude;
      }
      if (lat == null || lng == null) {
        throw new CoolCommException(
          '无法获取您的位置信息，请开启定位权限后重新扫码再记录业绩'
        );
      }
      if (codeInfo.currentDealerId) {
        const store = await manager.findOne(DealerDealerEntity, {
          where: { id: codeInfo.currentDealerId },
        });
        if (store?.coordinates) {
          const [storeLat, storeLng] = store.coordinates;
          const distanceKm = this.distance(
            Number(lat),
            Number(lng),
            Number(storeLat),
            Number(storeLng)
          );
          if (distanceKm * 1000 > limitMeters) {
            throw new CoolCommException(
              `您不在可记录业绩的范围内（距码所在门店约${distanceKm.toFixed(
                1
              )}公里），无法记录业绩`
            );
          }
        }
        // 门店无坐标 → 无法测量距离，放行
      }
    }
    //创建业绩记录
    const record = await manager.save(UserGuidePerformanceRecordEntity, {
      ...param,
      guideId: guide.id,
    });

    // M3-R 业绩登记事件（与登记写同一事务，登记回滚事件行同回滚）。
    // 契约键表见 mall/open_mall_contract OUTBOX_PAYLOAD_CONTRACT（两仓 SSOT）：
    // guideExtId=美导档案 user_guide.id（商城按 staff_accounts.identities guide 身份解析派单）；
    // 业绩行无金额/期间字段，amountFen/periodLabel 不发（契约 optional 键）。
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.PERFORMANCE_REGISTERED,
      payload: {
        brandId: record.brandId ?? guide.brandId ?? 0,
        guidePhone: guide.phone ?? '',
        guideExtId: guide.id,
        productId: record.productId,
        productName: record.productName,
        dealerExternalId: codeInfo.currentDealerId,
        dealerPath:
          codeInfo.currentDealerId != null ? [codeInfo.currentDealerId] : [],
      },
      brandId: record.brandId ?? guide.brandId ?? 0,
      relatedType: 'user_guide_performance_record',
      relatedId: record.id,
      dedupeKey: `performance-registered-${record.id}`,
      queryRunner: manager,
    });

    return record;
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

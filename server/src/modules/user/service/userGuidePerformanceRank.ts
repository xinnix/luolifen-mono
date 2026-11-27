import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { UserGuideEntity } from '../entity/guide';
import { UserGuidePerformanceRecordEntity } from '../entity/guidePerformanceRecord';

/**
 * 描述
 */
@Provide()
export class UserGuidePerformanceRankService extends BaseService {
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

  @Inject()
  ctx;

  async page(query, option?) {
    const { guideName, guideCode, dealerName, timeRange, ...restQuery } = query;
    let startTime, endTime;

    // 解析时间范围
    if (timeRange) {
      const [start, end] = timeRange;
      startTime = start ? new Date(start) : undefined;
      endTime = end ? new Date(end) : undefined;
    }

    // 先查询总数（不带 groupBy）
    const countQueryBuilder = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('record')
      .leftJoin('user_guide', 'guide', 'guide.id = record.guideId')
      .select('COUNT(DISTINCT record.guideId)', 'total');

    // 按美导名称筛选
    if (guideName) {
      countQueryBuilder.andWhere('guide.name LIKE :guideName', {
        guideName: `%${guideName}%`,
      });
    }

    // 按美导编号筛选
    if (guideCode) {
      countQueryBuilder.andWhere('guide.guideCode LIKE :guideCode', {
        guideCode: `%${guideCode}%`,
      });
    }

    // 按经销商筛选
    if (dealerName) {
      countQueryBuilder.andWhere('guide.dealerName LIKE :dealerName', {
        dealerName: `%${dealerName}%`,
      });
    }

    // 按时间范围筛选
    if (startTime) {
      countQueryBuilder.andWhere('record.createTime >= :startTime', {
        startTime,
      });
    }

    if (endTime) {
      countQueryBuilder.andWhere('record.createTime <= :endTime', {
        endTime,
      });
    }

    // 数据查询（带 groupBy）
    const dataQueryBuilder = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('record')
      .leftJoinAndSelect('user_guide', 'guide', 'guide.id = record.guideId')
      .select([
        'record.guideId as guideId',
        'guide.name as guideName',
        'guide.guideCode as guideCode',
        'guide.dealerName as dealerName',
        'COUNT(record.id) as performanceCount',
      ])
      .groupBy('record.guideId')
      .addGroupBy('guide.name')
      .addGroupBy('guide.guideCode')
      .addGroupBy('guide.dealerName')
      .orderBy('performanceCount', 'DESC');

    // 应用相同的筛选条件
    if (guideName) {
      dataQueryBuilder.andWhere('guide.name LIKE :guideName', {
        guideName: `%${guideName}%`,
      });
    }

    if (guideCode) {
      dataQueryBuilder.andWhere('guide.guideCode LIKE :guideCode', {
        guideCode: `%${guideCode}%`,
      });
    }

    if (dealerName) {
      dataQueryBuilder.andWhere('guide.dealerName LIKE :dealerName', {
        dealerName: `%${dealerName}%`,
      });
    }

    if (startTime) {
      dataQueryBuilder.andWhere('record.createTime >= :startTime', {
        startTime,
      });
    }

    if (endTime) {
      dataQueryBuilder.andWhere('record.createTime <= :endTime', {
        endTime,
      });
    }

    // 分页
    const pageNum = Math.max(1, parseInt(restQuery.page) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(restQuery.size) || 20));
    const skip = (pageNum - 1) * pageSize;
    dataQueryBuilder.skip(skip).take(pageSize);

    // 分别执行查询
    const [countResult, list] = await Promise.all([
      countQueryBuilder.getRawOne(),
      dataQueryBuilder.getRawMany(),
    ]);

    const total = parseInt(countResult?.total || '0', 10);

    return {
      list,
      pagination: {
        page: pageNum,
        size: pageSize,
        total,
      },
    };
  }
}

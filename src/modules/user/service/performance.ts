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

  @Inject()
  ctx;

  async page(query, option?) {
    const {
      guideName,
      guideCode,
      dealerName,
      startTime,
      endTime,
      ...restQuery
    } = query;

    const queryBuilder = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('record')
      .leftJoinAndSelect('user_guide', 'guide', 'guide.id = record.guideId')
      .select([
        'record.*',
        'guide.name as guideName',
        'guide.guideCode as guideCode',
        'guide.dealerName as dealerName',
      ]);

    // 按美导名称筛选
    if (guideName) {
      queryBuilder.andWhere('guide.name LIKE :guideName', {
        guideName: `%${guideName}%`,
      });
    }

    // 按美导编号筛选
    if (guideCode) {
      queryBuilder.andWhere('guide.guideCode LIKE :guideCode', {
        guideCode: `%${guideCode}%`,
      });
    }

    // 按经销商筛选
    if (dealerName) {
      queryBuilder.andWhere('guide.dealerName LIKE :dealerName', {
        dealerName: `%${dealerName}%`,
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

    // 分页
    const { page = 1, size = 20 } = restQuery;
    const skip = (page - 1) * size;
    queryBuilder.skip(skip).take(size);

    const [list, total] = await Promise.all([
      queryBuilder.getRawMany(),
      queryBuilder.getCount(),
    ]);

    return {
      list,
      pagination: {
        page: parseInt(page),
        size: parseInt(size),
        total,
      },
    };
  }

  async add(param) {
    const { code } = param;
    //先查找是否存在该码的业绩记录
    const isExist = await this.userGuidePerformanceRecordEntity.findOne({
      where: {
        code,
      },
    });
    if (isExist) {
      throw new CoolCommException('该码已被记录业绩');
    }
    const user = await this.userInfoEntity.findOne({
      where: {
        id: param.userId,
      },
    });
    const guide = await this.userGuideEntity.findOne({
      where: {
        id: user.identityId,
      },
    });
    if (!guide) {
      throw new CoolCommException('美导不存在');
    }
    //创建业绩记录
    const record = await this.userGuidePerformanceRecordEntity.save({
      ...param,
      guideId: guide.id,
    });
    return record;
  }
}

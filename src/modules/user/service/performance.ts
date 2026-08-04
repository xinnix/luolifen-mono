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

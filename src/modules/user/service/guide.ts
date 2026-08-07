import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../entity/guide';
import { UserExpertEntity } from '../entity/expert';
import { UserGuidePerformanceRecordEntity } from '../entity/guidePerformanceRecord';

/*
 * 描述
 */
@Provide()
export class UserGuideService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  userGuidePerformanceRecordEntity: Repository<UserGuidePerformanceRecordEntity>;

  @Inject()
  ctx;

  async add(param: any) {
    if (Array.isArray(param)) {
      return super.add(param);
    }
    // 先拿到{name,phone}
    const { name, phone, dealerId: inputDealerId } = param;
    const operatorId = this.ctx.admin.userId;
    const operator = await this.baseSysUserEntity.findOne({
      where: {
        id: operatorId,
      },
    });

    const isExpert = await this.userExpertEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExpert) {
      throw new CoolCommException(
        '该号码已经绑定为产品专家，用户只能具备一种身份'
      );
    }
    const isExist = await this.userGuideEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExist) {
      throw new CoolCommException('该手机号已被绑定为美导');
    }

    // 确定 dealerId：优先使用前端传入的，再回退到操作人的
    let dealerId: number;
    if (inputDealerId) {
      dealerId = inputDealerId;
    } else if (operator?.dealerId) {
      dealerId = operator.dealerId;
    } else {
      throw new CoolCommException('缺少经销商信息');
    }

    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: dealerId,
      },
    });

    if (!dealer) {
      throw new CoolCommException('经销商不存在');
    }

    const guide = await this.userGuideEntity.save({
      name,
      phone,
      dealerName: dealer.name,
      dealerId: dealer.id,
      createType: '人工录入',
      createBy: operator.name,
      status: 1,
      guideCode: this.generateGuideCode(),
    });

    this.coolEventManager.emit('guide.add', guide);
    return guide;
  }

  async update(param: any): Promise<void> {
    console.log(param);
    // 在变更状态时要同步更新用户的角色

    const user = await this.userInfoEntity.findOne({
      where: {
        identityId: param.id,
      },
    });
    if (user && param.status !== undefined) {
      user.identity = param.status === 1 ? 'guide' : 'user';
      await this.userInfoEntity.save(user);
    }

    return super.update(param);
  }

  async delete(ids: any): Promise<void> {
    // 删除时要同步删除用户的角色
    await this.userInfoEntity.update(
      {
        identityId: In(ids),
      },
      {
        identity: 'user',
        identityId: null,
      }
    );
    return super.delete(ids);
  }

  generateGuideCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  async getPerformanceRank(params: any) {
    const { start, end, page = 1, pageSize = 10 } = params;
    const query = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('record')
      .select('record.guideId', 'guideId')
      .addSelect('COUNT(record.guideId)', 'scanCount')
      .where('record.status = :status', { status: 1 });

    // 如果传了 start 和 end 才加时间条件
    if (start && end) {
      query.andWhere('record.createTime BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    return await query
      .groupBy('record.guideId')
      .orderBy('scanCount', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getRawMany();
  }
}

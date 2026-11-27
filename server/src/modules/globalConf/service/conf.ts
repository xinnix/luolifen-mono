import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ConfConfEntity } from '../entity/conf';
import dayjs = require('dayjs');

/**
 * 全局配置
 */
@Provide()
export class ConfConfService extends BaseService {
  @InjectEntityModel(ConfConfEntity)
  confConfEntity: Repository<ConfConfEntity>;

  /**
   * 获取产品积分期限（天），默认 1095
   */
  async getProductPointsValidityDays(): Promise<number> {
    const conf = await this.confConfEntity.findOne({ where: {} });
    return conf?.productPointsValidityDays ?? 1095;
  }

  /**
   * 产品码是否已超过积分期限
   * 参考基准为码绑定时间 bindTime，为空时回退到码创建时间 createTime，两者皆空不拦截
   * @param codeInfo 产品码信息
   */
  async isProductCodeExpired(codeInfo: {
    bindTime?: Date;
    createTime?: Date;
  }): Promise<boolean> {
    const validityDays = await this.getProductPointsValidityDays();
    const refDate = codeInfo.bindTime || codeInfo.createTime;
    if (!refDate) return false;
    return dayjs().isAfter(dayjs(refDate).add(validityDays, 'day'));
  }
}

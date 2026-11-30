import { Provide, Schedule, CommonSchedule } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import * as dayjs from 'dayjs';
import { OpenAppNonceEntity } from '../entity/nonce';

/**
 * 签名 nonce 防重放清理：删除 10 分钟窗口（契约 SIGN_NONCE_TTL_SECONDS）之前的行
 */
@Provide()
@Schedule({
  cron: '*/5 * * * *',
  type: 'worker',
})
export class OpenNonceCleanSchedule implements CommonSchedule {
  @InjectEntityModel(OpenAppNonceEntity)
  openAppNonceEntity: Repository<OpenAppNonceEntity>;

  async exec() {
    // createTime 为固定格式 varchar（YYYY-MM-DD HH:mm:ss），字典序即时间序
    const threshold = (dayjs as any)()
      .subtract(600, 'second')
      .format('YYYY-MM-DD HH:mm:ss');
    await this.openAppNonceEntity
      .createQueryBuilder()
      .delete()
      .where('createTime < :threshold', { threshold })
      .execute();
  }
}

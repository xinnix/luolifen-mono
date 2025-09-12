import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { WarningWarningEntity } from '../entity/warning';

/**
 * 库存预警信息
 */
@Provide()
export class WarningWarningService extends BaseService {
  @InjectEntityModel(WarningWarningEntity)
  warningWarningEntity: Repository<WarningWarningEntity>;

  /**
   * 处理预警
   */
  async handleWarning(id: number, remark?: string, user?: any) {
    const warning = await this.warningWarningEntity.findOne({
      where: { id },
    });

    if (!warning) {
      throw new Error('预警不存在');
    }

    if (warning.status === 1) {
      throw new Error('预警已处理');
    }

    // 更新预警状态
    await this.warningWarningEntity.update(id, {
      status: 1, // 已处理
      handleTime: new Date(),
      handlerId: user?.id,
      handlerName: user?.name || user?.username,
      remark: remark || '',
    });

    return { message: '预警处理成功' };
  }
}

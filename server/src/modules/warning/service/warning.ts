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
   * 列表筛选统一条件（关键字输入智能路由，全局预警页面共用）
   * 码格式判定与 inventory getTraceInfo 保持一致：
   * - 产品码/箱码格式 → 匹配报警详情中的码（窜货/扫码验证预警的 detail 含「产品码：XXX」）
   * - 其他输入 → 责任经销商名称模糊查询
   * @returns [sql, params] 条件；空输入返回 null（不加条件）
   */
  async buildKeyWordCondition(kw: string): Promise<[string, any] | null> {
    kw = (kw || '').trim();
    if (!kw) {
      return null;
    }
    // 码格式与 inventory getTraceInfo 保持一致
    const productCodePattern = /^[A-Z][0-9A-Z]{7}$/; // 产品码：1位字母 + 7位字母数字
    const miduoCodePattern = /^[0-9]{8}$/; // 8位数字
    const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)

    if (
      productCodePattern.test(kw) ||
      miduoCodePattern.test(kw) ||
      boxCodePattern.test(kw)
    ) {
      return ['a.detail LIKE :kwCode', { kwCode: `%${kw}%` }];
    }

    return ['a.dealerName LIKE :kwDealer', { kwDealer: `%${kw}%` }];
  }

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

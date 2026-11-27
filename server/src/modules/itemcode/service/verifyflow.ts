import { BaseService } from '@cool-midway/core';
import { Inject, Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeVerifyFlowEntity } from '../entity/verify_flow';
import { ItemcodeGeocodeQueue } from '../queue/geocode';

/**
 * 扫码记录(验真流水)服务
 */
@Provide()
export class ItemcodeVerifyflowService extends BaseService {
  @InjectEntityModel(ItemCodeVerifyFlowEntity)
  itemCodeVerifyFlowEntity: Repository<ItemCodeVerifyFlowEntity>;

  @Inject()
  itemcodeGeocodeQueue: ItemcodeGeocodeQueue;

  /**
   * 补全历史流水的扫码地区(幂等:只处理省份为空且有坐标的行)
   * 分批投递到逆地理编码队列,由单 worker 限速消费;处理中断后未回填的行仍满足筛选条件,可重复调用续跑
   */
  async fillMissingRegions(params?: { limit?: number }) {
    const limit = Math.min(Number(params?.limit) || 2000, 20000);
    const rows = await this.itemCodeVerifyFlowEntity
      .createQueryBuilder('a')
      .select(['a.id', 'a.latitude', 'a.longitude'])
      .where(
        'a.province IS NULL AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL'
      )
      .orderBy('a.id', 'ASC')
      .limit(limit)
      .getMany();
    // 分批投递,避免单次任务过大
    for (let i = 0; i < rows.length; i += 500) {
      await this.itemcodeGeocodeQueue.addBulk(
        rows.slice(i, i + 500).map((r) => ({
          id: r.id,
          latitude: Number(r.latitude),
          longitude: Number(r.longitude),
        }))
      );
    }
    return { total: rows.length, enqueued: rows.length };
  }
}

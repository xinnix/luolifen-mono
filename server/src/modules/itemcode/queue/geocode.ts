import { BaseCoolQueue, CoolQueue } from '@cool-midway/task';
import { Config, Logger } from '@midwayjs/core';
import { ILogger } from '@midwayjs/logger';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import axios from 'axios';
import { ItemCodeVerifyFlowEntity } from '../entity/verify_flow';

/**
 * 扫码地区逆地理编码队列
 * 扫码流水落库后异步投递到此,由高德 regeo 接口把经纬度解析为省/市/区回填流水行。
 * 设计约束:
 * - 单 worker + 每条 350ms 限速 ≈2.9 QPS,对齐高德个人 key 限额(参考 dealer/service/dealer.ts)
 * - 地区为展示性数据:解析失败吞错不重试(默认重试 5 次会放大 QPS),未配 key / 无坐标直接跳过
 * - 未回填的行可由 service/verifyflow.ts 的 fillMissingRegions 幂等补跑
 */
@CoolQueue({ type: 'comm', worker: { concurrency: 1 } })
export class ItemcodeGeocodeQueue extends BaseCoolQueue {
  @Config('module.dealer.amap')
  amapConfig: any;

  @InjectEntityModel(ItemCodeVerifyFlowEntity)
  itemCodeVerifyFlowEntity: Repository<ItemCodeVerifyFlowEntity>;

  @Logger()
  logger: ILogger;

  async data(job: any, done: any): Promise<void> {
    const { id, latitude, longitude } = job.data || {};
    try {
      const webKey = this.amapConfig?.webKey;
      // 未配 key 优雅降级(与 dealer 模块同口径):不报错、列留空
      if (id && webKey && latitude != null && longitude != null) {
        const res = await axios.get('https://restapi.amap.com/v3/geocode/regeo', {
          // 高德 location 参数为「经度,纬度」顺序,与库内存储相反;小数位数对齐高德建议(≤6位)
          params: {
            key: webKey,
            location: `${Number(longitude).toFixed(6)},${Number(latitude).toFixed(6)}`,
          },
          timeout: 5000,
        });
        const data = res.data;
        if (data && data.status === '1' && data.regeocode) {
          const comp = data.regeocode.addressComponent || {};
          // 直辖市等场景高德返回空数组:city 回落取省,district 置空
          const province = Array.isArray(comp.province)
            ? null
            : comp.province || null;
          const city = Array.isArray(comp.city)
            ? province
            : comp.city || null;
          const district = Array.isArray(comp.district)
            ? null
            : comp.district || null;
          if (province || city || district) {
            await this.itemCodeVerifyFlowEntity.update(
              { id },
              { province, city, district }
            );
          }
        }
      }
    } catch (e: any) {
      // 吞错不重试:抛错会让 bullmq 按 defaultJobOptions 重试 5 次,放大高德 QPS
      this.logger.warn(`扫码地区解析失败 flowId=${id}: ${e?.message}`);
    } finally {
      // 高德约 3 QPS 限速,逐条间隔
      await new Promise((r) => setTimeout(r, 350));
      done();
    }
  }
}

import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryReturnRecordsEntity } from '../entity/returnRecords';

/**
 * 退货记录服务
 */
@Provide()
export class InventoryReturnRecordsService extends BaseService {
  @InjectEntityModel(InventoryReturnRecordsEntity)
  returnRecordsEntity: Repository<InventoryReturnRecordsEntity>;

  /**
   * 省份筛选项:退货处理门店的省份去重列表(带记录数)
   * 与列表页的"退货门店"列同一口径(dealerId 关联经销商省份)
   * @param params.brandId 品牌ID(可选,与列表页一致)
   */
  async provinceOptions(params: any) {
    const { brandId } = params || {};

    // 动态条件一律 setSql 参数化,禁止字符串拼接
    const sql = `
      SELECT
        d.province,
        COUNT(*) AS recordCount
      FROM inventory_return_records a
      LEFT JOIN dealer_dealer d ON d.id = a.dealerId AND d.isDeleted = 0
      WHERE d.province IS NOT NULL
        AND d.province <> ''
        ${this.setSql(brandId, 'AND a.brandId = ?', [brandId])}
      GROUP BY d.province
      ORDER BY recordCount DESC, d.province ASC
    `;
    const rows = await this.nativeQuery(sql);
    return rows;
  }
}

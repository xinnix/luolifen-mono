import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 经销商趋势数据实体
 * 用于存储图表展示所需的时间序列数据
 */
@Entity('datapanel_dealer_trend_data')
@Index('idx_dealer_date_type', ['dealerId', 'dataDate', 'dataType'])
@Index('idx_data_date', ['dataDate'])
export class DatapanelDealerTrendDataEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  @Column({ comment: '数据类型: inventory-库存, sales-销售, transfer-转运, flow-流转' })
  dataType: string;

  // === 库存趋势数据 ===
  @Column({ comment: '库存数量', default: 0 })
  inventoryCount: number;

  @Column({ comment: '入库数量', default: 0 })
  inboundCount: number;

  @Column({ comment: '出库数量', default: 0 })
  outboundCount: number;

  @Column({ comment: '销售数量', default: 0 })
  salesCount: number;

  // === 销售趋势数据 ===
  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '销售金额', default: 0 })
  salesAmount: number;

  @Column({ comment: '订单数量', default: 0 })
  orderCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, comment: '平均客单价', default: 0 })
  avgOrderValue: number;

  // === 转运趋势数据 ===
  @Column({ comment: '发起转运数', default: 0 })
  transferInitiated: number;

  @Column({ comment: '完成转运数', default: 0 })
  transferCompleted: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '平均转运时长(小时)', default: 0 })
  avgTransferDuration: number;

  // === 扩展数据(JSON格式存储) ===
  @Column({ type: 'json', comment: '扩展数据', nullable: true })
  extraData: Record<string, any>;

  @Column({ comment: '数据来源: calculated-计算得出, imported-导入, manual-手工录入', default: 'calculated' })
  dataSource: string;
}
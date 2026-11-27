import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 经销商日报实体
 * 每日凌晨定时生成，汇总前一天的经销商运营数据
 */
@Entity('datapanel_dealer_daily_report')
@Index('idx_dealer_date', ['dealerId', 'reportDate'])
@Index('idx_report_date', ['reportDate'])
export class DatapanelDealerDailyReportEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '经销商名称' })
  dealerName: string;

  @Column({ type: 'date', comment: '报告日期(YYYY-MM-DD)' })
  reportDate: string;

  // === 库存相关 ===
  @Column({ comment: 'SKU总数', default: 0 })
  totalSku: number;

  @Column({ comment: '库存总量', default: 0 })
  totalInventory: number;

  @Column({
    // 库存总值已达数十亿（分），int 上限约 21.4 亿会溢出，改用 bigint
    type: 'bigint',
    comment: '库存总值（分）',
    default: 0,
  })
  totalInventoryValue: number;

  // === 进出库相关 ===
  @Column({ comment: '当日入库数量', default: 0 })
  dailyInbound: number;

  @Column({ comment: '当日出库数量', default: 0 })
  dailyOutbound: number;

  // === 转运相关 ===
  @Column({ comment: '出库中订单数', default: 0 })
  transferOutTransit: number;

  @Column({ comment: '确认收货单数', default: 0 })
  transferCompleted: number;

  // === 趋势数据(对比前一天) ===
  @Column({
    comment: 'SKU增长率(%)',
    default: 0,
  })
  skuGrowthRate: number;

  @Column({
    comment: '库存变化率(%)',
    default: 0,
  })
  inventoryChangeRate: number;

  @Column({
    type: 'decimal',
    comment: '库存总值变化率(%)',
    default: 0,
  })
  inventoryValueChangeRate: number;

  // === 数据状态 ===
  @Column({
    comment:
      '数据状态: pending-待处理, processing-计算中, completed-已完成, failed-失败',
    default: 'pending',
  })
  status: string;

  @Column({ type: 'text', comment: '备注/错误信息', nullable: true })
  remark: string;

  @Column({ type: 'datetime', comment: '数据生成时间', nullable: true })
  generatedAt: Date;
}

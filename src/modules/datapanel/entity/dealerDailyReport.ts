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
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '库存总值',
    default: 0,
  })
  totalInventoryValue: number;

  @Column({ comment: '正常库存SKU数', default: 0 })
  normalStockSku: number;

  @Column({ comment: '低库存SKU数', default: 0 })
  lowStockSku: number;

  @Column({ comment: '缺货SKU数', default: 0 })
  outOfStockSku: number;

  // === 进出库相关 ===
  @Column({ comment: '当日入库数量', default: 0 })
  dailyInbound: number;

  @Column({ comment: '当日出库数量', default: 0 })
  dailyOutbound: number;

  @Column({ comment: '本月累计入库', default: 0 })
  monthlyInbound: number;

  @Column({ comment: '本月累计出库', default: 0 })
  monthlyOutbound: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '入库占比(%)',
    default: 0,
  })
  inboundRatio: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '出库占比(%)',
    default: 0,
  })
  outboundRatio: number;

  // === 销售相关 ===
  @Column({ comment: '当日销量', default: 0 })
  dailySales: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '当日营收',
    default: 0,
  })
  dailyRevenue: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '动销率(%)',
    default: 0,
  })
  turnoverRate: number;

  @Column({ comment: '畅销产品数', default: 0 })
  hotProducts: number;

  @Column({ comment: '正常销售产品数', default: 0 })
  normalProducts: number;

  @Column({ comment: '滞销产品数', default: 0 })
  slowProducts: number;

  // === 转运相关 ===
  @Column({ comment: '运输中订单数', default: 0 })
  transferInTransit: number;

  @Column({ comment: '当日完成转运数', default: 0 })
  transferCompleted: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '平均转运时长(天)',
    default: 0,
  })
  avgTransferTime: number;

  @Column({ comment: '待发货订单数', default: 0 })
  pendingShipment: number;

  @Column({ comment: '已到达订单数', default: 0 })
  arrivedOrders: number;

  @Column({ comment: '延迟订单数', default: 0 })
  delayedOrders: number;

  // === 预警相关 ===
  @Column({ comment: '紧急预警数', default: 0 })
  urgentWarnings: number;

  @Column({ comment: '重要预警数', default: 0 })
  highWarnings: number;

  @Column({ comment: '一般预警数', default: 0 })
  normalWarnings: number;

  @Column({ comment: '缺货预警数', default: 0 })
  outOfStockWarnings: number;

  @Column({ comment: '低库存预警数', default: 0 })
  lowStockWarnings: number;

  @Column({ comment: '滞销预警数', default: 0 })
  slowMovingWarnings: number;

  // === 产品分类统计 ===
  @Column({ type: 'json', comment: '产品分类统计', nullable: true })
  categoryStats: {
    categoryName: string;
    count: number;
    percentage: number;
  }[];

  // === 趋势数据(对比前一天) ===
  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: 'SKU增长率(%)',
    default: 0,
  })
  skuGrowthRate: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '库存变化率(%)',
    default: 0,
  })
  inventoryChangeRate: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '销量增长率(%)',
    default: 0,
  })
  salesGrowthRate: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '营收增长率(%)',
    default: 0,
  })
  revenueGrowthRate: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '动销率变化(%)',
    default: 0,
  })
  turnoverRateChange: number;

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

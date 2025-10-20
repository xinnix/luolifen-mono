import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 平台日报实体
 * 每日凌晨定时生成，汇总前一天的全平台运营数据
 */
@Entity('datapanel_platform_monthly_report')
@Index('idx_report_date', ['reportDate'])
export class DatapanelPlatformMonthlyReportEntity extends BaseEntity {
  @Column({ type: 'date', comment: '报告日期(YYYY-MM-DD)' })
  reportDate: string;

  @Column({ comment: '生成码数量', default: 0 })
  genCodesCount: number;

  // === 生产统计 ===
  @Column({ comment: '绑定产品数', default: 0 })
  bindProductsCount: number;

  @Column({ comment: '绑定产品值', default: 0 })
  bindProductsValue: number;

  // === 销售统计 ===
  @Column({ comment: '销量', default: 0 })
  salesCount: number;

  @Column({
    type: 'int',
    comment: '销售额',
    default: 0,
  })
  salesValue: number;

  @Column({ type: 'datetime', comment: '数据生成时间', nullable: true })
  generatedAt: Date;
}

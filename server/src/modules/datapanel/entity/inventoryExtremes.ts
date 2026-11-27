import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 库存极值产品实体
 * 用于存储库存最高和最低的产品信息
 */
@Entity('datapanel_inventory_extremes')
@Index('idx_dealer_date_type', ['dealerId', 'dataDate', 'extremeType'])
@Index('idx_data_date', ['dataDate'])
export class DatapanelInventoryExtremesEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '经销商名称' })
  dealerName: string;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  @Column({ comment: '极值类型: highest-库存最高, lowest-库存最低' })
  extremeType: string;

  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '产品名称' })
  productName: string;

  @Column({ comment: 'SKU编码' })
  sku: string;

  @Column({ comment: '产品分类' })
  category: string;

  @Column({ comment: '当前库存数量', default: 0 })
  currentStock: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '库存价值',
    default: 0,
  })
  stockValue: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    comment: '单价',
    default: 0,
  })
  unitPrice: number;

  @Column({ comment: '安全库存', default: 0 })
  safetyStock: number;

  @Column({ comment: '排名(1为最高/最低)', default: 0 })
  rank: number;

  // 针对库存最高产品的字段
  @Column({ comment: '超额天数(库存最高产品)', default: 0, nullable: true })
  excessDays: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '库存周转率',
    default: 0,
    nullable: true,
  })
  turnoverRate: number;

  // 针对库存最低产品的字段
  @Column({ comment: '缺货天数(库存最低产品)', default: 0, nullable: true })
  shortfallDays: number;

  @Column({ comment: '预计断货天数', default: 0, nullable: true })
  estimatedStockoutDays: number;

  @Column({ type: 'datetime', comment: '最后更新时间' })
  lastUpdated: Date;

  @Column({
    comment: '数据状态: active-有效, inactive-无效',
    default: 'active',
  })
  status: string;

  @Column({ type: 'text', comment: '备注信息', nullable: true })
  remark: string;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 码批次
 */
@Entity('item_code_batch')
export class ItemCodeBatchEntity extends BaseEntity {
  @Index()
  @Column({ comment: '品牌ID' })
  brandId: number;

  @Index()
  @Column({ comment: '产品ID', nullable: true })
  productId: number;

  // @Index()
  // @Column({ comment: '产品类型ID' })
  // productTypeId: number;

  @Column({ comment: '生成数量' })
  generateQuantity: number;

  // 序列号空间 36^6-1≈21.8亿超出 int4，必须用 bigint；mysql2 读出为 string，使用处需 Number()
  @Column({
    type: 'bigint',
    comment: '起始序列号（创建批次时原子预分配区间的起点，含）',
    nullable: true,
  })
  sequenceStart: string;

  @Column({ comment: '使用数量', default: 0 })
  useCount: number;

  @Column({ comment: '生成时间', type: 'datetime' })
  generateTime: Date;

  @Index()
  @Column({ comment: '操作人ID' })
  operatorId: number;

  @Column({ comment: 'Excel文件路径', nullable: true, length: 500 })
  excelPath: string;

  @Column({
    comment: '码类型',
    dict: ['product', 'kit', 'box'],
    default: 'product',
  })
  type: string;

  @Column({
    comment: '状态0:待生成 1:生成完成 2:生成失败',
    default: 0,
  })
  status: number;

  @Column({ comment: '生成进度0-100', type: 'smallint', default: 0 })
  progress: number;

  @Column({
    comment: '进度说明/失败原因摘要',
    nullable: true,
    length: 100,
  })
  progressText: string;

  @Column({ comment: '密码', nullable: true })
  password: string;

  @Column({ comment: '下载用户', type: 'simple-array', nullable: true })
  downloadUserIds: number[];

  @Column({ comment: '下载时间', type: 'datetime', nullable: true })
  downloadTime: Date;

  @Column({ comment: '结束序列号', nullable: true })
  endSequenceNumber: string;
}

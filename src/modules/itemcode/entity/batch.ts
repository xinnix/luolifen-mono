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

  @Column({ comment: '密码', nullable: true })
  password: string;

  @Column({ comment: '下载用户', type: 'simple-array', nullable: true })
  downloadUserIds: number[];

  @Column({ comment: '下载时间', type: 'datetime', nullable: true })
  downloadTime: Date;

  @Column({ comment: '结束序列号', nullable: true })
  endSequenceNumber: string;
}

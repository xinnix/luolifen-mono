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
  @Column({ comment: '产品类型ID' })
  productTypeId: number;

  @Column({ comment: '生成数量' })
  generateQuantity: number;

  @Column({ comment: '生成时间', type: 'datetime' })
  generateTime: Date;

  @Index()
  @Column({ comment: '操作人ID' })
  operatorId: number;
}

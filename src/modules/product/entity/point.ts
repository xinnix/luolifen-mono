import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分规则
 */
@Entity('product_point')
export class ProductPointEntity extends BaseEntity {
  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '积分值' })
  point: number;

  @Column({ comment: '销售积分' })
  salePoint: number;

  @Column({ comment: '兑换积分' })
  exchangePoint: number;
}

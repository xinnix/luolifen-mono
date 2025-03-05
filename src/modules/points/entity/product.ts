import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 积分商品
 */
@Entity('points_product')
export class PointsProductEntity extends BaseEntity {
  @Column({ comment: '商品名称' })
  productName: string;

  @Column({ comment: '所需积分' })
  requiredPoints: number;

  @Column({ comment: '库存数量' })
  stockQuantity: number;

  @Column({ comment: '商品封面图', nullable: true })
  productCoverImage: string;
}

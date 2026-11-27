import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分规则
 */
@Entity('product_point')
export class ProductPointEntity extends BaseEntity {
  @Column({ comment: '产品ID' })
  productId: number;
  @Column({ comment: '品牌ID' })
  brandId: number;

  @Column({ comment: '购买积分' })
  buyPoint: number;

  @Column({ comment: '销售积分' })
  salePoint: number;

  @Column({ comment: '状态', default: 1 })
  status: number;

  @Column({ comment: '是否活动', default: 0 })
  isActivity: number;

  @Column({ comment: '开始时间', nullable: true })
  startTime: Date;

  @Column({ comment: '结束时间', nullable: true })
  endTime: Date;
}

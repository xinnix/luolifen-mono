import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 优惠券实体
 */
@Entity('coupon_coupon')
export class CouponCouponEntity extends BaseEntity {
  @Column({ comment: '优惠券名称' })
  name: string;

  @Column({ comment: '描述', nullable: true })
  description: string;

  @Column({ comment: '面值', type: 'int', default: 0 })
  price: number;

  @Column({ comment: '有效期天数', type: 'int', default: 0 })
  validDays: number;

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;
}

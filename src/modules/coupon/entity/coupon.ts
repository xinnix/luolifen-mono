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

  @Column({ comment: '面值' })
  amount: number;

  @Column({ comment: '有效期开始', type: 'datetime' })
  validFrom: Date;

  @Column({ comment: '有效期结束', type: 'datetime' })
  validTo: Date;

  @Column({
    comment: '适用类型',
    dict: ['全部', '指定商品', '指定分类'],
    default: 0,
  })
  scopeType: number;

  @Column({ comment: '适用范围', nullable: true })
  scopeValue: string;

  @Column({ comment: '是否虚拟物品兑换发放', default: false })
  isVirtualExchange: boolean;

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;
}

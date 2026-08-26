import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分账户
 */
@Entity('user_account_record')
export class UserAccountRecordEntity extends BaseEntity {
  @Column({ comment: '用户id' })
  userId: number;

  @Column({ comment: '会员电话', nullable: true })
  phone: string;

  @Column({ comment: '积分账户id', nullable: true })
  accountId: number;

  @Column({ comment: '描述', nullable: true })
  description: string;

  @Column({ comment: '积分', default: 0 })
  points: number;

  @Column({ comment: '类型 0增加 1减少', default: 0 })
  type: number;

  @Column({ comment: '来源 0用户扫码 1销售推荐 2兑换产品', default: 0 })
  source: string;

  @Column({ comment: '积分池 0购买 1销售', default: 0 })
  pool: number;

  @Column({ comment: '备注', default: '' })
  remark: string;

  @Column({ comment: '订单编号', nullable: true })
  orderNum: string;

  @Column({ comment: '品牌', nullable: true })
  brandId: number;

  @Column({ comment: 'code', nullable: true })
  code: string;

  @Column({ comment: '状态 0未到账 1已到账 2已失效', default: 0 })
  status: number;
}

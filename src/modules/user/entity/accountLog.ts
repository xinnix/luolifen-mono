import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分账户
 */
@Entity('user_account_log')
export class UserAccountLogEntity extends BaseEntity {
  @Column({ comment: '账户id' })
  accountId: number;

  @Column({ comment: '积分 增加/减少', default: 0 })
  points: number;

  @Column({ comment: '积分类型', default: 0 })
  type: number;

  @Column({ comment: '来源', default: 0 })
  source: number;

  @Column({ comment: '当前积分', default: 0 })
  currentPoints: number;

  @Column({ comment: '备注', default: '' })
  remark: string;

  @Column({ comment: '订单ID', nullable: true })
  orderId: number;
}

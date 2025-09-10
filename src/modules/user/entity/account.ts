import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分账户
 */
@Entity('user_account')
export class UserAccountEntity extends BaseEntity {
  @Column({ comment: '用户ID' })
  userId: number;

  @Column({ comment: '用户微信ID', nullable: true })
  userWxId: number;

  @Column({ comment: '小程序 appId', nullable: true })
  appId: string;

  @Column({ comment: '手机号', nullable: true })
  phone: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '当前积分', default: 0 })
  currentPoints: number;

  @Column({ comment: '累计积分', default: 0 })
  totalPoints: number;
}

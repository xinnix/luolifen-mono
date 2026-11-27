import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 微信用户
 */
@Entity('user_yz')
export class UserYzEntity extends BaseEntity {
  @Index()
  @Column({ comment: '有赞 openid' })
  openid: string;

  @Column({ comment: '用户id' })
  userId: number;

  @Column({ comment: '所属经销商ID', nullable: true })
  dealerId: number;

  @Column({ comment: '所属经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '手机号', nullable: true })
  phone: string;
}

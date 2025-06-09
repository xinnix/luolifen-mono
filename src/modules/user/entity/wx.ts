import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 微信用户
 */
@Entity('user_wx')
export class UserWxEntity extends BaseEntity {
  @Column({ comment: '小程序 appId', nullable: true })
  appId: string;

  @Index()
  @Column({ comment: '微信unionid', nullable: true })
  unionid: string;

  @Index()
  @Column({ comment: '微信openid' })
  openid: string;

  @Column({ comment: '头像', nullable: true })
  avatarUrl: string;

  @Column({ comment: '昵称', nullable: true })
  nickName: string;

  @Column({ comment: '性别 0-未知 1-男 2-女', default: 0 })
  gender: number;

  @Column({ comment: '语言', nullable: true })
  language: string;

  @Column({ comment: '城市', nullable: true })
  city: string;

  @Column({ comment: '省份', nullable: true })
  province: string;

  @Column({ comment: '国家', nullable: true })
  country: string;

  @Column({ comment: '类型 0-小程序 1-公众号 2-H5 3-APP', default: 0 })
  type: number;

  @Column({ comment: '所属经销商ID', nullable: true })
  dealerId: number;

  @Column({ comment: '所属经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '身份 0-普通用户 1-产品专家 2-美容顾问', default: 0 })
  identity: number;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '手机号', nullable: true })
  phone: string;

  @Column({ comment: '宣言', nullable: true })
  slogan: string;

  @Column({ comment: '会员码', nullable: true })
  memberCode: string;

  @Column({ comment: '生日', nullable: true })
  birthday: string;
}

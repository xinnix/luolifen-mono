import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 用户信息
 */
@Entity('user_info')
export class UserInfoEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ comment: '登录唯一ID', nullable: true })
  unionid: string;

  @Column({ comment: '头像', nullable: true })
  avatarUrl: string;

  @Column({ comment: '昵称', nullable: true })
  nickName: string;

  @Column({ comment: '手机号', nullable: true })
  phone: string;

  @Column({ comment: '性别', dict: ['未知', '男', '女'], default: 0 })
  gender: number;

  @Column({ comment: '状态', dict: ['禁用', '正常', '已注销'], default: 1 })
  status: number;

  @Column({ comment: '登录方式', dict: ['小程序', '公众号', 'H5'], default: 0 })
  loginType: number;

  @Column({ comment: '密码', nullable: true })
  password: string;

  @Column({ comment: '介绍', type: 'text', nullable: true })
  description: string;

  @Column({ comment: '真实姓名', nullable: true })
  realName: string;

  @Column({ comment: '生日', nullable: true })
  birthday: string;

  @Column({ comment: '会员码', nullable: true, type: 'text' })
  memberCode: string;

  @Column({ comment: '宣言', nullable: true })
  slogan: string;

  @Column({ comment: '有赞openid', nullable: true })
  yz_open_id: string;

  @Column({ comment: '有赞kdt_id', nullable: true })
  yz_kdt_id: string;

  @Column({ comment: '经销商id', nullable: true })
  dealerId: number;

  @Column({ comment: '经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '身份类型 user expert guide', default: 'user' })
  identity: string;

  @Column({ comment: '身份id', nullable: true })
  identityId: number;

  @Index()
  @Column({
    comment: '人员主档ID(base_person.id,仅员工/导购身份时写)',
    nullable: true,
  })
  personId: number;
}

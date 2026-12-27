import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 描述
 */
@Entity('staff_staff')
export class StaffStaffEntity extends BaseEntity {
  @Column({ comment: 'openId' })
  openid: string;

  @Column({ comment: 'unionId' })
  unionid: string;

  @Column({ comment: '头像', default: '' })
  avatar: string;

  @Column({ comment: '性别', default: 0 })
  gender: number;

  @Column({ comment: '昵称', default: '' })
  nickname: string;

  @Column({ comment: '状态', default: 1 })
  status: number;

  @Column({ comment: '手机号', default: '' })
  phone: string;

  @Column({ comment: '关联管理员ID', nullable: true })
  adminId: number;

  @Index()
  @Column({ comment: '企业微信成员userid', nullable: true })
  qywxUserId: string;

  @Column({ comment: '是否删除', nullable: true })
  isDeleted: number;

  @Index()
  @Column({ comment: '人员主档ID(base_person.id)', nullable: true })
  personId: number;
}

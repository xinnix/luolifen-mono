import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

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

  @Column({ comment: '关联管理员名称', nullable: true })
  adminName: string;

  @Column({ comment: '关联经销商ID', nullable: true })
  dealerId: number;

  @Column({ comment: '关联经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '关联经销商身份', nullable: true })
  identity: string;
}

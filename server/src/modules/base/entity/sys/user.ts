import { BaseEntity } from '../base';
import { Column, Index, Entity } from 'typeorm';

/**
 * 系统用户
 */
@Entity('base_sys_user')
export class BaseSysUserEntity extends BaseEntity {
  @Index()
  @Column({ comment: '部门ID', nullable: true })
  departmentId: number;

  @Index()
  @Column({ comment: '创建者ID', nullable: true })
  userId: number;

  @Column({ comment: '姓名', nullable: true })
  name: string;

  @Column({ comment: '用户名', length: 100 })
  username: string;

  @Column({ comment: '密码' })
  password: string;

  @Column({
    comment: '密码版本, 作用是改完密码，让原来的token失效',
    default: 1,
  })
  passwordV: number;

  @Column({ comment: '是否需强制改密 0否 1是', default: 0 })
  mustChangePassword: number;

  @Column({ comment: '昵称', nullable: true })
  nickName: string;

  @Column({ comment: '头像', nullable: true })
  headImg: string;

  @Column({ comment: '手机', nullable: true, length: 20 })
  phone: string;

  @Column({ comment: '邮箱', nullable: true })
  email: string;

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '状态 0-禁用 1-启用', default: 1 })
  status: number;
  // 部门名称
  departmentName: string;
  // 角色ID列表
  roleIdList: number[];

  roleLabels: string[];

  // 角色名称
  roleName: string;

  @Column({ comment: 'socketId', nullable: true })
  socketId: string;

  @Column({ comment: '所属经销商ID', default: 1 })
  dealerId: number;

  @Column({ comment: '所属经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '代理品牌ids', nullable: true, type: 'simple-array' })
  brandIds: string[];

  @Column({ comment: '是否是导入', default: 0 })
  isImport: number;

  @Column({ comment: '是否被删除', default: 0 })
  isDeleted: number;

  @Column({ comment: 'qywxUserId', nullable: true })
  qywxUserId: string;

  @Index()
  @Column({ comment: '人员主档ID(base_person.id)', nullable: true })
  personId: number;
}

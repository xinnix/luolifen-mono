import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 员工信息
 */
@Entity('employee_info')
export class EmployeeInfoEntity extends BaseEntity {
  @Column({ comment: '姓名', length: 50 })
  name: string;

  @Column({ comment: '性别', dict: ['未知', '男', '女'], default: 0 })
  gender: number;

  @Index({ unique: true })
  @Column({ comment: '手机号', length: 20 })
  phone: string;

  @Column({ comment: '邮箱', length: 100, nullable: true })
  email: string;

  @Column({ comment: '密码', length: 100 })
  password: string;

  @Index()
  @Column({ comment: '所属经销商ID', nullable: true })
  dealerId: number;

  @Index()
  @Column({ comment: '角色ID', nullable: true })
  roleId: number;
}

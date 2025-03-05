import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 角色信息
 */
@Entity('employee_role')
export class EmployeeRoleEntity extends BaseEntity {
  @Column({ comment: '名称', length: 50 })
  name: string;

  @Column({ comment: '权限', type: 'json', nullable: true })
  permissions: string[];
}

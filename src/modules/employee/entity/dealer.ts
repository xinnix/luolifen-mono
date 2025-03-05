import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 经销商信息
 */
@Entity('employee_dealer')
export class EmployeeDealerEntity extends BaseEntity {
  @Column({ comment: '名称', length: 100 })
  name: string;

  @Column({ comment: '地址', length: 200, nullable: true })
  address: string;

  @Column({ comment: '联系人', length: 50, nullable: true })
  contactPerson: string;

  @Column({ comment: '联系电话', length: 20, nullable: true })
  contactPhone: string;
}

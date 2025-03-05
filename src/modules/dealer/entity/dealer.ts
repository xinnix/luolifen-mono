import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 经销商信息
 */
@Entity('dealer_dealer')
export class DealerDealerEntity extends BaseEntity {
  @Index()
  @Column({ comment: '名称', length: 255 })
  name: string;

  @Column({
    comment: '级别',
    dict: ['总部', '一级', '二级', '三级'],
    default: 0,
  })
  level: number;

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;

  @Column({ comment: '地址', length: 255, nullable: true })
  address: string;

  @Column({ comment: '电话', length: 20, nullable: true })
  phone: string;

  @Column({ comment: '邮箱', length: 255, nullable: true })
  email: string;

  @Index()
  @Column({ comment: '上级ID', nullable: true })
  parentId: number;
}

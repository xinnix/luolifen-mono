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
    dict: ['总部', '省级', '门店'],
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

  @Column({ comment: '联系人', nullable: true })
  contact: string;

  @Column({ comment: '法人', nullable: true })
  legalPerson: string;

  @Column({ comment: '法人身份证', nullable: true })
  legalPersonIdCard: string;

  @Column({ comment: '营业执照扫描件', nullable: true })
  businessLicense: string;

  @Column({ comment: '企业认证码', length: 20, nullable: true })
  enterpriseCode: string;

  @Index()
  @Column({ comment: '上级ID', nullable: true })
  parentId: number;

  @Column({ comment: '代理品牌', nullable: true })
  brandIds: string;

  @Column({ comment: '是否是门店 0:否 1:是', default: 0 })
  isStore: number;
}

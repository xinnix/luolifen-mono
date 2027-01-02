import { BaseEntity } from '../base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 用户业务身份（统一人员账号与多身份）
 *
 * 一个登录账号（base_sys_user，一人一条）可拥有多个业务身份：
 * HQ 总部 / DEALER 经销商管理员 / STORE 门店店长 / GUIDE 美导 / EXPERT 美容师。
 * 登录后从本表选身份/选店与切换（P1）；身份权限走 roleId，旧 roleIdList 不再作为权威。
 * 幂等键 (userId, identityType, sourceTable, sourceId, dealerId)：
 * dealerId/brandId 用 0 表示「无/HQ」，避免 MySQL 唯一索引对 NULL 不生效。
 * 生产建表 SQL 见 migrations/20270102120000_base_user_identity.sql。
 */
@Entity('base_user_identity')
@Index(
  'uk_base_user_identity_key',
  ['userId', 'identityType', 'sourceTable', 'sourceId', 'dealerId'],
  { unique: true }
)
export class BaseUserIdentityEntity extends BaseEntity {
  @Index('idx_base_user_identity_user')
  @Column({ comment: '登录账号ID(base_sys_user.id)' })
  userId: number;

  @Column({
    comment: '身份类型 HQ/DEALER/STORE/GUIDE/EXPERT',
    length: 16,
  })
  identityType: string;

  @Column({ comment: '角色ID(base_sys_role.id)', nullable: true })
  roleId: number;

  @Column({ comment: '经销商/门店ID(dealer_dealer.id；0=无/HQ)', default: 0 })
  dealerId: number;

  @Column({ comment: '品牌ID(brand_brand.id；0=无)', default: 0 })
  brandId: number;

  @Column({ comment: '来源表名', length: 64, default: '' })
  sourceTable: string;

  @Column({ comment: '来源表主键ID', default: 0 })
  sourceId: number;

  @Column({
    comment: '展示名（如 桥水陕西总代·经销商管理员 / 厦门XX店·店长 / 美容师）',
    length: 255,
    default: '',
  })
  label: string;

  @Column({ comment: '状态 1启用 0停用', default: 1 })
  status: number;

  @Column({ comment: '排序（升序）', default: 0 })
  sort: number;
}

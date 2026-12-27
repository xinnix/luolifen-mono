import { BaseEntity } from './base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 人员主档身份键绑定/审计表
 *
 * 同一来源行可有多个外部标识（phone / wecom_userid / unionid / openid 等），
 * 以 (sourceTable, sourceId, identityType, identityValue) 唯一防重；
 * 同一 identityValue 跨来源允许重复，冲突显性化后人工清理。
 */
@Entity('base_person_identity')
@Index(
  'uk_base_person_identity_source_identity',
  ['sourceTable', 'sourceId', 'identityType', 'identityValue'],
  {
    unique: true,
  }
)
@Index('idx_base_person_identity_type_value', ['identityType', 'identityValue'])
export class BasePersonIdentityEntity extends BaseEntity {
  @Index('idx_base_person_identity_person')
  @Column({ comment: '人员主档ID(base_person.id)' })
  personId: number;

  @Column({
    comment: '身份键类型 phone/wecom_userid/unionid/staff_openid/user_openid',
    length: 32,
  })
  identityType: string;

  @Column({ comment: '身份键值(phone为规范化11位)', length: 255 })
  identityValue: string;

  @Column({
    comment:
      '来源表名 base_sys_user/user_guide/user_expert/staff_staff/user_info',
    length: 64,
  })
  sourceTable: string;

  @Column({ comment: '来源表主键ID' })
  sourceId: number;

  @Column({ comment: '是否主身份键 1是 0否', default: 0 })
  isPrimary: number;

  @Column({ comment: '是否公用号身份 1是 0否', default: 0 })
  isShared: number;

  @Column({ comment: '是否已验证(自动唯一命中=1)', default: 0 })
  verified: number;
}

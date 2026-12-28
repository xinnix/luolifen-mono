import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 企微通讯录同步配置（单行配置表）
 *
 * 原保存企微 corpid 与「通讯录同步」Secret；现已改为使用系统自建应用配置
 * （GroupWecomService），corpId/secret 列仅为兼容保留，不再作为凭据来源。
 * 实际生效的是根部门 id（默认 1）。生产建表 SQL 见 sql/wecom_org_sync_20261228.sql。
 */
@Entity('wecom_org_sync_config')
export class WecomOrgSyncConfigEntity extends BaseEntity {
  @Column({ comment: '企业微信 corpid（已废弃，保留兼容；凭据取自系统自建应用配置）', length: 64, default: '' })
  corpId: string;

  @Column({
    comment: '通讯录同步 Secret（已废弃，保留兼容；凭据取自系统自建应用配置）',
    length: 255,
    default: '',
  })
  secret: string;

  @Column({ comment: '罗丽芬集团挂载的企业根部门 id', default: 1 })
  rootParentId: number;
}

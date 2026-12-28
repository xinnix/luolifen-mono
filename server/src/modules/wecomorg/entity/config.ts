import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 企微通讯录同步配置（单行配置表）
 *
 * 保存企微 corpid、「通讯录同步」Secret 与根部门 id（默认 1）。
 * 生产建表 SQL 见 sql/wecom_org_sync_20261228.sql。
 */
@Entity('wecom_org_sync_config')
export class WecomOrgSyncConfigEntity extends BaseEntity {
  @Column({ comment: '企业微信 corpid', length: 64, default: '' })
  corpId: string;

  @Column({
    comment: '通讯录同步 Secret（仅服务端使用，接口不回传明文）',
    length: 255,
    default: '',
  })
  secret: string;

  @Column({ comment: '罗丽芬集团挂载的企业根部门 id', default: 1 })
  rootParentId: number;
}

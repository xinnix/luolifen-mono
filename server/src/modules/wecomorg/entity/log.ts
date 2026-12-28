import { BaseEntity, transformerJson } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 企微通讯录同步 / 清理记录
 *
 * 每次同步（SYNC）或清理（CLEANUP）一条记录：先建 RUNNING，后台任务结束后
 * 写回 SUCCESS / PARTIAL / FAILED 与统计摘要、逐条错误。
 * 生产建表 SQL 见 sql/wecom_org_sync_20261228.sql。
 */
@Entity('wecom_org_sync_log')
@Index('idx_wecom_org_sync_log_type', ['type'])
@Index('idx_wecom_org_sync_log_status', ['status'])
@Index('idx_wecom_org_sync_log_started_at', ['startedAt'])
export class WecomOrgSyncLogEntity extends BaseEntity {
  @Column({ comment: '类型 SYNC|CLEANUP', length: 16 })
  type: string;

  @Column({ comment: '状态 RUNNING|SUCCESS|PARTIAL|FAILED', length: 16 })
  status: string;

  @Column({ comment: '操作人ID(base_sys_user.id)', nullable: true })
  operatorId: number;

  @Column({ comment: '操作人姓名/账号', nullable: true, length: 100 })
  operatorName: string;

  @Column({
    comment: '统计摘要(JSON)：部门/成员统计、进度、冲突与跳过明细',
    type: 'json',
    nullable: true,
    transformer: transformerJson,
  })
  summary: any;

  @Column({
    comment: '错误明细(JSON)：逐条 scope/target/errcode/errmsg',
    type: 'json',
    nullable: true,
    transformer: transformerJson,
  })
  errors: any;

  @Column({ comment: '开始时间', nullable: true, length: 32 })
  startedAt: string;

  @Column({ comment: '结束时间', nullable: true, length: 32 })
  finishedAt: string;
}

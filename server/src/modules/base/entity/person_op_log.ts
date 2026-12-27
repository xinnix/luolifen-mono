import { BaseEntity } from './base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 人员主档人工操作审计日志
 *
 * 记录人员主档管理端的每一次人工操作（合并 / 解绑 / 绑定标识 / 标公用号 /
 * 改挂源表行 / 状态变更 等），用于追溯操作人、时间、动作与前后摘要。
 * 只增不改；生产建表 SQL 见 sql/base_person_admin_20261227.sql。
 */
@Entity('base_person_op_log')
@Index('idx_base_person_op_log_person', ['personId'])
@Index('idx_base_person_op_log_action', ['action'])
export class BasePersonOpLogEntity extends BaseEntity {
  @Column({ comment: '操作人ID(base_sys_user.id)', nullable: true })
  operatorId: number;

  @Column({ comment: '操作人姓名/账号', nullable: true, length: 100 })
  operatorName: string;

  @Column({
    comment:
      '动作 mergePersons/unbindIdentity/bindIdentity/setPhoneShared/moveSourceRow/changeStatus',
    length: 64,
  })
  action: string;

  @Column({
    comment: '操作对象类型 person/identity/source_row',
    nullable: true,
    length: 32,
  })
  targetType: string;

  @Column({ comment: '目标人员主档ID(base_person.id)', nullable: true })
  personId: number;

  @Column({ comment: '来源表名', nullable: true, length: 64 })
  sourceTable: string;

  @Column({ comment: '来源表主键ID', nullable: true })
  sourceId: number;

  @Column({ comment: '操作前摘要(JSON)', nullable: true, type: 'text' })
  beforeJson: string;

  @Column({ comment: '操作后摘要(JSON)', nullable: true, type: 'text' })
  afterJson: string;

  @Column({ comment: '备注/原因', nullable: true, type: 'text' })
  remark: string;
}

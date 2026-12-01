import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 开放通道只读查询审计日志(拆分方案 §5.3)
 *
 * 每次员工范围类查询落一行:谁(凭据+操作人)、查了什么、带了什么参数、
 * 返回多少行、成功还是错误。商城 agent 工具调用的追溯依据。
 */
@Entity('open_mall_query_log')
@Index('idx_open_mall_query_log_credential', ['credentialId'])
@Index('idx_open_mall_query_log_staff', ['staffUserId'])
export class OpenMallQueryLogEntity extends BaseEntity {
  @Index()
  @Column({ comment: '凭据ID(open_app_credential.id)' })
  credentialId: number;

  @Column({ comment: '凭据AppId', length: 64 })
  appId: string;

  @Column({ comment: '操作人管理员ID(base_sys_user.id)', nullable: true })
  adminUserId: number;

  @Column({ comment: '操作人小程序用户ID(staff_staff.id)', nullable: true })
  staffUserId: number;

  @Index()
  @Column({
    comment: '查询类型(inventory/transfers/performance/overview/products)',
    length: 32,
  })
  queryType: string;

  @Column({
    comment: '解析出的范围(HQ/DEALER/STORE/SELF_GUID/SELF_EXPERT)',
    length: 32,
    nullable: true,
  })
  scopeType: string;

  @Column({ comment: '入参摘要(JSON)', type: 'json', nullable: true })
  query: Record<string, any>;

  @Column({ comment: '结果行数(聚合查询为1)', default: 0 })
  rowCount: number;

  /** 耗时毫秒 */
  @Column({ comment: '耗时毫秒', default: 0 })
  costMs: number;

  @Column({
    comment: '结果 OK/错误码(如 SCOPE_DENIED/INVALID_PARAM)',
    length: 32,
  })
  result: string;
}

import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * 美容师门店归属变更历史
 *
 * 记录美容师（user_expert）门店归属的每一次变更：
 * - INIT：新增/导入建档时的初始门店；
 * - OFFBOARD_MIGRATE：离职/停用态下调整门店（管理端迁移或编辑）；
 * - REHIRE：离职后再入职（status 0→1，可同时选择新门店）。
 *
 * 说明：本表按迁移脚本要求只有 createdAt（datetime）一列时间字段，不继承 BaseEntity
 *（BaseEntity 带 createTime/updateTime varchar 与 tenantId，与历史表结构不一致）。
 */
@Entity('user_expert_store_history')
@Index('idx_expert_store_history_expert', ['expertId', 'createdAt'])
export class UserExpertStoreHistoryEntity {
  @PrimaryGeneratedColumn('increment', { comment: 'ID' })
  id: number;

  @Column({ comment: '美容师ID', type: 'int' })
  expertId: number;

  @Column({ comment: '变更前所属经销商ID', type: 'int', nullable: true })
  fromDealerId: number | null;

  @Column({ comment: '变更前归属门店ID', type: 'int', nullable: true })
  fromStoreId: number | null;

  @Column({
    comment: '变更前门店名称',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  fromStoreName: string | null;

  @Column({ comment: '变更后所属经销商ID', type: 'int', nullable: true })
  toDealerId: number | null;

  @Column({ comment: '变更后归属门店ID', type: 'int', nullable: true })
  toStoreId: number | null;

  @Column({
    comment: '变更后门店名称',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  toStoreName: string | null;

  @Column({
    comment: '变更类型 INIT|OFFBOARD_MIGRATE|REHIRE',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  action: string;

  @Column({ comment: '操作人ID', type: 'varchar', length: 64, nullable: true })
  operatorId: string | null;

  @Column({
    comment: '操作人姓名',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  operatorName: string | null;

  @Column({
    comment: '创建时间',
    type: 'datetime',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;
}

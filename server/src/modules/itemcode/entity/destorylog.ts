import { BaseEntity } from '@cool-midway/core';
import { Column, Entity, Index } from 'typeorm';

/**
 * 验真伪日志
 */
@Entity('item_code_destory_log')
export class ItemCodeDestoryLogEntity extends BaseEntity {
  @Column({ comment: '销毁人' })
  destoryUserId: number;

  @Column({ comment: '销毁人名称' })
  destoryUserName: string;

  @Column({ comment: '销毁时间' })
  destoryTime: Date;

  @Column({ comment: '销毁原因' })
  destoryReason: string;

  @Column({ comment: '撤销人', nullable: true })
  revertUserId: number;

  @Column({ comment: '撤销人名称', nullable: true })
  revertUserName: string;

  @Column({ comment: '撤销时间', nullable: true })
  revertTime: Date;

  @Column({ comment: '包含的码值', type: 'simple-array' })
  destoryCodes: string[];

  @Column({ comment: '销毁状态 0:未销毁 1:已销毁 2:已撤销' })
  status: number;
}

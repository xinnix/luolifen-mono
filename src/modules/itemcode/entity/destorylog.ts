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

  @Column({ comment: '包含的码值', type: 'simple-array' })
  destoryCodes: string[];

  @Column({ comment: '销毁状态' })
  status: number;
}

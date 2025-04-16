import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分活动
 */
@Entity('points_activity')
export class PointsActivityEntity extends BaseEntity {
  @Column({ comment: '活动名称', length: 255 })
  activityName: string;

  @Column({ comment: '开始时间', type: 'datetime' })
  startTime: Date;

  @Column({ comment: '结束时间', type: 'datetime' })
  endTime: Date;

  @Column({
    comment: '活动状态',
    dict: ['未开始', '进行中', '已结束'],
    default: 0,
  })
  activityStatus: number;

  @Column({ comment: '适用经销商ID集合', type: 'json', nullable: true })
  dealerIds: number[];

  @Index()
  @Column({ comment: '创建人' })
  creatorId: number;

  @Column({ comment: '备注', nullable: true, type: 'text' })
  remark: string;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 绑定日志
 */
@Entity('item_code_bind_log')
export class ItemCodeBindLogEntity extends BaseEntity {
  @Column({ comment: '操作人ID' })
  operatorId: number;

  @Column({ comment: '操作人名称' })
  operatorName: string;

  @Column({ comment: '操作时间', type: 'datetime' })
  operatorTime: Date;

  @Column({
    type: 'json',
    comment: '绑定数据详情',
    nullable: true,
    default: () => 'null',
  })
  bindDatas: Record<string, any>;

  @Column({ comment: '绑定状态 0:失败 1:成功 2:暂存', default: 1 })
  status: number;

  @Column({ comment: '备注', nullable: true })
  remark: string;
}

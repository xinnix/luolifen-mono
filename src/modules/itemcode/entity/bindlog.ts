import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 绑定日志
 */
@Entity('item_code_bind_log')
export class ItemCodeBindLogEntity extends BaseEntity {
  @Column({ comment: '操作人ID' })
  binderId: number;

  @Column({ comment: '操作人名称', nullable: true })
  binderName: string;

  @Column({ comment: '操作时间', nullable: true })
  bindTime: Date;

  @Column({ comment: '解绑人ID', nullable: true })
  unbinderId: number;

  @Column({ comment: '解绑人名称', nullable: true })
  unbinderName: string;

  @Column({ comment: '解绑时间', nullable: true })
  unbindTime: Date;

  @Column({
    type: 'json',
    comment: '绑定数据详情',
    nullable: true,
    default: () => 'null',
  })
  bindDatas: {
    mainCode: string;
    boundCodes: string[];
  }[];

  @Column({ comment: '绑定状态 0:失败 1:成功 2:解绑', default: 1 })
  status: number;

  @Column({ comment: '备注', nullable: true })
  remark: string;
}

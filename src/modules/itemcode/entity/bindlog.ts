import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 绑定日志
 */
@Entity('item_code_bind_log')
export class ItemCodeBindLogEntity extends BaseEntity {
  @Column({ comment: '操作人名称', nullable: true })
  binderName: string;

  @Column({ comment: '商品名称', nullable: true })
  productName: string;

  @Column({ comment: '正品码', nullable: true })
  productno: string;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;

  @Column({ comment: '操作时间', nullable: true })
  bindTime: Date;

  @Column({ comment: '主码', nullable: true })
  mainCode: string;

  @Column({ comment: '解绑人ID', nullable: true })
  unbinderId: number;

  @Column({ comment: '解绑人名称', nullable: true })
  unbinderName: string;

  @Column({ comment: '解绑时间', nullable: true })
  unbindTime: Date;

  @Column({
    type: 'simple-array',
    comment: '绑定数据详情',
    nullable: true,
  })
  bindCodes: string[];

  @Column({ comment: '绑定状态 0:待确认 1:成功 2:失败 3:解绑', default: 0 })
  status: number;

  @Column({ comment: '备注', nullable: true })
  remark: string;
}

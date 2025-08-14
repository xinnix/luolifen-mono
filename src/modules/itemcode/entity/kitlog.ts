import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 绑定日志
 */
@Entity('item_code_kit_log')
export class ItemCodeKitLogEntity extends BaseEntity {
  @Column({ comment: '操作人名称', nullable: true })
  binderName: string;

  @Column({ comment: '商品名称', nullable: true })
  productName: string;

  @Column({ comment: '正品码', nullable: true })
  productno: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;

  @Column({ comment: '操作时间', nullable: true })
  bindTime: Date;

  @Column({ comment: '主码', nullable: true })
  mainCode: string;

  @Column({
    type: 'simple-array',
    comment: '绑定数据详情',
    nullable: true,
  })
  bindCodes: string[];

  @Column({ comment: '撤销人ID', nullable: true })
  revertOperatorId: number;

  @Column({ comment: '撤销人名称', nullable: true })
  revertOperatorName: string;

  @Column({ comment: '撤销时间', nullable: true })
  revertTime: Date;

  @Column({
    comment: '绑定状态  0-待确认 1-已确认 2-已撤销 3-绑定失败',
    default: 0,
  })
  status: number;

  @Column({ comment: '错误信息', nullable: true })
  errorMessage: string;

  @Column({ comment: '备注', nullable: true })
  remark: string;
}

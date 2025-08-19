import { BaseEntity } from '@cool-midway/core';
import { Column, Entity, Index } from 'typeorm';

/**
 * 验真伪日志
 */
@Entity('item_code_verify_log')
export class ItemCodeVerifyLogEntity extends BaseEntity {
  @Column({ comment: '一物一码' })
  code: string;

  @Column({ comment: '产品ID', nullable: true })
  productId: number;

  @Column({ comment: '产品名称', nullable: true })
  productName: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;

  @Column({ comment: '验真时间', type: 'datetime' })
  verifyTime: Date;

  @Column({ comment: '验真结果0-假1-真', default: 0 })
  verifyResult: number;

  @Column({ comment: '验真次数', default: 1 })
  verifyCount: number;

  //验证用户ids
  @Column({ comment: '验证用户ids', type: 'simple-array' })
  verifyUserIds: string[];

  // 位置信息
  @Column({
    comment: '经度',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  longitude: number;

  @Column({
    comment: '纬度',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  latitude: number;

  @Column({
    comment: '位置精度(米)',
    type: 'decimal',
    precision: 8,
    scale: 2,
    nullable: true,
  })
  accuracy: number;
}

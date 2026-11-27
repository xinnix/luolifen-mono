import { BaseEntity } from '@cool-midway/core';
import { Column, Entity, Index } from 'typeorm';

/**
 * 封箱日志
 */
@Entity('item_code_pack_log')
export class ItemCodePackLogEntity extends BaseEntity {
  @Column({ comment: '仓库号', nullable: true })
  warehouseNo: string;

  @Column({ comment: '批次号', nullable: true })
  storageNo: string;

  @Column({ comment: '产品编号', nullable: true })
  productNo: string;

  @Index()
  @Column({ comment: '箱码' })
  boxCode: string;

  @Column({ comment: '产品ID', nullable: true })
  productId: number;

  @Column({ comment: '产品名称', nullable: true })
  productName: string;

  @Column({ comment: '产品货号', nullable: true })
  catNumber: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;

  @Column({
    type: 'simple-array',
    comment: '产品码列表',
  })
  productCodes: string[];

  @Column({ comment: '产品数量', nullable: true })
  productQuantity: number;

  @Column({ comment: '封箱时间', nullable: true })
  packTime: Date;

  @Column({
    comment: '状态 0-待确认 1-已确认 2-已撤销 3-绑定失败 ',
    default: 0,
  })
  status: number;

  @Column({ comment: '错误信息', nullable: true })
  errorMessage: string;

  @Column({ comment: '确认人ID', nullable: true })
  confirmerId: number;

  @Column({ comment: '确认人名称', nullable: true })
  confirmerName: string;

  @Column({ comment: '确认时间', nullable: true })
  confirmTime: Date;

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '来源', dict: ['normal', 'miduo'], default: 'normal' })
  source: string;

  @Column({
    type: 'simple-json',
    comment: '元数据',
    nullable: true,
  })
  metadata: string;

  @Column({ comment: '当前所处经销商', nullable: true })
  currentDealerId: number;

  @Column({ comment: '当前所处经销商名称', nullable: true })
  currentDealerName: string;

  @Column({ comment: '转运状态', default: 0 })
  transferStatus: number;

  @Column({ comment: '打包状态0未打包 1已打包 2已拆包', default: 0 })
  packStatus: number;

  @Column({ comment: '拆包时间', nullable: true })
  unpackTime: Date;

  @Column({ comment: '拆包人ID', nullable: true })
  unpackOperatorId: number;

  @Column({ comment: '拆包人名称', nullable: true })
  unpackOperatorName: string;

  @Column({ comment: '撤销时间', nullable: true })
  revertTime: Date;

  @Column({ comment: '撤销人ID', nullable: true })
  revertOperatorId: number;

  @Column({ comment: '撤销人名称', nullable: true })
  revertOperatorName: string;

  @Column({
    type: 'simple-json',
    comment: '已提前出库的产品码列表（延迟收包场景）',
    nullable: true,
  })
  alreadyDepartedCodes: string[];

  @Column({
    comment: '核对类型 0-正常收包 1-延迟收包(部分码已提前出库)',
    default: 0,
  })
  reconcileType: number;

  //收货异常挂起
  @Column({ comment: '收货异常挂起 0-否 1-是', default: 0 })
  exceptionPending: number;

  @Index()
  @Column({ comment: '收货异常挂起所属转运单ID', nullable: true })
  exceptionTransferId: number;

  @Column({
    comment: '挂起类型 extra-多货',
    nullable: true,
  })
  exceptionType: string;
}

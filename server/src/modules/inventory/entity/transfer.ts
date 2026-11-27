import { BaseEntity } from '@cool-midway/core';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存流转
 */
@Entity('inventory_transfer')
export class InventoryTransferEntity extends BaseEntity {
  @Column({ comment: '流转单号', nullable: true })
  transferOrderNumber: string;

  @Index()
  @Column({ comment: '来源经销商ID' })
  fromDealerId: number;

  @Column({ comment: '来源经销商名称' })
  fromDealerName: string;

  @Index()
  @Column({ comment: '目标经销商ID' })
  toDealerId: number;

  @Column({ comment: '目标经销商名称' })
  toDealerName: string;

  // @Column({ comment: '来源仓库ID', nullable: true })
  // sourceWarehouseId: number;

  // @Column({ comment: '来源仓库名称', nullable: true })
  // sourceWarehouseName: string;

  // @Column({ comment: '目标仓库ID' })
  // targetWarehouseId: number;

  // @Column({ comment: '目标仓库名称' })
  // targetWarehouseName: string;

  @Column({ comment: '流转开始时间', nullable: true })
  transferStartTime: Date;

  @Column({ comment: '流转确认时间', nullable: true })
  transferConfirmTime: Date;

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '状态 0-流转中 1-已完成 2-暂存中 3-已撤销', default: 0 })
  status: number;

  @Column({ comment: '发货人ID', nullable: true })
  senderId: number;

  @Column({ comment: '发货人名称', nullable: true })
  senderName: string;

  @Column({ comment: '发货人手机号', nullable: true })
  senderPhone: string;

  @Column({ comment: '确认人ID', nullable: true })
  receiverId: number;

  @Column({ comment: '确认人名称', nullable: true })
  receiverName: string;

  @Column({ comment: '物流单号', nullable: true })
  logisticsNo: string;

  @Column({ comment: '物流公司', nullable: true })
  logisticsCompany: string;

  @Column({ comment: '扫码明细', type: 'json', nullable: true })
  scannedMetadata: any;

  @Column({ comment: '箱码', type: 'simple-array', nullable: true })
  boxCodes: string[];

  @Column({ comment: '产品码', type: 'simple-array', nullable: true })
  productCodes: string[];

  @Column({
    comment: '此次发货导致的箱码拆包的情况',
    type: 'simple-array',
    nullable: true,
  })
  unpackedBoxCodes: string[];

  @Column({ comment: '撤销人ID', nullable: true })
  revokeId: number;

  @Column({ comment: '撤销人名称', nullable: true })
  revokeName: string;

  @Column({ comment: '撤销时间', nullable: true })
  revokeTime: Date;

  @Column({ comment: '产品数据统计', type: 'json', nullable: true })
  productStats: any;

  @Column({ comment: '类型 0-正常 1-退货 2-调拨', default: 0 })
  type: number;

  @Column({ comment: '是否快捷退货 0-否 1-是', default: 0 })
  isQuickReturn: number;

  @Column({
    comment: '收货方式 scan-扫码核验 manual-confirm-整单人工确认 auto-系统自动确认',
    nullable: true,
  })
  receiptMode: string;

  @Column({ comment: '异常状态 0-无异常 1-待处理 2-已解决', default: 0 })
  exceptionStatus: number;

  @Column({ comment: '异常解决时间', type: 'datetime', nullable: true })
  exceptionResolvedTime: Date;

  @Column({ comment: '异常元数据(记录异常详情)', type: 'json', nullable: true })
  exceptionMeta: any;

  @Column({
    comment: '收货结果元数据(实际收货码/箱结果/收货统计)',
    type: 'json',
    nullable: true,
  })
  receiptMeta: any;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;
}

import { BaseEntity } from '@cool-midway/core';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存流转
 */
@Entity('inventory_transfer')
export class InventoryTransferEntity extends BaseEntity {
  @Column({ comment: '流转单号' })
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

  @Column({ comment: '流转开始时间' })
  transferStartTime: Date;

  @Column({ comment: '流转确认时间', nullable: true })
  transferConfirmTime: Date;

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '状态 0-流转中 1-已确认 2-已取消', default: 0 })
  status: number;

  @Column({ comment: '发货人ID' })
  senderId: number;

  @Column({ comment: '发货人名称' })
  senderName: string;

  @Column({ comment: '确认人ID', nullable: true })
  confirmerId: number;

  @Column({ comment: '确认人名称', nullable: true })
  confirmerName: string;

  @Column({ comment: '物流单号', nullable: true })
  logisticsNo: string;

  @Column({ comment: '物流公司', nullable: true })
  logisticsCompany: string;

  @Column({ comment: '产品明细', type: 'json', nullable: true })
  productMetadata: any;

  @Column({ comment: '打包明细', type: 'json', nullable: true })
  packedMetadata: any;
}

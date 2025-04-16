import { BaseEntity } from '@cool-midway/core';
import { Column, Entity, Index } from 'typeorm';

/**
 * 仓库
 */
@Entity('inventory_warehouse')
export class InventoryWarehouseEntity extends BaseEntity {
  @Column({ comment: '仓库编号' })
  warehouseCode: string;

  @Column({ comment: '仓库名称' })
  warehouseName: string;

  @Index()
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '联系人', nullable: true })
  contactPerson: string;

  @Column({ comment: '联系电话', nullable: true })
  contactPhone: string;

  @Column({ comment: '省份', nullable: true })
  province: string;

  @Column({ comment: '城市', nullable: true })
  city: string;

  @Column({ comment: '区县', nullable: true })
  district: string;

  @Column({ comment: '详细地址', nullable: true })
  address: string;

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '状态: 0-禁用 1-启用', default: 1 })
  status: number;
}

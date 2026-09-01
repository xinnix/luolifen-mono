import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 码信息
 */
@Entity('inventory_sold_records')
export class InventorySoldRecordsEntity extends BaseEntity {
  // 非唯一：退货不删除销售记录，复售后同一码值可产生多条历史记录（流水账）
  @Index('idx_codeValue')
  @Column({ comment: '码值', length: 255 })
  codeValue: string;

  @Column({ comment: '关联产品ID', nullable: true })
  productId: number;

  @Column({ comment: '关联产品名称', nullable: true })
  productName: string;

  @Column({ comment: '关联产品货号', nullable: true })
  catNumber: string;

  @Index()
  @Column({ comment: '关联品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '关联品牌名称', nullable: true })
  brandName: string;

  @Column({ comment: '所在经销商ID', nullable: true })
  soldDealerId: number;

  @Column({ comment: '所在经销商名称', nullable: true })
  soldDealerName: string;

  //售出时间
  @Column({ comment: '售出时间', nullable: true })
  soldTime: Date;

  //购买人 id
  @Column({ comment: '购买人ID', nullable: true })
  buyerId: number;

  //退货状态（流水账：退货不删除本条记录，标记已退）
  @Column({ comment: '退货状态 0-未退 1-已退', default: 0 })
  returnStatus: number;

  //退货时间
  @Column({ comment: '退货时间', nullable: true })
  returnedAt: Date;

  //关联退货记录ID
  @Column({ comment: '关联退货记录ID', nullable: true })
  returnId: number;
}

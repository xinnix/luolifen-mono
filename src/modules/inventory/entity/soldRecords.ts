import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 码信息
 */
@Entity('inventory_sold_records')
export class InventorySoldRecordsEntity extends BaseEntity {
  @Index({ unique: true })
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
}

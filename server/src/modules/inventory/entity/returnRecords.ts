import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 退货记录
 */
@Entity('inventory_return_records')
export class InventoryReturnRecordsEntity extends BaseEntity {
  @Index()
  @Column({ comment: '码值', length: 255 })
  codeValue: string;

  @Column({ comment: '退货单号', nullable: true })
  returnOrderNumber: string;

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

  @Column({ comment: '原售出门店ID', nullable: true })
  soldDealerId: number;

  @Column({ comment: '原售出门店名称', nullable: true })
  soldDealerName: string;

  @Column({ comment: '退货处理门店ID', nullable: true })
  dealerId: number;

  @Column({ comment: '退货处理门店名称', nullable: true })
  dealerName: string;

  @Column({ comment: '购买人ID', nullable: true })
  buyerId: number;

  @Column({ comment: '购买人名称', nullable: true })
  buyerName: string;

  @Column({ comment: '推荐人ID', nullable: true })
  recommenderId: number;

  @Column({ comment: '推荐人名称', nullable: true })
  recommenderName: string;

  //是否回收了积分
  @Column({ comment: '是否回收积分 0-否 1-是', default: 0 })
  isPointsReclaimed: number;

  @Column({ comment: '回收积分用户数', default: 0 })
  reclaimedUserCount: number;

  @Column({ comment: '回收积分总数', default: 0 })
  reclaimedPointsTotal: number;

  @Column({ comment: '回收购买积分', default: 0 })
  reclaimedPurchasePoints: number;

  @Column({ comment: '回收销售积分', default: 0 })
  reclaimedSalePoints: number;

  //是否质量问题退货
  @Column({ comment: '是否质量问题退货 0-否 1-是', default: 0 })
  isQualityIssue: number;

  //质量问题时间
  @Column({ comment: '质量问题时间', nullable: true })
  qualityIssueTime: Date;

  //原售出时间
  @Column({ comment: '原售出时间', nullable: true })
  soldTime: Date;

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '操作人ID', nullable: true })
  operatorId: number;

  @Column({ comment: '操作人名称', nullable: true })
  operatorName: string;

  @Column({ comment: '状态 0-正常 1-已撤销', default: 0 })
  status: number;
}

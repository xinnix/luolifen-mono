import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 码信息
 */
// 平台看板聚合查询的复合索引（生产/品牌维度统计，见 datapanel/platformDashboardService）
@Entity('item_code_code')
@Index('idx_code_brand_status_product', ['brandId', 'status', 'productId'])
@Index('idx_code_brand_bindtime', ['brandId', 'bindTime'])
@Index('idx_code_issold_brand_currentdealer', [
  'isSold',
  'brandId',
  'currentDealerId',
])
export class ItemCodeCodeEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ comment: '码值', length: 255 })
  codeValue: string;

  @Column({
    comment: '类型',
    dict: ['product', 'kit', 'box'],
    default: 'product',
  })
  type: string;

  @Column({ comment: '来源', dict: ['normal', 'miduo'], default: 'normal' })
  source: string;

  @Column({ comment: '状态', dict: ['未使用', '已绑定'], default: 0 })
  status: number;

  @Index()
  @Column({ comment: '生成批次ID', nullable: true })
  batchId: number;

  // 产品批次ID，指向 item_code_product_batch；与上面的「生成批次」语义不同，运营逐箱指派后扇出写入
  @Index()
  @Column({ comment: '产品批次ID', nullable: true })
  productBatchId: number;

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

  @Column({ comment: '关联箱码', nullable: true, length: 255, default: null })
  relatedBoxCode: string;

  @Column({
    comment: '所含产品数量',
    default: 1,
  })
  productQuantity: number;

  @Column({
    type: 'simple-json',
    comment: '元数据',
    nullable: true,
  })
  metadata: string;

  @Column({ comment: '所在经销商ID', nullable: true })
  currentDealerId: number;

  @Column({ comment: '所在经销商名称', nullable: true })
  currentDealerName: string;

  @Column({ comment: '流转状态0在仓库 1在途', default: 0 })
  transferStatus: number;

  //从总部出货日期
  @Column({ comment: '转运开始日期', nullable: true })
  transferStartTime: Date;

  @Column({ comment: '是否在门店', default: 0 })
  isInStore: number;

  //推荐人ID
  @Column({ comment: '推荐人ID', nullable: true })
  recommenderId: number;

  //是否已售出
  @Index()
  @Column({ comment: '是否已售出', default: 0 })
  isSold: number;

  //售出时间
  @Column({ comment: '售出时间', nullable: true })
  soldTime: Date;

  //购买人 id
  @Column({ comment: '购买人ID', nullable: true })
  buyerId: number;

  //是否已售出
  @Column({ comment: '是否已销毁', default: 0 })
  isDestroyed: number;

  //销毁时间
  @Column({ comment: '销毁时间', nullable: true })
  destroyedTime: Date;

  //销毁人ID
  @Column({ comment: '销毁人ID', nullable: true })
  destroyerId: number;

  //是否质量问题退货
  @Column({ comment: '是否质量问题退货 0-否 1-是', default: 0 })
  isQualityIssue: number;

  //质量问题时间
  @Column({ comment: '质量问题时间', nullable: true })
  qualityIssueTime: Date;

  //收货异常挂起
  @Column({ comment: '收货异常挂起 0-否 1-是', default: 0 })
  exceptionPending: number;

  @Index()
  @Column({ comment: '收货异常挂起所属转运单ID', nullable: true })
  exceptionTransferId: number;

  @Column({
    comment: '挂起类型 missing-缺货 extra-多货',
    nullable: true,
  })
  exceptionType: string;

  @Column({ comment: '父级码值', nullable: true })
  parentCodeValue: string;

  @Column({ comment: '附件码值', nullable: true, type: 'simple-array' })
  attachmentCodeValues: string[];

  // 绑定时间
  @Index()
  @Column({ comment: '绑定时间', nullable: true })
  bindTime: Date;
}

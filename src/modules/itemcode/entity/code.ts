import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 码信息
 */
@Entity('item_code_code')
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

  @Column({ comment: '状态', dict: ['未使用', '已绑定'], default: 0 })
  status: number;

  @Index()
  @Column({ comment: '生成批次ID' })
  batchId: number;

  @Column({ comment: '关联产品ID', nullable: true })
  productId: number;

  @Column({ comment: '关联产品名称', nullable: true })
  productName: string;

  @Column({ comment: '关联产品货号', nullable: true })
  catNumber: string;

  @Index()
  @Column({ comment: '关联品牌ID' })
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
    type: 'json',
    comment: '元数据',
    nullable: true,
    default: () => 'null',
  })
  metadata: Record<string, any>;

  @Column({ comment: '所在经销商ID', nullable: true })
  currentDealerId: number;

  @Column({ comment: '所在经销商名称', nullable: true })
  currentDealerName: string;

  @Column({ comment: '流转状态0在仓库 1在途', default: 0 })
  transferStatus: number;

  // @Column({ comment: '打包状态0未打包 1已打包 2已拆包', default: 0 })
  // packStatus: number;

  @Column({ comment: '是否在门店', default: 0 })
  isInStore: number;

  //推荐人ID
  @Column({ comment: '推荐人ID', default: 0 })
  recommenderId: number;

  //是否已售出
  @Column({ comment: '是否已售出', default: 0 })
  isSold: number;

  //售出时间
  @Column({ comment: '售出时间', nullable: true })
  soldTime: Date;

  //购买人 id
  @Column({ comment: '购买人ID', default: 0 })
  buyerId: number;

  //是否已售出
  @Column({ comment: '是否已销毁', default: 0 })
  isDestroyed: number;

  //销毁时间
  @Column({ comment: '销毁时间', nullable: true })
  destroyedTime: Date;

  //销毁人ID
  @Column({ comment: '销毁人ID', default: 0 })
  destroyerId: number;

  @Column({ comment: '父级码值', nullable: true })
  parentCodeValue: string;

  @Column({ comment: '附件码值', nullable: true, type: 'simple-array' })
  attachmentCodeValues: string[];
}

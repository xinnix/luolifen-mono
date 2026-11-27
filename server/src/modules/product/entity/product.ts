import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 产品信息
 */
@Entity('product_product')
export class ProductProductEntity extends BaseEntity {
  @Index()
  @Column({ comment: '名称', length: 255 })
  name: string;

  @Column({ comment: '价格' })
  price: number;

  @Column({ comment: '主图', nullable: true })
  mainImage: string;

  @Column({ comment: '详情图', type: 'text', nullable: true })
  detailImages: string;

  @Index()
  @Column({ comment: '品牌ID' })
  brandId: number;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;

  @Column({ comment: '状态', dict: ['下架', '上架'], default: 1 })
  status: number;

  @Column({ comment: '规格s', type: 'json', nullable: true })
  specs: [];

  @Column({ comment: '正品码与产线关联', nullable: true })
  productno: string;

  @Column({ comment: '标签', type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ comment: '产品手册', nullable: true })
  manual: string;

  @Index()
  @Column({ comment: '货号', nullable: true })
  catNumber: string;

  @Column({ comment: '购买积分', default: 100 })
  buyPoint: number;

  @Column({ comment: '销售积分', default: 100 })
  salePoint: number;

  @Column({ comment: '是否电商产品 0-否 1-是', default: 0 })
  isEcommerce: number;
}

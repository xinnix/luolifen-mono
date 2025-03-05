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

  @Column({ comment: '价格', type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ comment: '主图', nullable: true })
  mainImage: string;

  @Column({ comment: '详情图', type: 'text', nullable: true })
  detailImages: string;

  @Column({ comment: '适用肤质 (位运算)', default: 0 })
  skinTypes: number;

  @Column({ comment: '库存', default: 0 })
  stock: number;

  @Index()
  @Column({ comment: '品牌ID' })
  brandId: number;

  @Column({ comment: '状态', dict: ['下架', '上架'], default: 1 })
  status: number;

  @Column({ comment: '推荐规格组合', type: 'json', nullable: true })
  recommendedSpecs: number[];
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 经销商品牌关系
 */
@Entity('product_dealerBrand')
export class ProductDealerBrandEntity extends BaseEntity {
  @Index()
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Index()
  @Column({ comment: '品牌ID' })
  brandId: number;

  @Column({ comment: '代理级别', dict: ['省级', '市级', '区级'], default: 0 })
  level: number;

  @Column({ comment: '授权书文件', nullable: true })
  authorizationFile: string;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 品牌配置
 */
@Entity('brand_conf')
export class BrandConfEntity extends BaseEntity {
  @Column({ comment: '品牌id', length: 100 })
  brandId: string;

  @Column({ comment: '小程序 id', nullable: true })
  weappId: string;

  @Column({ comment: '小程序secert', type: 'date', nullable: true })
  weappSecert: string;
}

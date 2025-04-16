import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 品牌配置
 */
@Entity('brand_conf')
export class BrandConfEntity extends BaseEntity {
  @Column({ comment: '品牌id' })
  brandId: number;

  @Column({ comment: '小程序 appId', nullable: true })
  appid: string;

  @Column({ comment: 'secret', nullable: true })
  secret: string;

  @Column({ comment: '公众号 appId', nullable: true })
  mpAppid: string;

  @Column({ comment: '公众号 secret', nullable: true })
  mpSecret: string;

  // todo 需要增加微信支付的配置内容
}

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
  appId: string;

  @Column({ comment: 'secret', nullable: true })
  secret: string;

  @Column({ comment: 'youzan kdt_id', nullable: true })
  youzanKdtId: string;

  @Column({ comment: '公众号 appId', nullable: true })
  mpAppId: string;

  @Column({ comment: '公众号 secret', nullable: true })
  mpSecret: string;

  @Column({ comment: '商户 id', nullable: true })
  mchid: string;

  @Column({ comment: '商户 publicKey', nullable: true })
  publicKey: string;

  @Column({ comment: '商户 privateKey', nullable: true })
  privateKey: string;

  @Column({ comment: 'apiV3Key', nullable: true })
  apiV3Key: string;

  @Column({ comment: '开屏图', nullable: true })
  splashScreen: string;

  @Column({ comment: '主背景图', nullable: true })
  mainBg: string;

  @Column({ comment: 'logo图', nullable: true })
  logo: string;

  @Column({ comment: '域名', nullable: true })
  domain: string;

  @Column({
    comment: '美丽俱乐部地址(员工票换取商城会话的基底地址,签票接口返回)',
    nullable: true,
  })
  mallBaseUrl: string;

  @Column({ comment: '客服电话', nullable: true })
  servicePhone: string;

  @Column({ comment: '客服邮箱', nullable: true })
  serviceEmail: string;

  @Column({ comment: '客服链接', nullable: true })
  serviceLink: string;

  @Column({ comment: '企业微信客服 corpId', nullable: true })
  corpId: string;

  @Column({ comment: '积分关联模式 0-不关联 1-关联', default: 0 })
  isScoreLinked: number;

  @Column({ comment: '绑定关系查询接口渠道标识(如 meishifen)', nullable: true })
  boundApiChannel: string;

  @Column({ comment: '是否删除', default: 0 })
  isDeleted: number;
}

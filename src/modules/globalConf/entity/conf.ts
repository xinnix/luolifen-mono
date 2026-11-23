import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 品牌配置
 */
@Entity('conf_conf')
export class ConfConfEntity extends BaseEntity {
  @Column({ comment: '经销商自动收货时长（天）' })
  confirmTransferInDays: number;
  @Column({ comment: '销售积分是否用户扫码后获得' })
  isAddSalerPointAfterUserGet: number;
  @Column({ comment: '导购关联模式 0-不关联 1-关联', default: 0 })
  isGuideLinkedMode: number;
  @Column({
    comment: '美导扫码记录业绩距离限制（米），0表示不限制',
    default: 800,
  })
  guidePerformanceDistanceLimit: number;
  @Column({
    comment:
      '美导登记业绩天数限制（顾客扫码领取积分后N天×24小时内可登记，滚动72小时口径，0表示不限制）',
    default: 3,
  })
  guidePerformanceRecordDays: number;
  @Column({ comment: '区域经销商高库存阈值', default: 1000 })
  regionalDealerHighStockThreshold: number;
  @Column({ comment: '区域经销商低库存阈值', default: 100 })
  regionalDealerLowStockThreshold: number;
  @Column({ comment: '门店高库存阈值', default: 500 })
  storeHighStockThreshold: number;
  @Column({ comment: '门店低库存阈值', default: 50 })
  storeLowStockThreshold: number;
  @Column({ comment: '产品滞销天数阈值', default: 30 })
  productSlowMovingDaysThreshold: number;

  @Column({ comment: '产品退货期限', default: 270 })
  productReturnDaysThreshold: number;

  @Column({
    comment: '产品积分期限（天），超过期限后扫码无法积分和记录业绩',
    default: 1095,
  })
  productPointsValidityDays: number;

  @Column({ comment: '客服电话', nullable: true })
  customerServicePhone: string;

  @Column({ comment: '客服微信链接', nullable: true })
  customerServiceWechatLink: string;

  @Column({ comment: '企业id', nullable: true })
  corpId: string;

  @Column({ comment: '企业密钥', nullable: true })
  corpSecret: string;

  @Column({ comment: '企业微信应用 id', nullable: true })
  agentId: string;

  @Column({ comment: '商城appid', nullable: true })
  shopAppid: string;

  @Column({ comment: '商城链接', nullable: true })
  shopLink: string;

  @Column({ comment: '商城头图', nullable: true })
  shopBannerImg: string;
}

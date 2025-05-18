import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 商品信息
 */
@Entity('goods_goods')
export class GoodsGoodsEntity extends BaseEntity {
  @Index()
  @Column({ comment: '名称', length: 255 })
  name: string;

  @Column({ comment: '描述', type: 'text', nullable: true })
  description: string;

  @Column({ comment: '类型0实物1虚拟', default: 0 })
  type: number;

  @Column({ comment: '主图 w255 h312', nullable: true })
  mainPic: string;

  @Column({ comment: '方图', nullable: true })
  squarePic: string;

  @Column({ comment: '详情图 w344', nullable: true })
  detailPic: string;

  @Column({ comment: '现金价格 单位：分', type: 'int', default: 0 })
  price: number;

  @Column({ comment: '花费现金 单位：分', type: 'int', default: 0 })
  costCash: number;

  @Column({ comment: '花费积分', type: 'int', default: 0 })
  costPoints: number;

  @Column({ comment: '库存量', type: 'int', default: 0 })
  stock: number;

  @Column({ comment: '启用状态', dict: ['禁用', '启用'], default: 1 })
  status: number;

  @Column({ comment: '支付方式', type: 'simple-array' })
  payType: string[];

  @Column({ comment: '是否精选', default: false })
  isRecommend: boolean;

  // 是否可积分兑换
  @Column({ comment: '是否可积分兑换', default: 0 })
  pointsEnabled: number;
}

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

  @Column({ comment: '类型0实物 1虚拟', default: 0 })
  type: number;

  @Column({ comment: '关联卡卷', nullable: true })
  couponId: number;

  @Column({ comment: '主图 w255 h312', nullable: true })
  mainPic: string;

  @Column({ comment: '方图', nullable: true })
  squarePic: string;

  @Column({ comment: '详情图 w344', nullable: true })
  detailPic: string;

  @Column({ comment: '现金价格 单位：分', type: 'int', default: 0 })
  price: number;

  @Column({ comment: '成本价 单位：分', type: 'int', default: 0 })
  cost: number;

  @Column({ comment: '花费现金 单位：分', type: 'int', default: 0 })
  costCash: number;

  @Column({ comment: '花费积分', type: 'int', default: 0 })
  costPoints: number;

  @Column({ comment: '库存量', type: 'int', default: 0 })
  stock: number;

  @Column({ comment: '是否启用库存管理', default: false })
  stockEnabled: boolean;

  @Column({ comment: '启用状态', dict: ['禁用', '启用'], default: 1 })
  status: number;

  @Column({ comment: '支付方式 0积分兑换 1现金购买 2混合支付', default: 0 })
  payType: number;

  @Column({ comment: '礼品类型 0普通 1产品专家', default: 0 })
  targetType: number;

  @Column({ comment: '是否精选', default: false })
  isRecommend: boolean;

  @Column({ comment: '所属品牌', nullable: true })
  brandId: number;

  appId: string;

  @Column({ comment: '发货方式 0发货给门店(自提) 1发货给用户(邮寄)', dict: ['发货给门店', '发货给用户'], default: 0 })
  pickupType: number;

  // 是否可积分兑换
  @Column({ comment: '是否可积分兑换', default: 0 })
  pointsEnabled: number;

  @Column({ comment: '是否可现金购买', default: 0 })
  cashEnabled: number;

  @Column({ comment: '是否可混合支付', default: 0 })
  mixedEnabled: number;

  @Column({ comment: '是否被删除', default: false })
  isDeleted: boolean;
}

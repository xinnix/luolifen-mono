import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 订单信息
 */
@Entity('order_order')
export class OrderOrderEntity extends BaseEntity {
  @Index()
  @Column({ comment: '订单号', length: 50 })
  orderNum: string;

  @Column({ comment: '名称', length: 50 })
  name: string;
  @Column({ comment: '描述', length: 50 })
  description: string;

  @Index()
  @Column({ comment: '关联用户ID' })
  userId: number;

  @Column({ comment: '原价', type: 'int', default: 0 })
  price: number;

  @Column({ comment: '优惠金额', type: 'int', default: 0 })
  discount: number;

  @Column({ comment: '积分数量', type: 'int', default: 0 })
  points: number;

  @Column({ comment: '现金数量', type: 'int', default: 0 })
  cash: number;

  @Column({
    comment: '订单状态',
    dict: ['待支付', '已支付', '已发货', '已完成', '已取消'],
    default: 0,
  })
  status: number;

  @Column({ comment: '负责兑换的经销商', nullable: true })
  dealerId: number;

  @Column({ comment: '负责兑换的经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '商品类型', dict: ['实物', '虚拟'], default: 0 })
  goodsType: number;

  @Column({
    comment: '领取的方式 到店 邮寄',
    dict: ['pickup', 'express'],
    default: 'pickup',
  })
  pickupType: string;

  @Column({ comment: '支付方式', dict: ['积分', '现金'], default: 0 })
  payType: number;

  @Column({ comment: '积分池 0购买 1销售', default: 0 })
  pointsPool: number;

  @Column({ comment: '领取的地址', nullable: true })
  address: string;

  @Column({ comment: '联系方式', nullable: true })
  contact: string;

  @Column({ comment: '联系电话', nullable: true })
  phone: string;

  @Column({ comment: '物流单号', nullable: true })
  logisticsNumber: string;

  @Column({ comment: '物流公司', nullable: true })
  logisticsCompany: string;

  @Column({ comment: '核销码', nullable: true })
  verifyCode: string;

  @Column({ comment: '核销时间', nullable: true })
  verifyTime: Date;

  @Column({ comment: '核销人Id', nullable: true })
  verifyUserId: number;

  @Column({ comment: '核销人名称', nullable: true })
  verifyUserName: string;

  @Column({ comment: '发货时间', nullable: true })
  sendTime: Date;

  @Column({ comment: '发货人Id', nullable: true })
  sendUserId: number;

  @Column({ comment: '发货人名称', nullable: true })
  sendUserName: string;

  @Column({ comment: '确认收货时间', nullable: true })
  confirmTime: Date;

  @Column({ comment: 'AppId', nullable: true })
  appId: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '二维码', nullable: true, type: 'text' })
  qrCode: string;

  //礼品详情
  @Column({ comment: '礼品详情', type: 'simple-json' })
  goodsInfo: {
    id: number;
    name: string;
    image: string;
    type: number;
    count: number;
    costPoints: number;
    totalPoints: number;
    price: number;
    brandId: number;
  }[];
}

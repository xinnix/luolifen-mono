import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 心愿单
 */
@Entity('wish_wish')
export class WishWishEntity extends BaseEntity {
  //appid
  @Column({ comment: 'appId' })
  appId: string;

  //openid
  @Column({ comment: 'userId' })
  userId: number;

  //商品id
  @Column({ comment: 'goodsId' })
  goodsId: string;

  //商品名称
  @Column({ comment: 'costPoint' })
  costPoints: number;

  //商品图片
  @Column({ comment: 'goodsImage' })
  goodsImage: string;

  //助力人员
  @Column({ comment: 'helper', type: 'simple-json' })
  helpers: [
    {
      helperId: number;
      userName: string;
      userImage: string;
      helpType: string;
      helpTime: Date;
      helpPoints: number;
    }
  ];

  //状态
  @Column({ comment: 'status' })
  status: number;

  //创建时间
  @Column({ comment: 'createTime' })
  createTime: Date;

  //更新时间
  @Column({ comment: '完成时间' })
  finishTime: Date;

  //当前积分
  @Column({ comment: 'currentPoints' })
  currentPoints: number;
}

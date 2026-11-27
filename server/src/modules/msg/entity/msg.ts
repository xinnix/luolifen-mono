import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 商品信息
 */
@Entity('msg_msg')
export class MsgMsgEntity extends BaseEntity {
  @Column({ comment: '标题' })
  title: string;

  @Column({ comment: '描述', nullable: true })
  description: string;

  @Column({ comment: '类型 积分 ', nullable: true })
  type: string;

  @Column({ comment: '用户id', nullable: true })
  userId: number;

  @Column({ comment: 'appId', nullable: true })
  appId: string;

  @Column({ comment: '状态 0未读 1已读', default: 0 })
  status: number;

  @Column({ comment: '数值', default: 0 })
  value: number;
}

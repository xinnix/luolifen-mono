import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 助力类型
 */
@Entity('wish_help')
export class WishHelpEntity extends BaseEntity {
  @Column({ comment: '名称' })
  name: string;

  @Column({ comment: '图片' })
  image: string;

  @Column({ comment: '积分' })
  points: number;

  @Column({ comment: '状态' })
  status: number;

  @Column({ comment: '代码' })
  code: string;

  @Column({ comment: '创建时间' })
  createTime: Date;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 商品信息
 */
@Entity('poster_poster')
export class PosterPosterEntity extends BaseEntity {
  @Column({ comment: '标题', length: 255 })
  title: string;

  @Column({ comment: '媒体类型 1:图文 2:视频 3:公众号', nullable: true })
  type: number;

  @Column({
    comment: '展示方式 1 弹窗 2 首页大图轮播 3首页底部横幅 ',
    nullable: true,
  })
  showType: number;

  @Column({ comment: '主图', nullable: true })
  mainPic: string;

  @Column({ comment: '跳转链接', nullable: true })
  link: string;

  @Column({ comment: '排序', default: 0 })
  sort: number;

  @Column({ comment: '是否启用', default: 1 })
  status: number;

  @Column({ comment: '品牌', nullable: true })
  brandId: number;

  @Column({ comment: 'appId', nullable: true })
  appId: string;
}

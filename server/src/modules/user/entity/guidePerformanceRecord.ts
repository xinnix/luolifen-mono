import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分账户
 */
@Entity('user_guide_performance_record')
export class UserGuidePerformanceRecordEntity extends BaseEntity {
  @Column({ comment: '美导id' })
  guideId: number;

  @Column({ comment: 'code', nullable: true })
  code: string;

  @Column({ comment: 'code', nullable: true })
  productId: number;

  @Column({ comment: 'code', nullable: true })
  productName: string;

  @Column({ comment: 'code', nullable: true })
  brandId: number;

  @Column({ comment: 'code', nullable: true })
  brandName: string;

  @Column({ comment: '扫码坐标 经度', nullable: true })
  longitude: string;

  @Column({ comment: '扫码坐标 纬度', nullable: true })
  latitude: string;
}

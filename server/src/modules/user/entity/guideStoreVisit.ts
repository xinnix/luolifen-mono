import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 美导巡店签到记录
 * (guideId, storeId, visitDate) 唯一：同一美导同一门店同一天只记一次，
 * visitDate 为 UTC+8 日桶 YYYY-MM-DD，visitedAt 为精确签到时刻。
 */
@Entity('guide_store_visit')
@Index(
  'uk_guide_store_visit_guide_store_date',
  ['guideId', 'storeId', 'visitDate'],
  { unique: true }
)
export class GuideStoreVisitEntity extends BaseEntity {
  @Index()
  @Column({ comment: '美导id(user_guide.id)' })
  guideId: number;

  @Index()
  @Column({ comment: '门店id(dealer_dealer.id,isStore=1)' })
  storeId: number;

  @Index()
  @Column({ comment: '巡店日期 YYYY-MM-DD（UTC+8 日桶）', length: 10 })
  visitDate: string;

  @Column({ comment: '精确签到时刻', type: 'datetime' })
  visitedAt: Date;

  @Column({
    comment: '上报纬度',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  latitude: number;

  @Column({
    comment: '上报经度',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  longitude: number;

  @Column({ comment: '距门店距离（米，门店无坐标时为空）', nullable: true })
  distanceMeters: number;

  @Column({ comment: '签到来源', length: 20, default: 'CHECKIN' })
  source: string;
}

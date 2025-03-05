import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 积分规则
 */
@Entity('points_rule')
export class PointsRuleEntity extends BaseEntity {
  @Column({
    comment: '产品类型',
    dict: ['电子产品', '日用品', '食品'],
    default: 0,
  })
  productType: number;

  @Column({ comment: '积分值' })
  pointsValue: number;

  @Column({ comment: '规则说明', nullable: true })
  ruleDescription: string;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 品牌序列号水位
 *
 * 码包生成时在批次创建阶段原子预分配序列号区间，根治并发批次序列号重复：
 * UPDATE ... SET nextSequence = LAST_INSERT_ID(nextSequence + 数量)
 * 分配区间 = [分配前水位 + 1, 分配后水位]，行锁保证并发分配串行。
 */
@Entity('item_code_brand_sequence')
export class ItemCodeSequenceEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ comment: '品牌ID' })
  brandId: number;

  // 序列号空间 36^6-1≈21.8亿超出 int4，必须用 bigint；mysql2 读出为 string，使用处需 Number()
  @Column({
    type: 'bigint',
    comment: '最近一次分配的区间终点（下次分配从 自身+1 开始）',
    default: 0,
  })
  nextSequence: string;
}

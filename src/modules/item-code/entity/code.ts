import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 码信息
 */
@Entity('item_code_code')
export class ItemCodeCodeEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ comment: '码值', length: 255 })
  codeValue: string;

  @Column({ comment: '类型', dict: ['小码', '中码', '大码'], default: 0 })
  type: number;

  @Column({ comment: '状态', dict: ['未使用', '已绑定'], default: 0 })
  status: number;

  @Index()
  @Column({ comment: '生成批次ID' })
  batchId: number;

  @Index()
  @Column({ comment: '关联产品ID' })
  productId: number;

  @Index()
  @Column({ comment: '关联品牌ID' })
  brandId: number;
}

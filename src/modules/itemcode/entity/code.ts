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

  @Column({
    comment: '类型',
    dict: ['产品码', '二级包装', '三级包装'],
    default: 0,
  })
  type: number;

  @Column({ comment: '状态', dict: ['未使用', '已绑定'], default: 0 })
  status: number;

  @Index()
  @Column({ comment: '生成批次ID' })
  batchId: number;

  @Column({ comment: '关联产品ID', nullable: true })
  productId: number;

  @Column({ comment: '关联产品名称', nullable: true })
  productName: string;

  @Index()
  @Column({ comment: '关联品牌ID' })
  brandId: number;

  @Column({ comment: '关联品牌名称', nullable: true })
  brandName: string;

  @Column({ comment: '关联箱码', nullable: true, length: 255, default: null })
  relatedBoxCode: string;

  @Column({
    comment: '箱码是否拆包',
    nullable: true,
    length: 255,
    default: null,
  })
  boxCodePackStatus: string;

  @Column({
    comment: '所含产品数量',
    default: 1,
  })
  productQuantity: number;

  @Column({
    type: 'json',
    comment: '元数据',
    nullable: true,
    default: () => 'null',
  })
  metadata: Record<string, any>;
}

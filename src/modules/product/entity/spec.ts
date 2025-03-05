import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 规格信息
 */
@Entity('product_spec')
export class ProductSpecEntity extends BaseEntity {
  @Index()
  @Column({ comment: '规格名称', length: 255 })
  name: string;

  @Column({
    comment: '规格类型',
    dict: ['下拉选择', '输入框', '图片选择'],
    default: 0,
  })
  type: number;

  @Column({ comment: '可选值', type: 'json', nullable: true })
  options: any;

  @Column({ comment: '排序号', default: 0 })
  order: number;
}

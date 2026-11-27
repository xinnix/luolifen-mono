import { BaseEntity } from '@cool-midway/core';
import { Column, Entity, Index } from 'typeorm';

/**
 * 产品标签
 */
@Entity('product_tag')
export class ProductTagEntity extends BaseEntity {
  @Index()
  @Column({ comment: '标签名称', length: 50 })
  name: string;

  @Column({ comment: '热度', default: 0 })
  heat: number;

  @Column({ comment: '状态 0:禁用 1:启用', default: 1 })
  status: number;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 品牌信息
 */
@Entity('brand_brand')
export class BrandBrandEntity extends BaseEntity {
  @Index()
  @Column({ comment: '名称', length: 100 })
  name: string;

  @Column({ comment: 'Logo', nullable: true })
  logo: string;

  @Column({ comment: '成立时间', type: 'date', nullable: true })
  foundingDate: Date;

  @Column({ comment: '官网链接', nullable: true })
  websiteLink: string;

  @Column({ comment: '描述', type: 'text', nullable: true })
  description: string;

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;

  @Column({ comment: '排序（数值越小越靠前，小程序品牌墙/客服品牌选择按此排序）', default: 0 })
  sortOrder: number;

  @Column({ comment: '码值前缀', default: 'A' })
  codePrefix: string;

  @Column({ comment: '主题编码（关联 brand_theme.code，空 = 默认主题）', length: 50, nullable: true })
  themeCode: string;

  @Column({ comment: '是否删除', default: 0 })
  isDeleted: number;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 品牌主题（主题名 + 唯一编码 + 色板，小程序内容主色随品牌切换的配置源）
 * 渐变/阴影/rgb 三元组不入库，由客户端按 primaryColor 系派生
 */
@Entity('brand_theme')
export class BrandThemeEntity extends BaseEntity {
  @Column({ comment: '主题名称', length: 50 })
  name: string;

  @Index({ unique: true })
  @Column({ comment: '主题唯一编码', length: 50 })
  code: string;

  @Column({ comment: '主色', length: 20, default: '#C67C5C' })
  primaryColor: string;

  @Column({ comment: '主色深端（按压态/渐变深端/积分数字深色）', length: 20, default: '#B5695D' })
  primaryColorDark: string;

  @Column({ comment: '主色浅端（装饰渐变用）', length: 20, default: '#E89B7A' })
  primaryColorLight: string;

  @Column({ comment: '主色浅底', length: 20, default: '#F9F4F2' })
  primaryBg: string;

  @Column({ comment: '主色浅底描边', length: 20, default: '#E8D8D0' })
  primaryBorder: string;

  @Column({ comment: '积分数字色', length: 20, default: '#C67C5C' })
  points: string;

  @Column({ comment: '排序', default: 0 })
  sortOrder: number;

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;
}

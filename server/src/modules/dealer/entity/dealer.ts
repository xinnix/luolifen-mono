import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 经销商信息
 */
@Entity('dealer_dealer')
export class DealerDealerEntity extends BaseEntity {
  @Column({ comment: '名称', length: 255 })
  name: string;

  @Column({
    comment: '级别',
    dict: ['总部', '地区', '门店'],
    default: 1,
  })
  level: number;

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;

  @Column({ comment: '地址', length: 255, nullable: true })
  address: string;

  @Column({ comment: '省', length: 255, nullable: true })
  province: string;

  @Column({ comment: '市', length: 255, nullable: true })
  city: string;

  @Column({ comment: '区', length: 255, nullable: true })
  district: string;

  @Column({
    comment: '详细地址（已废弃，统一使用 address，列保留）',
    length: 255,
    nullable: true,
  })
  detailAddress: string;

  @Column({ comment: '销售区域', nullable: true })
  salesArea: string;

  @Column({ comment: '坐标', type: 'simple-array', nullable: true })
  coordinates: string[];

  @Column({ comment: '联系人', nullable: true })
  contact: string;
  @Column({ comment: '电话', length: 20, nullable: true })
  phone: string;

  @Index()
  @Column({ comment: '上级ID', nullable: true })
  parentId: number;

  @Column({ comment: '代理品牌', nullable: true, type: 'simple-array' })
  brandIds: string[];

  @Column({ comment: '是否是门店 0:否 1:是', default: 0 })
  isStore: number;

  @Column({ comment: '注册码', nullable: true })
  registerCode: string;

  @Column({ comment: '经销商编号', nullable: true, unique: true })
  dealerCode: string;

  @Column({ comment: '是否是导入', default: 0 })
  isImport: number;

  @Column({ comment: '是否被删除', default: 0 })
  isDeleted: number;

  @Column({ comment: '是否抖音共管店 0:否 1:是', default: 0 })
  isCoManaged: number;

  @Column({ comment: '是否战略店 0:否 1:是', default: 0 })
  isStrategicStore: number;

  @Column({ comment: '是否连锁店 0:否 1:是', default: 0 })
  isChainStore: number;

  @Column({ comment: '连锁店名称', length: 255, nullable: true })
  chainStoreName: string;
}

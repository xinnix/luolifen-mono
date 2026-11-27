import { BaseEntity, transformerJson } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 检测报告项
 */
export interface ProductBatchReport {
  // 报告名称（展示用）
  name: string;
  // 报告图片地址
  url: string;
}

/**
 * 产品批次（区别于「码生成批次」item_code_batch）
 * 一个批次对应一个产品货号，可挂多份检测报告（图片）；
 * 由运营在后台逐箱指派：批次绑定到封箱日志(箱)，并扇出写入箱内所有码的 productBatchId。
 */
@Entity('item_code_product_batch')
export class ItemCodeProductBatchEntity extends BaseEntity {
  @Index()
  @Column({ comment: '批次号', length: 100 })
  batchNo: string;

  @Index()
  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;

  @Index()
  @Column({ comment: '产品ID', nullable: true })
  productId: number;

  @Column({ comment: '产品名称', nullable: true })
  productName: string;

  @Column({ comment: '产品货号', nullable: true })
  catNumber: string;

  @Column({
    comment: '检测报告列表',
    type: 'json',
    nullable: true,
    transformer: transformerJson,
  })
  reports: ProductBatchReport[];

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '是否删除 0-否 1-是', default: 0 })
  isDeleted: number;
}

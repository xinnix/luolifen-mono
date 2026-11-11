import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 验真伪扫码流水(每次扫码一条)
 * 与 item_code_verify_log(按码汇总,一码一行)互补:
 * - 汇总行:验真列表页展示、次数统计(既有逻辑,不动)
 * - 流水行:轨迹页逐次展示"谁在何时扫了这个码、真假结果"
 * 身份/昵称采用扫码时刻快照落库,读取无需联表且抗用户数据重置
 */
@Index('idx_item_code_verify_flow_code_time', ['code', 'verifyTime'])
@Entity('item_code_verify_flow')
export class ItemCodeVerifyFlowEntity extends BaseEntity {
  @Column({ comment: '一物一码(明文码值,同 item_code_code.codeValue)' })
  code: string;

  // 扫码记录列表按时间范围过滤/排序的主索引(复合索引左侧是 code,服务不了该场景)
  @Index('idx_item_code_verify_flow_verify_time', ['verifyTime'])
  @Column({ comment: '本次验真时间', type: 'datetime' })
  verifyTime: Date;

  @Column({ comment: '本次验真结果0-假1-真', default: 0 })
  verifyResult: number;

  @Index()
  @Column({ comment: '扫码人用户ID(user_info.id),NULL=未登录', nullable: true })
  userId: number;

  @Column({
    comment: '扫码人身份快照 user-普通用户 expert-美容师 guide-美导',
    nullable: true,
  })
  identity: string;

  @Column({ comment: '扫码人昵称快照', nullable: true })
  userNickName: string;

  @Column({ comment: '产品ID(验真失败时可能为空)', nullable: true })
  productId: number;

  @Column({ comment: '产品名称', nullable: true })
  productName: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ comment: '品牌名称', nullable: true })
  brandName: string;

  @Column({
    comment: '经度',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  longitude: number;

  @Column({
    comment: '纬度',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  latitude: number;

  // 以下三列由高德逆地理编码异步回填(queue/geocode.ts),坐标为空或解析失败时为空
  @Column({
    comment: '扫码省(高德逆地理编码,坐标为空或解析失败时为空)',
    length: 64,
    nullable: true,
  })
  province: string;

  @Column({ comment: '扫码市(直辖市时高德city为空,回落取省)', length: 64, nullable: true })
  city: string;

  @Column({ comment: '扫码区', length: 64, nullable: true })
  district: string;
}

import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分账户（按品牌与账户类型隔离：
 * - accountType=0 用户账户（购买积分池）：一个用户每个品牌一条
 * - accountType=1 美容师账户（销售积分池）：一个美容师每个品牌一条
 * 同一人既是消费者又是美容师时，同一品牌下可有 0/1 两条独立账户，互不混池）
 */
@Entity('user_account')
@Index('uk_user_brand_type', ['userId', 'brandId', 'accountType'], {
  unique: true,
})
// 按手机号关联导入挂起账户的查询索引：
// 若非独特，SERIALIZABLE 下对无索引列的条件查询会退化全表/next-key 锁，并发扫码互相阻塞甚至死锁
@Index('idx_user_account_phone_brand_type', ['phone', 'brandId', 'accountType'])
export class UserAccountEntity extends BaseEntity {
  @Column({ comment: '用户ID（未注册时为空，注册授权手机号后回填）', nullable: true })
  userId: number;

  @Column({ comment: '品牌ID' })
  brandId: number;

  @Column({ comment: '账户类型 0用户账户 1美容师账户', default: 0 })
  accountType: number;

  @Column({ comment: '姓名（后台新增时录入，未关联时作为显示名）', nullable: true })
  name: string;

  @Column({ comment: '手机号', nullable: true })
  phone: string;

  @Column({ comment: '是否关联小程序用户', default: 0 })
  isBound: number;

  @Column({ comment: '当前积分', default: 0 })
  currentPoints: number;

  @Column({ comment: '累计积分', default: 0 })
  totalPoints: number;

  @Column({ comment: '销售积分', default: 0 })
  salePoints: number;

  @Column({ comment: '累计销售积分', default: 0 })
  totalSalePoints: number;

  @Column({ comment: '所属经销商ID', nullable: true })
  dealerId: number;

  @Column({ comment: '所属经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '绑定美容师ID（userId）', nullable: true })
  boundExpertId: number;

  @Column({ comment: '绑定美容师名称', nullable: true })
  boundExpertName: string;
}

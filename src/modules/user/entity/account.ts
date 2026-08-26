import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分账户（按品牌隔离：一个用户每个品牌一条账户）
 */
@Entity('user_account')
@Index(['userId', 'brandId'], { unique: true })
export class UserAccountEntity extends BaseEntity {
  @Column({ comment: '用户ID（未注册时为空，注册授权手机号后回填）', nullable: true })
  userId: number;

  @Column({ comment: '品牌ID' })
  brandId: number;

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

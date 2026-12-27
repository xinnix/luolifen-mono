import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 美容师
 */
@Entity('user_expert')
export class UserExpertEntity extends BaseEntity {
  @Column({ comment: 'openid', nullable: true })
  openid: string;

  @Index({ unique: true })
  @Column({ comment: '编号', nullable: true })
  salerCode: string;

  @Column({ comment: '姓名', nullable: true })
  name: string;

  @Column({ comment: '微信昵称', nullable: true })
  nickName: string;

  @Column({ comment: '手机号', nullable: true })
  phone: string;

  @Column({ comment: '地区', nullable: true })
  area: string;

  @Column({ comment: '详细地址', nullable: true })
  address: string;

  @Column({ comment: '所属经销商', nullable: true })
  dealerName: string;

  @Column({ comment: '所属经销Id', nullable: true })
  dealerId: number;

  @Column({ comment: '所属门店', nullable: true })
  storeName: string;

  /**
   * 所属门店ID,指向 dealer_dealer.id 且该行 isStore=1;
   * 与 dealerId(历史同步字段,语义混杂)解耦,是按门店查美容师的唯一权威口径(P2 巡店名单/店长管店依赖)。
   * 新增/导入/迁移时随门店写入;存量由 sql/expert_store_backfill.sql 按 storeName 回填,不中的走管理端人工指认。
   */
  @Index()
  @Column({
    comment: '所属门店ID(dealer_dealer.id,isStore=1)',
    nullable: true,
  })
  storeId: number;

  @Column({ comment: '帐号状态0禁用 1 启用', nullable: true })
  status: number;

  @Column({ comment: '申请时间', nullable: true })
  applyTime: string;

  @Column({ comment: '审核时间', nullable: true })
  auditTime: string;

  @Column({ comment: '积分', nullable: true })
  points: number;

  @Column({ comment: '零钱余额', nullable: true })
  money: number;

  @Column({ comment: '创建方式', nullable: true })
  createType: string;

  @Column({ comment: '创建人', nullable: true })
  createBy: string;

  @Index()
  @Column({
    comment: '关联管理员ID(按手机号回填,后台可指认;员工票与范围解析用)',
    nullable: true,
  })
  adminUserId: number;

  @Column({ comment: '是否删除', nullable: true })
  isDeleted: number;

  @Index()
  @Column({ comment: '人员主档ID(base_person.id)', nullable: true })
  personId: number;
}

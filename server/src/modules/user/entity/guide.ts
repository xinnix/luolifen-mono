import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 美导
 */
@Entity('user_guide')
export class UserGuideEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ comment: '业务员编号', nullable: true })
  guideCode: string;

  @Column({ comment: '业务员姓名', nullable: true })
  name: string;

  @Column({ comment: '手机号', nullable: true })
  phone: string;

  @Column({ comment: '所属经销商', nullable: true })
  dealerName: string;
  @Column({ comment: '所属经销Id', nullable: true })
  dealerId: number;

  @Column({
    comment: '归属品牌Id（导入时指定，管理端品牌筛选优先按此字段）',
    nullable: true,
  })
  brandId: number;

  @Column({ comment: '归属品牌名称', nullable: true })
  brandName: string;

  @Column({ comment: '帐号状态 0禁用 1 启用', nullable: true })
  status: number;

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

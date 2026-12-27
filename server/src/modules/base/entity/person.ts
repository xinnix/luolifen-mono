import { BaseEntity } from './base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 人员主档
 *
 * 一个人一条记录，只叠加映射：不替换 base_sys_user / staff_staff /
 * user_guide / user_expert / user_info 的旧主键，也不删旧字段。
 * 生产 synchronize=false，建表 SQL 见 sql/base_person_master_20261227.sql。
 */
@Entity('base_person')
export class BasePersonEntity extends BaseEntity {
  @Index()
  @Column({ comment: '姓名', nullable: true, length: 100 })
  name: string;

  /** 规范化后的 11 位手机号；存量有重复/共用号，暂不加唯一约束 */
  @Index()
  @Column({ comment: '手机号(规范化)', nullable: true, length: 20 })
  phone: string;

  @Column({
    comment: '手机号类型 personal个人号/shared公用号/unknown未知',
    default: 'unknown',
    length: 20,
  })
  phoneKind: string;

  @Column({ comment: '状态 1在职 0离职 2已合并', default: 1 })
  status: number;

  @Index()
  @Column({ comment: '已合并时指向保留的base_person.id', nullable: true })
  mergedIntoId: number;

  @Column({ comment: '备注', nullable: true, type: 'text' })
  remark: string;
}

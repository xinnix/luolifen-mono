import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 企微部门 id 持久化映射
 *
 * dealer_dealer.id 与企微部门 id 一对一绑定：同步建部门成功后落库，
 * 后续同步优先按 wecomDeptId 定位（改名/移动用 id 更新而非重建），
 * cleanup 删除部门后同步清理映射。
 * 生产建表 SQL 见 migrations/20261231120000_wecom_org_dept_map.sql。
 */
@Entity('wecom_org_dept_map')
@Index('uk_wecom_org_dept_map_dealer', ['dealerId'], { unique: true })
export class WecomOrgDeptMapEntity extends BaseEntity {
  @Column({ comment: '经销商/门店ID（dealer_dealer.id）' })
  dealerId: number;

  @Index('idx_wecom_org_dept_map_wecom_dept')
  @Column({ comment: '企业微信部门ID' })
  wecomDeptId: number;
}

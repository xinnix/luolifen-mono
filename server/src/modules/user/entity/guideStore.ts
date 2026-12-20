import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 美导下辖门店（多对多，可随时调整）
 * 一个美导可下辖多家门店，一家门店也可由多名美导负责（含总部美导）。
 */
@Entity('user_guide_store')
@Index('uk_user_guide_store_guide_store', ['guideId', 'storeId'], {
  unique: true,
})
export class UserGuideStoreEntity extends BaseEntity {
  @Index()
  @Column({ comment: '美导id(user_guide.id)' })
  guideId: number;

  @Index()
  @Column({ comment: '门店id(dealer_dealer.id,isStore=1)' })
  storeId: number;

  @Column({
    comment: '创建人（管理员账号id或姓名）',
    length: 64,
    nullable: true,
  })
  createBy: string;
}

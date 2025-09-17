import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 品牌配置
 */
@Entity('conf_conf')
export class ConfConfEntity extends BaseEntity {
  @Column({ comment: '经销商自动收货时长（天）' })
  confirmTransferInDays: number;
  @Column({ comment: '销售积分是否用户扫码后获得' })
  isAddSalerPointAfterUserGet: number;
}

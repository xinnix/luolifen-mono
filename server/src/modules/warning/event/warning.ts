import { Inject, Logger } from '@midwayjs/core';
import { CoolEvent, CoolEventManager, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, IsNull, LessThan, Not, Repository } from 'typeorm';
import { WarningWarningEntity } from '../entity/warning';
import { ILogger } from '@midwayjs/logger';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysUserService } from '../../base/service/sys/user';
import { MallOutboxService } from '../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../mall/open_mall_contract';
/**
 * 库存事件处理服务
 */

@CoolEvent()
export class InventoryWarningEvent {
  @InjectEntityModel(WarningWarningEntity)
  warningWarningEntity: Repository<WarningWarningEntity>;
  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;
  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;
  @Logger()
  logger: ILogger;
  @Inject()
  baseSysUserService: BaseSysUserService;
  @Inject()
  coolEventManager: CoolEventManager;
  @Inject()
  mallOutboxService: MallOutboxService;

  @Event('warning.create')
  async warning(data: any) {
    const { dealerId, warningType, detail, level = 3, meta } = data;
    await this.generateWarning(dealerId, warningType, detail, level, meta);
  }

  //产生预警的私有方法
  private async generateWarning(
    dealerId: number,
    warningType: string,
    detail: string,
    level = 3,
    meta?: any
  ) {
    const dealer = await this.dealerDealerEntity.findOne({
      where: { id: dealerId },
    });
    // 经销商已删除/不存在时预警仍落库(名称留空),发件箱走无品牌路由
    const dealerName = dealer?.name || '';
    const brandId = this.firstBrandId(dealer);
    await this.warningWarningEntity.save({
      dealerId,
      dealerName,
      warningType,
      detail,
      level,
      status: 0,
      triggerTime: new Date(),
      meta,
    });
    // 事件发件箱:预警产生(统一落库点一处埋点覆盖全部预警来源;
    // 事件系统不可用不阻断预警主流程,emit 内部已兜底)
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.STOCK_WARNING_CREATED,
      payload: {
        brandId,
        dealerId,
        dealerName,
        warningType,
        detail,
        level,
      },
      brandId,
      relatedType: 'warning',
      dedupeKey: `warning-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
    });
    // todo 根据各种情况推送预警信息给相应人员
    this.logger.info('发送企业微信消息');
    const recverIds = await this.baseSysUserService.getUserIdsByRoleLabel(
      'luolifen_op'
    );
    const recvers = await this.baseSysUserEntity.find({
      where: {
        id: In(recverIds),
        qywxUserId: Not(IsNull()),
      },
    });
    const qywxUserIds = recvers.map(item => item.qywxUserId);
    this.coolEventManager.emit('msg.qywx.send', {
      userIds: qywxUserIds.join('|'),
      msg: dealerName + '-' + detail,
    });
  }

  /**
   * 经销商第一个代理品牌 id(事件路由用;经销商不存在或未配置代理品牌返回 0,
   * 发件箱按 0 找不到凭据时自然跳过落行)
   */
  private firstBrandId(dealer: DealerDealerEntity | null): number {
    const ids = (dealer?.brandIds || [])
      .map(e => parseInt(String(e), 10))
      .filter(e => !isNaN(e));
    return ids[0] ?? 0;
  }
}

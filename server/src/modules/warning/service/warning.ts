import { Inject, Logger, Provide } from '@midwayjs/core';
import { BaseService, CoolEventManager } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { ILogger } from '@midwayjs/logger';
import { In, IsNull, Not, QueryRunner, Repository } from 'typeorm';
import { WarningWarningEntity } from '../entity/warning';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { BaseSysUserService } from '../../base/service/sys/user';
import { MallOutboxService } from '../../mall/service/outbox';
import {
  OUTBOX_EVENT_TYPES,
  WARNING_KIND_MAP,
} from '../../mall/open_mall_contract';

/**
 * 库存预警信息。
 *
 * createWarning 是预警落库 + 事件发件箱的唯一入口：业务服务直接调用，
 * 不再经即发即忘事件总线；有业务 queryRunner 时同一事务写预警行和发件箱行，
 * 没有时自开本地事务保证两行同生共死。
 */
@Provide()
export class WarningWarningService extends BaseService {
  @InjectEntityModel(WarningWarningEntity)
  warningWarningEntity: Repository<WarningWarningEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  baseSysUserService: BaseSysUserService;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Inject()
  coolEventManager: CoolEventManager;

  @Logger()
  logger: ILogger;

  /**
   * 创建预警并写发件箱（stock.warning_created）。
   * 目标商城凭据/地址未就绪时发件箱仍落行，由派发器重试/死信，不阻断业务。
   * productName 可选透传（stock 调用点已知产品名时带上，商城任务标题/去重用）。
   */
  async createWarning(data: {
    dealerId: number;
    warningType: string;
    detail: string;
    level?: number;
    meta?: any;
    productName?: string;
    queryRunner?: QueryRunner;
  }): Promise<WarningWarningEntity | null> {
    const {
      dealerId,
      warningType,
      detail,
      level = 3,
      meta,
      productName,
      queryRunner,
    } = data;
    let ownRunner: QueryRunner | undefined;
    if (!queryRunner) {
      ownRunner =
        this.warningWarningEntity.manager.connection.createQueryRunner();
      await ownRunner.connect();
      await ownRunner.startTransaction();
    }
    const runner = queryRunner || ownRunner;
    const manager = runner ? runner.manager : this.warningWarningEntity.manager;

    let saved: WarningWarningEntity | null = null;
    let dealerName = '';
    try {
      const dealer = await manager
        .getRepository(DealerDealerEntity)
        .findOne({ where: { id: dealerId } });
      dealerName = dealer?.name || '';
      const brandId = this.firstBrandId(dealer);

      saved = await manager.getRepository(WarningWarningEntity).save({
        dealerId,
        dealerName,
        warningType,
        detail,
        level,
        status: 0,
        triggerTime: new Date(),
        meta,
      });

      // M3-P0 契约对齐：id String() 化、dealerExternalId/warningKind 键名、补 dealerPath；
      // warningKind 值域映射（商城 enum LOW/HIGH/MIXED_SELL），映射不到的原样透传 → 商城死信并留值
      await this.mallOutboxService.emit({
        type: OUTBOX_EVENT_TYPES.STOCK_WARNING_CREATED,
        payload: {
          brandId,
          warningId: String(saved.id),
          dealerExternalId: dealerId,
          dealerPath: [dealerId],
          dealerName,
          warningType,
          warningKind: WARNING_KIND_MAP[warningType] ?? warningType,
          productName,
          detail,
          level,
        },
        brandId,
        relatedType: 'warning',
        relatedId: saved.id,
        dedupeKey: `warning-${saved.id}-created`,
        queryRunner: runner,
      });

      if (ownRunner) {
        await ownRunner.commitTransaction();
      }
    } catch (e) {
      if (ownRunner) {
        try {
          await ownRunner.rollbackTransaction();
        } catch (rollbackError) {
          this.logger.error('[库存预警] 本地事务回滚失败', rollbackError);
        }
      }
      this.logger.error('[库存预警] 预警落库或发件箱写行失败', e);
      return null;
    } finally {
      if (ownRunner) {
        await ownRunner.release();
      }
    }

    await this.notifyQywx(dealerName, detail);
    return saved;
  }

  /**
   * 列表筛选统一条件（关键字输入智能路由，全局预警页面共用）
   * 码格式判定与 inventory getTraceInfo 保持一致：
   * - 产品码/箱码格式 → 匹配报警详情中的码（窜货/扫码验证预警的 detail 含「产品码：XXX」）
   * - 其他输入 → 责任经销商名称模糊查询
   * @returns [sql, params] 条件；空输入返回 null（不加条件）
   */
  async buildKeyWordCondition(kw: string): Promise<[string, any] | null> {
    kw = (kw || '').trim();
    if (!kw) {
      return null;
    }
    // 码格式与 inventory getTraceInfo 保持一致
    const productCodePattern = /^[A-Z][0-9A-Z]{7}$/; // 产品码：1位字母 + 7位字母数字
    const miduoCodePattern = /^[0-9]{8}$/; // 8位数字
    const boxCodePattern = /^X\d{6}[A-Z]{2}\d{4}$/; // 箱码：X + 年月日(6位) + 字母(2位) + 序列号(4位)

    if (
      productCodePattern.test(kw) ||
      miduoCodePattern.test(kw) ||
      boxCodePattern.test(kw)
    ) {
      return ['a.detail LIKE :kwCode', { kwCode: `%${kw}%` }];
    }

    return ['a.dealerName LIKE :kwDealer', { kwDealer: `%${kw}%` }];
  }

  /**
   * 处理预警
   */
  async handleWarning(id: number, remark?: string, user?: any) {
    const warning = await this.warningWarningEntity.findOne({
      where: { id },
    });

    if (!warning) {
      throw new Error('预警不存在');
    }

    if (warning.status === 1) {
      throw new Error('预警已处理');
    }

    // 更新预警状态
    await this.warningWarningEntity.update(id, {
      status: 1, // 已处理
      handleTime: new Date(),
      handlerId: user?.id,
      handlerName: user?.name || user?.username,
      remark: remark || '',
    });

    return { message: '预警处理成功' };
  }

  /** 企业微信通知是外围触达，不参与预警/发件箱事务 */
  private async notifyQywx(dealerName: string, detail: string) {
    try {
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
    } catch (e) {
      this.logger.error('[库存预警] 企业微信通知失败', e);
    }
  }

  /**
   * 经销商第一个代理品牌 id（事件路由用；经销商不存在或未配置代理品牌返回 0，
   * 发件箱仍落行并按缺配置进入重试/死信）
   */
  private firstBrandId(dealer: DealerDealerEntity | null): number {
    const ids = (dealer?.brandIds || [])
      .map(e => parseInt(String(e), 10))
      .filter(e => !isNaN(e));
    return ids[0] ?? 0;
  }
}

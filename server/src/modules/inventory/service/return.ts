import { Inject, Provide, Logger, ILogger } from '@midwayjs/core';
import {
  BaseService,
  CoolCommException,
  CoolTransaction,
} from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, MoreThan, QueryRunner, Repository } from 'typeorm';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { InventorySoldRecordsEntity } from '../entity/soldRecords';
import { InventoryReturnRecordsEntity } from '../entity/returnRecords';
import { InventoryStockEntity } from '../entity/stock';
import { InventoryAdjustEntity } from '../entity/adjust';
import { UserAccountEntity } from '../../user/entity/account';
import { UserAccountRecordEntity } from '../../user/entity/accountRecord';
import { UserInfoEntity } from '../../user/entity/info';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { ProductProductEntity } from '../../product/entity/product';
import { UserAccountService } from '../../user/service/account';
import { MallOutboxService } from '../../mall/service/outbox';
import { OUTBOX_EVENT_TYPES } from '../../mall/open_mall_contract';

/**
 * 用户退货服务
 */
@Provide()
export class InventoryReturnService extends BaseService {
  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(InventorySoldRecordsEntity)
  inventorySoldRecordEntity: Repository<InventorySoldRecordsEntity>;

  @InjectEntityModel(InventoryReturnRecordsEntity)
  inventoryReturnRecordEntity: Repository<InventoryReturnRecordsEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;

  @InjectEntityModel(UserAccountRecordEntity)
  userAccountRecordEntity: Repository<UserAccountRecordEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @Inject()
  userAccountService: UserAccountService;

  @Inject()
  mallOutboxService: MallOutboxService;

  @Logger()
  logger: ILogger;

  /**
   * 扫码后回显核查（只读）。真正的权威校验在 createReturn 事务内完成。
   */
  async getReturnInfo(params: { codeValue: string; operatorId?: number }) {
    const { codeValue, operatorId } = params;

    const operator = operatorId
      ? await this.baseSysUserEntity.findOne({
          where: { id: operatorId },
        })
      : null;
    const operatorDealerId = operator?.dealerId;

    const code = await this.itemCodeCodeEntity.findOne({
      where: { codeValue },
    });
    if (!code) {
      throw new CoolCommException('未找到该产品码');
    }
    if (code.isDestroyed) {
      throw new CoolCommException('该产品码已被销毁');
    }
    if (code.parentCodeValue) {
      throw new CoolCommException('该码属于套盒，无法单独退货');
    }
    if (code.type !== 'product') {
      throw new CoolCommException('仅支持产品码退货');
    }

    let product: ProductProductEntity | null = null;
    if (code.productId) {
      product = await this.productProductEntity.findOne({
        where: { id: code.productId },
      });
    }

    let buyer: UserInfoEntity | null = null;
    let recommender: UserInfoEntity | null = null;
    if (code.buyerId) {
      buyer = await this.userInfoEntity.findOne({
        where: { id: code.buyerId },
      });
    }
    if (code.recommenderId) {
      recommender = await this.userInfoEntity.findOne({
        where: { id: code.recommenderId },
      });
    }

    // 已领取积分（消费者购买积分 + 美容师销售积分）
    // 仅统计最近一次退货之后的领取记录，历史轮次已由 RETURN 负流水回收过
    const claimsAll = await this.userAccountRecordEntity.find({
      where: {
        code: codeValue,
        status: 1,
        points: MoreThan(0),
        source: In(['BUY_PRODUCT', 'SALE_RECOMMEND']),
      },
    });
    const lastReclaim = await this.userAccountRecordEntity.findOne({
      where: { code: codeValue, source: 'RETURN' },
      order: { id: 'DESC' },
    });
    const claimRecords = claimsAll.filter(
      r => !lastReclaim || r.id > lastReclaim.id
    );

    const claimants: any[] = [];
    let totalReclaimPoints = 0;
    for (const r of claimRecords) {
      // 拆分后同人同品牌可能同时有用户/美容师两条账户，按发放时的积分池定位对应账户类型行：
      // 购买(pool=0)→用户账户(accountType=0)，销售(pool=1)→美容师账户(accountType=1)
      const account = await this.userAccountEntity.findOne({
        where: {
          userId: r.userId,
          brandId: r.brandId,
          accountType: r.pool ?? 0,
        },
      });
      const user = await this.userInfoEntity.findOne({
        where: { id: r.userId },
      });
      // 按发放时的积分池取对应余额展示：销售积分看 salePoints，购买积分看 currentPoints
      const pool = r.pool ?? 0;
      const currentPoints = account?.currentPoints ?? 0;
      const salePoints = account?.salePoints ?? 0;
      const balance = pool === 1 ? salePoints : currentPoints;
      totalReclaimPoints += r.points;
      claimants.push({
        userId: r.userId,
        userType: r.source === 'BUY_PRODUCT' ? 'consumer' : 'beautician',
        name: user?.nickName || user?.realName || '',
        phone: user?.phone || '',
        points: r.points,
        brandId: r.brandId,
        pool,
        currentPoints,
        balance,
        afterPoints: balance - r.points, // 扣减后余额（允许为负）
        goNegative: balance < r.points,
      });
    }

    // 挂起的销售积分（美容师先扫码、消费者未扫码）→ 退货时置失效而非扣分
    const pendingCount = await this.userAccountRecordEntity.count({
      where: { code: codeValue, source: 'SALE_RECOMMEND', status: 0 },
    });

    const lastReturn = await this.inventoryReturnRecordEntity.findOne({
      where: { codeValue, status: 0 },
      order: { id: 'DESC' },
    });
    // 复售后的新一轮退货放行：仅当最近一次退货发生在当前售出之后（同一轮售出已退过货）才拦截
    const isSameCycleReturned =
      !!lastReturn && (!code.soldTime || lastReturn.createTime > code.soldTime);

    // 校验（优先级由高到低）
    let canReturn = true;
    let blockReason = '';
    if (code.isSold !== 1) {
      canReturn = false;
      blockReason = '该产品未售出，无法退货';
    } else if (code.transferStatus === 1) {
      canReturn = false;
      blockReason = '该码在途，无法退货';
    } else if (operatorDealerId && code.currentDealerId !== operatorDealerId) {
      canReturn = false;
      blockReason = '该产品非本门店售出，仅原售出门店可处理退货';
    } else if (isSameCycleReturned) {
      canReturn = false;
      blockReason = '该产品已存在退货记录，请勿重复操作';
    }

    return {
      codeInfo: {
        codeValue: code.codeValue,
        productId: code.productId,
        productName: product?.name || code.productName,
        catNumber: product?.catNumber || code.catNumber,
        brandId: code.brandId,
        brandName: code.brandName,
        isSold: code.isSold,
        soldTime: code.soldTime,
        isQualityIssue: code.isQualityIssue,
        currentDealerId: code.currentDealerId,
        currentDealerName: code.currentDealerName,
      },
      product,
      buyer,
      recommender,
      claimants,
      totalReclaimPoints,
      pendingCount,
      hasActiveReturn: isSameCycleReturned,
      canReturn,
      blockReason,
    };
  }

  /**
   * 创建用户退货（原子事务）
   * 非质量问题退货：回收消费者/美容师已领取积分（允许余额为负），货品重置未售并入库本店；
   * 质量问题退货：不回收积分，货品标记质量问题（不可再售，只能退回上级）。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async createReturn(
    params: {
      codeValue: string;
      isQualityIssue?: number;
      remark?: string;
      operatorId?: number;
      operatorName?: string;
    },
    queryRunner?: QueryRunner
  ) {
    const {
      codeValue,
      isQualityIssue = 0,
      remark,
      operatorId,
      operatorName,
    } = params;

    const manager = queryRunner
      ? queryRunner.manager
      : this.itemCodeCodeEntity.manager;

    const returnOrderNumber = `R${Date.now()}${Math.floor(
      Math.random() * 1000
    )}`;

    // 1. 解析操作员所属经销商（不信任前端传值）
    const operator = await manager.findOne(this.baseSysUserEntity.target, {
      where: { id: operatorId },
    });
    if (!operator) {
      throw new CoolCommException('操作员不存在');
    }
    const dealerId = operator.dealerId;
    const dealer = await manager.findOne(this.dealerDealerEntity.target, {
      where: { id: dealerId },
    });
    if (!dealer) {
      throw new CoolCommException('经销商不存在');
    }

    // 2. 悲观锁取产品码并校验
    const code = await manager.findOne(this.itemCodeCodeEntity.target, {
      where: { codeValue },
      lock: { mode: 'pessimistic_write' },
    });
    if (!code) {
      throw new CoolCommException('未找到该产品码');
    }
    if (code.isDestroyed) {
      throw new CoolCommException('该产品码已被销毁');
    }
    if (code.parentCodeValue) {
      throw new CoolCommException('该码属于套盒，无法单独退货');
    }
    if (code.type !== 'product') {
      throw new CoolCommException('仅支持产品码退货');
    }
    if (code.isSold !== 1) {
      throw new CoolCommException('该产品未售出，无法退货');
    }
    if (code.transferStatus === 1) {
      throw new CoolCommException('该码在途，无法退货');
    }
    if (code.currentDealerId !== dealerId) {
      throw new CoolCommException('该产品非本门店售出，仅原售出门店可处理退货');
    }
    const lastReturn = await manager.findOne(
      this.inventoryReturnRecordEntity.target,
      { where: { codeValue, status: 0 }, order: { id: 'DESC' } }
    );
    // 复售后的新一轮退货放行：仅当最近一次退货发生在当前售出之后（同一轮售出已退过货）才拦截
    if (
      lastReturn &&
      (!code.soldTime || lastReturn.createTime > code.soldTime)
    ) {
      throw new CoolCommException('该产品已存在退货记录，请勿重复操作');
    }

    let product: ProductProductEntity | null = null;
    if (code.productId) {
      product = await manager.findOne(this.productProductEntity.target, {
        where: { id: code.productId },
      });
    }

    let reclaimedPointsTotal = 0;
    let reclaimedPurchasePoints = 0;
    let reclaimedSalePoints = 0;
    let reclaimedUserCount = 0;
    const negativeWarnings: string[] = [];
    // D5-A：销售积分回收组（pool=1，扣回后带凭证 id 发负数事件）
    const saleReclaims: Array<{
      userId: number;
      brandId: number;
      points: number;
      recordId: number;
    }> = [];

    // 3. 非质量问题退货：回收积分（允许余额为负）
    if (!isQualityIssue) {
      const claimsAll = await manager.find(
        this.userAccountRecordEntity.target,
        {
          where: {
            code: codeValue,
            status: 1,
            points: MoreThan(0),
            source: In(['BUY_PRODUCT', 'SALE_RECOMMEND']),
          },
        }
      );
      // 只回收上一轮退货之后的领取记录：历史轮次已由 RETURN 负流水冲抵过。
      // 领取记录保持 status=1（失效状态仅用于被取代/作废的推荐记录），
      // 以最近一条 RETURN 流水的 id 作为新旧轮次边界。
      const lastReclaim = await manager.findOne(
        this.userAccountRecordEntity.target,
        {
          where: { code: codeValue, source: 'RETURN' },
          order: { id: 'DESC' },
        }
      );
      const claimRecords = claimsAll.filter(
        r => !lastReclaim || r.id > lastReclaim.id
      );

      // 按 用户+品牌+积分池 分组累加回收量（购买积分回收 currentPoints，销售积分回收 salePoints）
      const groupMap = new Map<
        string,
        { userId: number; brandId: number; pool: number; points: number }
      >();
      for (const r of claimRecords) {
        const pool = r.pool ?? 0;
        const key = `${r.userId}_${r.brandId}_${pool}`;
        const g = groupMap.get(key) || {
          userId: r.userId,
          brandId: r.brandId,
          pool,
          points: 0,
        };
        g.points += r.points;
        groupMap.set(key, g);
      }

      // 挂起的销售积分置失效（从未到账，不扣分）
      await manager.update(
        this.userAccountRecordEntity.target,
        { code: codeValue, source: 'SALE_RECOMMEND', status: 0 },
        { status: 2, updateTime: new Date() }
      );

      // 逐组回收：锁行扣减（可负） + 写 RETURN 负流水 + 原领取记录置失效
      for (const g of groupMap.values()) {
        const result =
          await this.userAccountService.deductUserPointsInTransaction(
            {
              userId: g.userId,
              points: g.points,
              pool: g.pool,
              detail: {
                brandId: g.brandId,
                code: codeValue,
                source: 'RETURN',
                description: `退货回收：${
                  product?.name || code.productName || ''
                }`,
                orderNum: returnOrderNumber,
              },
            },
            queryRunner
          );
        // 销售池组记下负流水凭证（退货单落库后统一发 staff.points_changed 扣回事件）
        if (g.pool === 1 && result.recordId != null) {
          saleReclaims.push({
            userId: g.userId,
            brandId: g.brandId,
            points: g.points,
            recordId: result.recordId,
          });
        }
        // 扣减后余额（按积分池取对应余额）
        const afterBalance =
          g.pool === 1 ? result.salePoints : result.currentPoints;
        if (afterBalance < 0) {
          const user = await this.userInfoEntity.findOneBy({
            id: g.userId,
          });
          negativeWarnings.push(
            `${
              user?.nickName ||
              user?.realName ||
              user?.phone ||
              `用户${g.userId}`
            } ${
              g.pool === 1 ? '销售积分' : '购买积分'
            }不足，扣减后余额为 ${afterBalance}`
          );
        }
        reclaimedPointsTotal += g.points;
        // 原领取记录保持 status=1：回收由上面的 RETURN 负流水冲抵，
        // 不再把领取记录置为失效（失效仅用于被取代的推荐记录）
      }

      // 回收用户数按去重后的用户数统计（同一用户可能同时有购买/销售两池积分）
      reclaimedUserCount = new Set([...groupMap.values()].map(g => g.userId))
        .size;

      // 按积分池拆分回收量（展示用）
      reclaimedPurchasePoints = [...groupMap.values()]
        .filter(g => g.pool === 0)
        .reduce((s, g) => s + g.points, 0);
      reclaimedSalePoints = [...groupMap.values()]
        .filter(g => g.pool === 1)
        .reduce((s, g) => s + g.points, 0);
    }

    // 4. 重置产品码为未售出并归属本店
    const updateData: any = {
      isSold: 0,
      soldTime: null,
      buyerId: null,
      recommenderId: null,
      currentDealerId: dealerId,
      currentDealerName: dealer.name,
      isInStore: dealer.isStore,
      transferStatus: 0,
    };
    if (isQualityIssue) {
      updateData.isQualityIssue = 1;
      updateData.qualityIssueTime = new Date();
    }
    await manager.update(
      this.itemCodeCodeEntity.target,
      { id: code.id },
      updateData
    );

    // 5. 入库本店库存：只加当前库存，不动累计存量（避免走库存事件导致 totalProductionQuantity 虚增）
    let stock = await manager.findOne(this.inventoryStockEntity.target, {
      where: { productId: code.productId, dealerId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!stock) {
      if (!product) {
        throw new CoolCommException('产品不存在，无法入库');
      }
      stock = new InventoryStockEntity();
      stock.productId = code.productId;
      stock.dealerId = dealerId;
      stock.currentStockQuantity = 0;
      stock.totalProductionQuantity = 0;
      stock.minimumStockWarningValue = 0;
      stock.productName = product.name;
      stock.productNo = product.productno;
      stock.dealerName = dealer.name;
    }
    const beforeStockQuantity = stock.currentStockQuantity;
    stock.currentStockQuantity += 1;
    await manager.save(this.inventoryStockEntity.target, stock);
    await manager.save(this.inventoryAdjustEntity.target, {
      dealerId,
      productId: code.productId,
      adjustType: 1, // 入库
      adjustQuantity: 1,
      beforeStockQuantity,
      afterStockQuantity: stock.currentStockQuantity,
      reason: `消费者退货入库：${codeValue}`,
      operatorId: operatorId || 0,
      operatorName: operatorName || '系统',
      createTime: new Date(),
    });

    // 6. 写退货记录
    const buyer = code.buyerId
      ? await this.userInfoEntity.findOneBy({ id: code.buyerId })
      : null;
    const recommender = code.recommenderId
      ? await this.userInfoEntity.findOneBy({ id: code.recommenderId })
      : null;

    const record = new InventoryReturnRecordsEntity();
    record.codeValue = codeValue;
    record.returnOrderNumber = returnOrderNumber;
    record.productId = code.productId;
    record.productName = code.productName;
    record.catNumber = code.catNumber;
    record.brandId = code.brandId;
    record.brandName = code.brandName;
    record.soldDealerId = code.currentDealerId;
    record.soldDealerName = code.currentDealerName;
    record.dealerId = dealerId;
    record.dealerName = dealer.name;
    record.buyerId = code.buyerId;
    record.buyerName = buyer?.nickName || buyer?.realName || buyer?.phone || '';
    record.recommenderId = code.recommenderId;
    record.recommenderName =
      recommender?.nickName || recommender?.realName || '';
    record.isPointsReclaimed = isQualityIssue
      ? 0
      : reclaimedPointsTotal > 0
      ? 1
      : 0;
    record.reclaimedUserCount = reclaimedUserCount;
    record.reclaimedPointsTotal = reclaimedPointsTotal;
    record.reclaimedPurchasePoints = reclaimedPurchasePoints;
    record.reclaimedSalePoints = reclaimedSalePoints;
    record.isQualityIssue = isQualityIssue ? 1 : 0;
    record.qualityIssueTime = isQualityIssue ? new Date() : null;
    record.soldTime = code.soldTime;
    record.remark = remark || null;
    record.operatorId = operatorId;
    record.operatorName = operatorName || '';
    record.status = 0;
    record.createTime = new Date();
    const saved = await manager.save(
      this.inventoryReturnRecordEntity.target,
      record
    );

    // 7. 不再删除销售记录：标记为已退货，保留流水（支持复售后同码多轮记录）
    const soldRecord = await manager.findOne(
      this.inventorySoldRecordEntity.target,
      {
        where: { codeValue, returnStatus: 0 },
        order: { id: 'DESC' },
      }
    );
    if (soldRecord) {
      soldRecord.returnStatus = 1;
      soldRecord.returnedAt = new Date();
      soldRecord.returnId = saved.id;
      await manager.save(this.inventorySoldRecordEntity.target, soldRecord);
    }

    // 8. 事件发件箱:退货登记(与业务同事务,业务回滚事件行一并回滚)
    // M3-P0 契约对齐：id String() 化、returnNo/qualityIssue 键名、补 dealerExternalId/dealerPath（售出店范围）；
    // productId/soldDealerId/returnOrderNumber 实体可空，空值不下发（undefined 不会进 JSON）
    await this.mallOutboxService.emit({
      type: OUTBOX_EVENT_TYPES.RETURN_REGISTERED,
      payload: {
        brandId: saved.brandId ?? null,
        returnId: String(saved.id),
        returnNo: saved.returnOrderNumber ?? undefined,
        codeValue,
        productId: saved.productId ?? undefined,
        productName: saved.productName ?? undefined,
        soldDealerId: saved.soldDealerId ?? undefined,
        soldDealerName: saved.soldDealerName ?? undefined,
        ...(saved.soldDealerId != null
          ? {
              dealerExternalId: saved.soldDealerId,
              dealerPath: [saved.soldDealerId],
            }
          : {}),
        qualityIssue: saved.isQualityIssue === 1,
        operatorName: saved.operatorName,
      },
      brandId: saved.brandId ?? 0,
      relatedType: 'return',
      relatedId: saved.id,
      dedupeKey: `return-${saved.id}-registered`,
      queryRunner,
    });

    // 8.1 D5-A：销售积分扣回事件（pool=1 组，与退货同事务）。契约键表见
    // mall/open_mall_contract OUTBOX_PAYLOAD_CONTRACT（两仓 SSOT）：
    // - sourceType=RETURN，amount=-回收额（负数，商城允许扣成负余额）；
    // - credentialId=RETURN 负流水记录 id（幂等凭证）；sourceId=退货单 id。
    for (const reclaim of saleReclaims) {
      await this.userAccountService.emitStaffPointsChanged(queryRunner, {
        brandId: reclaim.brandId,
        userId: reclaim.userId,
        credentialId: String(reclaim.recordId),
        amount: -reclaim.points,
        sourceType: 'RETURN',
        sourceId: String(saved.id),
        dedupeKey: `staff-points-return-${reclaim.recordId}`,
        relatedId: reclaim.recordId,
      });
    }

    return {
      ...saved,
      reclaimedPointsTotal,
      reclaimedUserCount,
      negativeWarnings,
      currentStockQuantity: stock.currentStockQuantity,
    };
  }
}

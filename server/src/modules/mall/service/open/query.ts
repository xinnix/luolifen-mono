import { Provide, Inject } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Between, Repository, SelectQueryBuilder } from 'typeorm';
import { InventoryStockEntity } from '../../../inventory/entity/stock';
import { InventoryTransferEntity } from '../../../inventory/entity/transfer';
import { InventorySoldRecordsEntity } from '../../../inventory/entity/soldRecords';
import { ItemCodeClaimEntity } from '../../../itemcode/entity/claim';
import { ItemCodeVerifyFlowEntity } from '../../../itemcode/entity/verify_flow';
import { UserGuidePerformanceRecordEntity } from '../../../user/entity/guidePerformanceRecord';
import { ProductProductEntity } from '../../../product/entity/product';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserAccountEntity } from '../../../user/entity/account';
import { UserInfoEntity } from '../../../user/entity/info';
import { UserCouponEntity } from '../../../user/entity/coupon';
import { UserExpertEntity } from '../../../user/entity/expert';
import { UserGuideEntity } from '../../../user/entity/guide';
import { UserGuideStoreEntity } from '../../../user/entity/guideStore';
import { GuideStoreVisitEntity } from '../../../user/entity/guideStoreVisit';
import { utc8DateWindow } from '../../../staff/service/guide';
import { OpenMallQueryLogEntity } from '../../entity/open_query_log';
import { StaffScopeService, StaffScope } from '../../../staff/service/scope';
import {
  QueryType,
  StaffQuery,
  StaffQuerySchema,
  CustomerActivityQuery,
  CustomerActivityQuerySchema,
  StoreMetricsQuery,
  StoreMetricsQuerySchema,
  GuideOverviewResponse,
  GuideStoresResponse,
  GuideStoresQuery,
  GuideStoresQuerySchema,
} from '../../open_mall_contract';
import { z } from 'zod';
import { GuideOverviewQuerySchema } from '../../open_mall_contract';
import { OpenCredential, openError, parseOpenInput } from '../../open_error';

/**
 * 商城开放通道员工范围类只读查询(拆分方案 §5.3)
 *
 * 数据范围恒等于"操作人解析范围 ∩ 凭据品牌",入参中的范围类参数一律忽略;
 * 每次调用落审计日志(open_mall_query_log)。fail-closed:品牌交集为空不下发任何行。
 */
type GuideOverviewQuery = z.infer<typeof GuideOverviewQuerySchema>;

@Provide()
export class MallOpenQueryService {
  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @InjectEntityModel(InventoryTransferEntity)
  inventoryTransferEntity: Repository<InventoryTransferEntity>;

  @InjectEntityModel(InventorySoldRecordsEntity)
  inventorySoldRecordsEntity: Repository<InventorySoldRecordsEntity>;

  @InjectEntityModel(ItemCodeClaimEntity)
  itemCodeClaimEntity: Repository<ItemCodeClaimEntity>;

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  userGuidePerformanceRecordEntity: Repository<UserGuidePerformanceRecordEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserCouponEntity)
  userCouponEntity: Repository<UserCouponEntity>;

  @InjectEntityModel(ItemCodeVerifyFlowEntity)
  itemCodeVerifyFlowEntity: Repository<ItemCodeVerifyFlowEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserGuideStoreEntity)
  userGuideStoreEntity: Repository<UserGuideStoreEntity>;

  @InjectEntityModel(GuideStoreVisitEntity)
  guideStoreVisitEntity: Repository<GuideStoreVisitEntity>;

  @InjectEntityModel(OpenMallQueryLogEntity)
  openMallQueryLogEntity: Repository<OpenMallQueryLogEntity>;

  @Inject()
  staffScopeService: StaffScopeService;

  /** 经销商子树缓存:key=根dealerId,value=id集合,60 秒失效 */
  private subtreeCache = new Map<number, { ids: number[]; expireAt: number }>();
  private static SUBTREE_TTL_MS = 60 * 1000;

  /**
   * 统一入口:入参归一 → 范围解析 → 执行 → 审计
   * queryType 与 scope 的对应关系由 controller 的 requireScope 保证
   */
  async run(
    queryType: QueryType,
    credential: OpenCredential,
    rawQuery: Record<string, any>
  ) {
    const start = Date.now();
    // guide_stores 面向管理端只读（无员工操作人，凭据 scope 即授权）：
    // 不走 staffUserId 范围解析，直接按 HQ 视角返回全量并落同表审计
    if (queryType === 'guide_stores') {
      return this.runGuideStores(credential, rawQuery, start);
    }
    const q: StaffQuery | CustomerActivityQuery | GuideOverviewQuery =
      queryType === 'customer_activity'
        ? parseOpenInput(CustomerActivityQuerySchema, rawQuery)
        : queryType === 'guide_overview'
        ? parseOpenInput(GuideOverviewQuerySchema, rawQuery)
        : parseOpenInput(StaffQuerySchema, rawQuery);
    let scope: StaffScope | null = null;
    let rowCount = 0;
    let result = 'OK';
    try {
      scope = await this.staffScopeService.resolveByStaffUserId(q.staffUserId);
      if (!scope) {
        throw openError(404, 'SCOPE_NOT_FOUND', '操作人不存在或已停用');
      }
      const data = await this.dispatch(queryType, credential, scope, q);
      rowCount = Array.isArray((data as any)?.rows)
        ? (data as any).rows.length
        : Array.isArray((data as any)?.guides)
        ? (data as any).guides.length
        : 1;
      return data;
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      // 审计不阻塞主流程:写失败仅吞掉,不影响响应
      try {
        await this.openMallQueryLogEntity.insert({
          credentialId: credential.credentialId,
          appId: credential.appId,
          adminUserId: scope?.adminId,
          staffUserId: q.staffUserId,
          queryType,
          scopeType: scope?.scopeType,
          query: rawQuery,
          rowCount,
          costMs: Date.now() - start,
          result,
        });
      } catch (e) {
        // ignore
      }
    }
  }

  private async dispatch(
    queryType: QueryType,
    credential: OpenCredential,
    scope: StaffScope,
    q: StaffQuery | CustomerActivityQuery | GuideOverviewQuery
  ) {
    switch (queryType) {
      case 'inventory':
        return this.inventory(credential, scope, q as StaffQuery);
      case 'transfers':
        return this.transfers(credential, scope, q as StaffQuery);
      case 'performance':
        return this.performance(credential, scope, q as StaffQuery);
      case 'overview':
        return this.overview(credential, scope, q as StaffQuery);
      case 'products':
        return this.products(credential, scope, q as StaffQuery);
      case 'customer_activity':
        return this.customerActivity(
          credential,
          scope,
          q as CustomerActivityQuery
        );
      case 'guide_overview':
        return this.guideOverview(credential, scope, q as GuideOverviewQuery);
    }
  }

  /**
   * 生效品牌:凭据品牌 ∩ 员工代理品牌。
   * 返回 null 表示"全品牌不过滤"(仅凭据含 * 且操作人是总部时);
   * 空数组 = 恒假,不下发任何行(fail-closed)。
   */
  private effBrands(
    credential: OpenCredential,
    scope: StaffScope
  ): number[] | null {
    const staffBrands = scope.brandIds;
    if (credential.brandIds?.includes('*')) {
      if (scope.scopeType === 'HQ' && staffBrands.length === 0) {
        return null;
      }
      return staffBrands;
    }
    const allowed = (credential.brandIds || [])
      .map(e => parseInt(e, 10))
      .filter(e => !isNaN(e));
    const hit = staffBrands.filter(id => allowed.includes(id));
    // 总部员工未代理品牌时,取凭据品牌全集(总部天然看全品牌)
    if (
      hit.length === 0 &&
      scope.scopeType === 'HQ' &&
      staffBrands.length === 0
    ) {
      return allowed;
    }
    return hit;
  }

  /**
   * 可见经销商集合:HQ=null(不过滤);DEALER=本级+下级子树;
   * STORE/SELF=本级所在经销商。入参 dealerId 仅作范围内钻取,越权报 SCOPE_DENIED
   */
  private async visibleDealerIds(
    scope: StaffScope,
    q: StaffQuery
  ): Promise<number[] | null> {
    let ids: number[] | null;
    if (scope.scopeType === 'HQ') {
      ids = null;
    } else if (scope.scopeType === 'DEALER') {
      ids = await this.dealerSubtree(scope.dealerId);
    } else {
      ids = [scope.dealerId];
    }
    if (q.dealerId != null) {
      if (ids === null) {
        // 总部指定任意存在的经销商,下钻其子树
        const exists = await this.dealerDealerEntity.findOneBy({
          id: q.dealerId,
        });
        if (!exists) {
          throw openError(403, 'SCOPE_DENIED', '指定经销商不存在');
        }
        ids = await this.dealerSubtree(q.dealerId);
      } else if (!ids.includes(q.dealerId)) {
        throw openError(403, 'SCOPE_DENIED', '指定经销商超出操作人范围');
      } else {
        ids = await this.dealerSubtree(q.dealerId);
      }
    }
    return ids;
  }

  /**
   * 经销商子树(本级+下级):全量 dealer 一次取回内存展开,60 秒缓存。
   * 经销商规模有限(数百),避免逐行递归查询
   */
  private async dealerSubtree(rootId: number): Promise<number[]> {
    const hit = this.subtreeCache.get(rootId);
    if (hit && hit.expireAt > Date.now()) {
      return hit.ids;
    }
    const all = await this.dealerDealerEntity.find({
      select: ['id', 'parentId'],
    });
    const childrenMap = new Map<number, number[]>();
    for (const d of all) {
      if (!d.parentId) continue;
      const list = childrenMap.get(d.parentId) || [];
      list.push(d.id);
      childrenMap.set(d.parentId, list);
    }
    const ids: number[] = [];
    const stack = [rootId];
    const guardLimit = 10000;
    while (stack.length > 0 && ids.length < guardLimit) {
      const cur = stack.pop();
      ids.push(cur);
      const children = childrenMap.get(cur);
      if (children) stack.push(...children);
    }
    this.subtreeCache.set(rootId, {
      ids,
      expireAt: Date.now() + MallOpenQueryService.SUBTREE_TTL_MS,
    });
    return ids;
  }

  /**
   * 品牌过滤段:brands=null 不过滤;空数组恒假;否则 IN(别名固定、值参数化)
   */
  private brandWhere(
    qb: SelectQueryBuilder<any>,
    alias: string,
    brands: number[] | null
  ): void {
    if (brands === null) return;
    if (brands.length === 0) {
      qb.andWhere('1 = 0');
      return;
    }
    qb.andWhere(`${alias}.brandId IN (:...brandIds)`, { brandIds: brands });
  }

  /**
   * 经销商过滤段:ids=null 不过滤;空数组恒假;否则 IN
   */
  private dealerWhere(
    qb: SelectQueryBuilder<any>,
    alias: string,
    column: string,
    ids: number[] | null
  ): void {
    if (ids === null) return;
    if (ids.length === 0) {
      qb.andWhere('1 = 0');
      return;
    }
    qb.andWhere(`${alias}.${column} IN (:...dealerIds)`, { dealerIds: ids });
  }

  /** 范围内流转单 WHERE 段(来源或目标在范围内),inventory/transfers/overview 共用 */
  private transferRangeWhere(
    qb: SelectQueryBuilder<any>,
    dealerIds: number[] | null
  ): void {
    if (dealerIds === null) return;
    if (dealerIds.length === 0) {
      qb.andWhere('1 = 0');
      return;
    }
    qb.andWhere(
      '(a.fromDealerId IN (:...dealerIds) OR a.toDealerId IN (:...dealerIds))',
      { dealerIds }
    );
  }

  /**
   * GET /open/mall/query/inventory —— 范围内库存(经销商粒度,join 产品取品牌)
   */
  private async inventory(
    credential: OpenCredential,
    scope: StaffScope,
    q: StaffQuery
  ) {
    const brands = this.effBrands(credential, scope);
    const dealerIds = await this.visibleDealerIds(scope, q);
    const qb = this.inventoryStockEntity
      .createQueryBuilder('a')
      // 先清空默认全列,只保留下面显式列(raw 行键名 = 别名,无 a_ 前缀冗余)
      .select([])
      .leftJoin(ProductProductEntity, 'p', 'p.id = a.productId')
      .addSelect('a.id', 'id')
      .addSelect('a.productId', 'productId')
      .addSelect('a.productName', 'productName')
      .addSelect('a.productNo', 'productNo')
      .addSelect('a.dealerId', 'dealerId')
      .addSelect('a.dealerName', 'dealerName')
      .addSelect('a.currentStockQuantity', 'currentStockQuantity')
      .addSelect('a.minimumStockWarningValue', 'minimumStockWarningValue')
      .addSelect('p.brandId', 'brandId')
      .addSelect('p.brandName', 'brandName');
    this.dealerWhere(qb, 'a', 'dealerId', dealerIds);
    this.brandWhere(qb, 'p', brands);
    if (q.keyword) {
      qb.andWhere('(a.productName LIKE :kw OR a.productNo LIKE :kw)', {
        kw: `%${q.keyword}%`,
      });
    }
    qb.orderBy('a.id', 'DESC');
    return this.paged(qb, q);
  }

  /**
   * GET /open/mall/query/transfers —— 范围内流转单(来源或目标在范围内;
   * 剔除扫码明细/码列表等大字段,统计摘要保留)
   */
  private async transfers(
    credential: OpenCredential,
    scope: StaffScope,
    q: StaffQuery
  ) {
    const brands = this.effBrands(credential, scope);
    const dealerIds = await this.visibleDealerIds(scope, q);
    const qb = this.inventoryTransferEntity.createQueryBuilder('a').select([]);
    [
      'id',
      'transferOrderNumber',
      'fromDealerId',
      'fromDealerName',
      'toDealerId',
      'toDealerName',
      'status',
      'type',
      'brandId',
      'brandName',
      'transferStartTime',
      'transferConfirmTime',
      'senderName',
      'receiverName',
      'exceptionStatus',
      'receiptMode',
      'productStats',
      'logisticsNo',
      'logisticsCompany',
    ].forEach(col => qb.addSelect(`a.${col}`, col));
    this.transferRangeWhere(qb, dealerIds);
    this.brandWhere(qb, 'a', brands);
    if (q.keyword) {
      qb.andWhere('a.transferOrderNumber LIKE :kw', { kw: `%${q.keyword}%` });
    }
    qb.orderBy('a.id', 'DESC');
    return this.paged(qb, q);
  }

  /**
   * GET /open/mall/query/performance —— 范围内售出业绩(流水账,含退货标记;
   * 时间窗 soldTime ∈ [timeFrom, timeTo])
   */
  private async performance(
    credential: OpenCredential,
    scope: StaffScope,
    q: StaffQuery
  ) {
    const brands = this.effBrands(credential, scope);
    const dealerIds = await this.visibleDealerIds(scope, q);
    const qb = this.inventorySoldRecordsEntity
      .createQueryBuilder('a')
      .select([]);
    [
      'id',
      'codeValue',
      'productId',
      'productName',
      'catNumber',
      'brandId',
      'brandName',
      'soldDealerId',
      'soldDealerName',
      'soldTime',
      'returnStatus',
      'returnedAt',
    ].forEach(col => qb.addSelect(`a.${col}`, col));
    this.dealerWhere(qb, 'a', 'soldDealerId', dealerIds);
    this.brandWhere(qb, 'a', brands);
    if (q.timeFrom) {
      qb.andWhere('a.soldTime >= :from', { from: q.timeFrom });
    }
    if (q.timeTo) {
      qb.andWhere('a.soldTime <= :to', { to: q.timeTo });
    }
    if (q.keyword) {
      qb.andWhere(
        '(a.productName LIKE :kw OR a.catNumber LIKE :kw OR a.codeValue LIKE :kw)',
        { kw: `%${q.keyword}%` }
      );
    }
    qb.orderBy('a.id', 'DESC');
    return this.paged(qb, q);
  }

  /**
   * GET /open/mall/query/overview —— 工作台概览聚合(单对象):
   * 库存合计/预警数/在途单数/累计与今日售出,口径与明细端点一致;
   * 另按操作人形态追加 myPerformanceMonth(仅美导本人)与 mySalePoints(仅美容师本人),
   * 其余形态为 null(「当前操作人不适用」,客户端不渲染该格)。
   */
  private async overview(
    credential: OpenCredential,
    scope: StaffScope,
    q: StaffQuery
  ) {
    const brands = this.effBrands(credential, scope);
    const dealerIds = await this.visibleDealerIds(scope, q);

    // 库存合计与预警数(预警:当前库存 < 最低预警值)
    const stockQb = this.inventoryStockEntity
      .createQueryBuilder('a')
      .leftJoin(ProductProductEntity, 'p', 'p.id = a.productId')
      .select('COALESCE(SUM(a.currentStockQuantity),0)', 'stockTotal')
      .addSelect(
        'COALESCE(SUM(CASE WHEN a.currentStockQuantity < a.minimumStockWarningValue THEN 1 ELSE 0 END),0)',
        'warningCount'
      );
    this.dealerWhere(stockQb, 'a', 'dealerId', dealerIds);
    this.brandWhere(stockQb, 'p', brands);
    const stockAgg = await stockQb.getRawOne();

    // 在途单数(状态 0-流转中;来源或目标在范围内)
    const transferQb = this.inventoryTransferEntity
      .createQueryBuilder('a')
      .select('COUNT(1)', 'cnt')
      .where('a.status = 0');
    this.transferRangeWhere(transferQb, dealerIds);
    this.brandWhere(transferQb, 'a', brands);
    const transferAgg = await transferQb.getRawOne();

    // 售出(累计与今日)
    const soldQb = this.inventorySoldRecordsEntity
      .createQueryBuilder('a')
      .select('COUNT(1)', 'soldTotal')
      .addSelect(
        'COALESCE(SUM(CASE WHEN a.soldTime >= :todayStart THEN 1 ELSE 0 END),0)',
        'soldToday'
      )
      .setParameter('todayStart', this.todayStart());
    this.dealerWhere(soldQb, 'a', 'soldDealerId', dealerIds);
    this.brandWhere(soldQb, 'a', brands);
    const soldAgg = await soldQb.getRawOne();

    // 美导本人:当月(UTC+8)业绩登记条数;品牌口径沿用 effBrands fail-closed
    let myPerformanceMonth: number | null = null;
    if (scope.scopeType === 'SELF_GUID' && scope.guideId) {
      const perfQb = this.userGuidePerformanceRecordEntity
        .createQueryBuilder('a')
        .select('COUNT(1)', 'cnt')
        .where('a.guideId = :guideId', { guideId: scope.guideId })
        .andWhere('a.createTime >= :monthStart', {
          monthStart: this.monthStart(),
        });
      this.brandWhere(perfQb, 'a', brands);
      const perfAgg = await perfQb.getRawOne();
      myPerformanceMonth = Number(perfAgg?.cnt || 0);
    }

    // 美容师本人:销售积分余额。
    // 链路:user_expert(scope.expertId,范围解析已按 adminUserId 反查)
    //   → user_info(identity='expert', identityId=expert.id)反查小程序用户
    //   → user_account(userId=用户, accountType=1 销售积分池, brandId∈生效品牌)求和。
    // 适用但无小程序用户/无账户时按 0 计;非 SELF_EXPERT 一律 null。
    let mySalePoints: number | null = null;
    if (scope.scopeType === 'SELF_EXPERT' && scope.expertId) {
      const boundUser = await this.userInfoEntity.findOneBy({
        identity: 'expert',
        identityId: scope.expertId,
      });
      if (boundUser) {
        const accountQb = this.userAccountEntity
          .createQueryBuilder('a')
          .select('COALESCE(SUM(a.salePoints),0)', 'pts')
          .where('a.userId = :userId', { userId: boundUser.id })
          .andWhere('a.accountType = 1');
        this.brandWhere(accountQb, 'a', brands);
        const accountAgg = await accountQb.getRawOne();
        mySalePoints = Number(accountAgg?.pts || 0);
      } else {
        mySalePoints = 0;
      }
    }

    return {
      stockTotal: Number(stockAgg?.stockTotal || 0),
      warningCount: Number(stockAgg?.warningCount || 0),
      transfersInFlight: Number(transferAgg?.cnt || 0),
      soldTotal: Number(soldAgg?.soldTotal || 0),
      soldToday: Number(soldAgg?.soldToday || 0),
      myPerformanceMonth,
      mySalePoints,
    };
  }

  /**
   * GET /open/mall/query/products —— 生效品牌内上架产品字典(分页)
   */
  private async products(
    credential: OpenCredential,
    scope: StaffScope,
    q: StaffQuery
  ) {
    const brands = this.effBrands(credential, scope);
    const qb = this.productProductEntity
      .createQueryBuilder('a')
      .select([])
      .where('a.status = 1');
    [
      'id',
      'name',
      'catNumber',
      'price',
      'mainImage',
      'brandId',
      'brandName',
      'status',
    ].forEach(col => qb.addSelect(`a.${col}`, col));
    this.brandWhere(qb, 'a', brands);
    if (q.keyword) {
      qb.andWhere('(a.name LIKE :kw OR a.catNumber LIKE :kw)', {
        kw: `%${q.keyword}%`,
      });
    }
    qb.orderBy('a.id', 'DESC');
    return this.paged(qb, q);
  }

  /**
   * GET /open/mall/query/customer_activity —— 顾客一物一码活动摘要(M3-C)
   * 按手机号三源并轨:核销流水(scan)→ 售出记录(sold)→ 美导业绩(performance)。
   * 范围锚点 = 售出记录 soldDealerId ∈ 操作人可见经销商 ∩ 凭据品牌;码有记录但
   * 售出全部在范围/品牌外 → SCOPE_DENIED(越界报错,fail-closed 不泄露他辖区顾客)。
   * 时间倒序合并分页(个人维度行数量级小,内存合并即可)。
   */
  private async customerActivity(
    credential: OpenCredential,
    scope: StaffScope,
    q: CustomerActivityQuery
  ) {
    const brands = this.effBrands(credential, scope);
    const dealerIds = await this.visibleDealerIds(scope, q);

    const claims = await this.itemCodeClaimEntity.find({
      where: { phone: q.phone, status: 'CLAIMED' },
      order: { id: 'DESC' },
    });
    const codes = [...new Set(claims.map(c => c.codeValue))];
    if (codes.length === 0) {
      return { page: q.page, size: q.size, total: 0, rows: [] };
    }

    // 售出记录(范围锚点):码命中 + 经销商/品牌过滤
    const soldQb = this.inventorySoldRecordsEntity
      .createQueryBuilder('a')
      .select([])
      .where('a.codeValue IN (:...codes)', { codes });
    [
      'id',
      'codeValue',
      'productName',
      'soldDealerId',
      'soldDealerName',
      'soldTime',
      'returnStatus',
    ].forEach(col => soldQb.addSelect(`a.${col}`, col));
    this.dealerWhere(soldQb, 'a', 'soldDealerId', dealerIds);
    this.brandWhere(soldQb, 'a', brands);
    const soldRows = await soldQb.orderBy('a.id', 'DESC').getRawMany();

    if (soldRows.length === 0) {
      throw openError(403, 'SCOPE_DENIED', '该顾客不在您的数据范围内');
    }
    const inScopeCodes = new Set(soldRows.map(r => String(r.codeValue)));

    // 美导业绩(无经销商列,锚定在范围内码上)
    const perfQb = this.userGuidePerformanceRecordEntity
      .createQueryBuilder('a')
      .select([])
      .where('a.code IN (:...codes)', { codes: [...inScopeCodes] });
    ['id', 'code', 'productName', 'brandName', 'createTime'].forEach(col =>
      perfQb.addSelect(`a.${col}`, col)
    );
    this.brandWhere(perfQb, 'a', brands);
    const perfRows = await perfQb.orderBy('a.id', 'DESC').getRawMany();

    const rows: any[] = [];
    for (const c of claims) {
      if (!inScopeCodes.has(c.codeValue)) continue;
      rows.push({
        kind: 'scan',
        codeValue: c.codeValue,
        productName: null,
        dealerName: null,
        points: c.points,
        soldAt: this.formatTime(c.createTime),
        channel: c.channel,
        returnStatus: null,
      });
    }
    for (const r of soldRows) {
      rows.push({
        kind: 'sold',
        codeValue: String(r.codeValue ?? ''),
        productName: r.productName ?? null,
        dealerName: r.soldDealerName ?? null,
        points: null,
        soldAt: r.soldTime ? this.formatTime(r.soldTime) : null,
        channel: null,
        returnStatus: r.returnStatus != null ? Number(r.returnStatus) : null,
      });
    }
    for (const r of perfRows) {
      rows.push({
        kind: 'performance',
        codeValue: r.code ?? null,
        productName: r.productName ?? null,
        dealerName: null,
        points: null,
        soldAt: r.createTime ? this.formatTime(r.createTime) : null,
        channel: null,
        returnStatus: null,
      });
    }
    rows.sort((a, b) => (b.soldAt ?? '').localeCompare(a.soldAt ?? ''));

    const total = rows.length;
    const startIdx = (q.page - 1) * q.size;
    return {
      page: q.page,
      size: q.size,
      total,
      rows: rows.slice(startIdx, startIdx + q.size),
    };
  }

  // ── 美导服务门店只读查询(GET /open/mall/query/guide_stores;契约见 GuideStores*) ──

  /**
   * guide_stores 执行段：入参校验 → HQ 视角全量查询 → 审计落行(open_mall_query_log)
   * 无员工操作人：adminUserId/staffUserId 留空，scopeType 记 HQ（凭据 scope 授权的全量视角）
   */
  private async runGuideStores(
    credential: OpenCredential,
    rawQuery: Record<string, any>,
    start: number
  ): Promise<GuideStoresResponse> {
    const q: GuideStoresQuery = parseOpenInput(
      GuideStoresQuerySchema,
      rawQuery
    );
    let rowCount = 0;
    let result = 'OK';
    try {
      const data = await this.guideStores(q);
      rowCount = data.guides.length;
      return data;
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      // 审计不阻塞主流程:写失败仅吞掉,不影响响应
      try {
        await this.openMallQueryLogEntity.insert({
          credentialId: credential.credentialId,
          appId: credential.appId,
          adminUserId: null,
          staffUserId: null,
          queryType: 'guide_stores',
          scopeType: 'HQ',
          query: rawQuery,
          rowCount,
          costMs: Date.now() - start,
          result,
        });
      } catch (e) {
        // ignore
      }
    }
  }

  /**
   * 美导服务门店只读查询（item 124）：存活美导 + 其有效下辖门店
   *
   * 口径（与 guide_overview / item 113 写接口一致）：
   *   - 只返回存活美导（isDeleted 为 0 或 NULL）与其有效下辖门店（isStore=1 且未删）；
   *     无效/已删门店绑定忽略，无绑定门店的美导仍返回且 storeCount=0；
   *   - 美导归属指向门店行（数据脏）时向上取到非门店经销商，不丢人；
   *   - 总部行判定：dealer_dealer.id === 1 或 level === 0 → ownerType=HQ；
   *   - dealerId 可选：按归属经销商子树过滤（口径同 guide_overview HQ 下钻），
   *     不存在的经销商 → 403 SCOPE_DENIED；
   *   - keyword 可选：匹配美导姓名/编号或下辖门店名（命中门店名时保留该美导完整门店列表）；
   *   - guides 按 guideExtId 升序，stores 按 storeExtId 升序（输出确定性）。
   * 凭据 scope=query:guide_stores 即授权全量 HQ 视角，不要求 staffUserId。
   */
  private async guideStores(q: GuideStoresQuery): Promise<GuideStoresResponse> {
    // 全量经销商一次取回内存索引（门店 1000+ 量级，避免 N+1）
    const allDealers = (await this.dealerDealerEntity.find()) || [];
    const dealerMap = new Map<number, any>();
    for (const d of allDealers) {
      dealerMap.set(Number(d.id), d);
    }
    const isHqRow = (d: any) =>
      !!d && (Number(d.level) === 0 || Number(d.id) === 1);
    // 归属解析：指向门店行时向上取到非门店经销商（与 guide_overview 同口径）
    const resolveOwnerDealerId = (dealerId: any): number | null => {
      let cur = dealerId != null ? Number(dealerId) : NaN;
      let guard = 20;
      while (Number.isInteger(cur) && cur > 0 && guard-- > 0) {
        const d = dealerMap.get(cur);
        if (!d) return cur;
        if (Number(d.isStore) !== 1) return cur;
        if (d.parentId == null) return null;
        cur = Number(d.parentId);
      }
      return null;
    };

    // 可选 dealerId 子树过滤（HQ 视角下钻；不存在的经销商 403，同 guide_overview）
    let scopeSet: Set<number> | null = null;
    if (q.dealerId != null) {
      if (!dealerMap.has(q.dealerId)) {
        throw openError(403, 'SCOPE_DENIED', '指定经销商不存在');
      }
      scopeSet = new Set(await this.dealerSubtree(q.dealerId));
    }

    // 有效门店集合（isStore=1 且未删）
    const validStoreIds = new Set<number>();
    for (const d of allDealers) {
      if (Number(d.isStore) === 1 && Number(d.isDeleted) === 0) {
        validStoreIds.add(Number(d.id));
      }
    }

    // 全部未删美导（isDeleted 为 0 或 NULL）
    const aliveGuides =
      (await this.userGuideEntity
        .createQueryBuilder('a')
        .select([
          'a.id',
          'a.name',
          'a.guideCode',
          'a.phone',
          'a.status',
          'a.dealerId',
          'a.dealerName',
        ])
        .where('(a.isDeleted = 0 OR a.isDeleted IS NULL)')
        .getMany()) || [];
    const aliveGuideMap = new Map<number, any>();
    for (const g of aliveGuides) {
      aliveGuideMap.set(Number(g.id), g);
    }

    // 绑定关系：只保留存活美导 + 有效门店
    const allBindings = (await this.userGuideStoreEntity.find()) || [];
    const bindingsByGuide = new Map<number, Set<number>>();
    for (const b of allBindings) {
      const gid = Number(b.guideId);
      const sid = Number(b.storeId);
      if (!aliveGuideMap.has(gid) || !validStoreIds.has(sid)) continue;
      if (!bindingsByGuide.has(gid)) bindingsByGuide.set(gid, new Set());
      bindingsByGuide.get(gid)!.add(sid);
    }

    const ownerOf = (g: any) => {
      const ownerDealerId = resolveOwnerDealerId(g?.dealerId);
      const d = ownerDealerId != null ? dealerMap.get(ownerDealerId) : null;
      return {
        ownerDealerId,
        ownerDealerName: d?.name ?? g?.dealerName ?? null,
        ownerType: (isHqRow(d) ? 'HQ' : 'DEALER') as 'HQ' | 'DEALER',
      };
    };

    const kw = (q.keyword || '').trim().toLowerCase();
    const guides = aliveGuides
      .filter(g => {
        if (!scopeSet) return true;
        const owner = ownerOf(g);
        return owner.ownerDealerId != null && scopeSet.has(owner.ownerDealerId);
      })
      .map(g => {
        const gid = Number(g.id);
        const owner = ownerOf(g);
        const phone = g.phone != null ? String(g.phone).trim() : '';
        const storeIds = [...(bindingsByGuide.get(gid) || [])].sort(
          (a, b) => a - b
        );
        const stores = storeIds.map(sid => {
          const d = dealerMap.get(sid);
          const parent =
            d?.parentId != null ? dealerMap.get(Number(d.parentId)) : null;
          const dealer = parent && Number(parent.isStore) !== 1 ? parent : null;
          return {
            storeExtId: sid,
            name: d?.name ?? '',
            dealerId: dealer ? Number(dealer.id) : null,
            dealerName: dealer?.name ?? null,
          };
        });
        return {
          guideExtId: gid,
          name: g.name ?? '',
          guideCode: g.guideCode || null,
          phoneTail: phone.length >= 4 ? phone.slice(-4) : null,
          status: g.status != null ? Number(g.status) : null,
          ownerType: owner.ownerType,
          dealerId: owner.ownerDealerId ?? null,
          dealerName: owner.ownerDealerName ?? null,
          storeCount: stores.length,
          stores,
        };
      })
      .filter(g => {
        if (!kw) return true;
        if (String(g.name || '').toLowerCase().includes(kw)) return true;
        if (
          g.guideCode &&
          String(g.guideCode).toLowerCase().includes(kw)
        ) {
          return true;
        }
        return g.stores.some(s =>
          String(s.name || '').toLowerCase().includes(kw)
        );
      });
    guides.sort((a, b) => a.guideExtId - b.guideExtId);

    return {
      generatedAt: new Date().toISOString(),
      guides,
    };
  }

  // ── 美导巡店与下辖门店总览(GET /open/mall/query/guide_overview;契约见 GuideOverview*) ──

  /**
   * 美导巡店总览聚合
   *
   * 口径（与 meiliclub 消费端同步维护）：
   *   - 操作人范围：仅 HQ / DEALER 可看，其余 scopeType → 403 SCOPE_DENIED；
   *   - 品牌过滤：effBrands 只作用于 guides（brandId 为 null 时在具体品牌列表下 fail-closed）；
   *     stores 不按品牌过滤；
   *   - 经销商子树复用 dealerSubtree（60s 缓存）；HQ 全量，DEALER 本级+下级；
   *     q.dealerId 作为范围内下钻，越权 403 SCOPE_DENIED；
   *   - 总部行判定：dealer_dealer.id === 1 或 level === 0；
   *   - 美导归属若指向门店行（数据脏），向上取到非门店经销商，保证不丢人；
   *   - 窗口：visitDate ∈ [today_utc8-(days-1), today_utc8]（UTC+8 日桶，含今天）；
   *   - visitRate = visitedStoreCount / storeCount，0..1 保留 4 位小数，分母 0 → null。
   *   - includeUnbound（缺省 false）：true 时 stores 返回本辖区全部有效门店（含未被
   *     任何美导绑定者，managingGuides=[]）；未绑定门店的 visitCount/visited/lastVisitAt
   *     仍按窗口内该门店全部签到统计。guides 与 summary 口径保持不变：summary.storeCount
   *     / visitedStoreCount / visitRate 恒按「被任意有效美导绑定的本辖区门店」集合计算，
   *     不等于 includeUnbound=true 时的 stores.length。
   */
  private async guideOverview(
    credential: OpenCredential,
    scope: StaffScope,
    q: GuideOverviewQuery
  ): Promise<GuideOverviewResponse> {
    if (scope.scopeType !== 'HQ' && scope.scopeType !== 'DEALER') {
      throw openError(403, 'SCOPE_DENIED', '仅总部或经销商可查看美导巡店总览');
    }
    const brands = this.effBrands(credential, scope);

    // 全量经销商一次取回内存聚合（门店 1000+ 量级，避免 N+1）
    const allDealers = await this.dealerDealerEntity.find();
    const dealerMap = new Map<number, any>();
    for (const d of allDealers || []) {
      dealerMap.set(Number(d.id), d);
    }
    const isHqRow = (d: any) =>
      !!d && (Number(d.level) === 0 || Number(d.id) === 1);
    // 归属解析：指向门店行时向上取到非门店经销商
    const resolveOwnerDealerId = (dealerId: any): number | null => {
      let cur = dealerId != null ? Number(dealerId) : NaN;
      let guard = 20;
      while (Number.isInteger(cur) && cur > 0 && guard-- > 0) {
        const d = dealerMap.get(cur);
        if (!d) return cur;
        if (Number(d.isStore) !== 1) return cur;
        if (d.parentId == null) return null;
        cur = Number(d.parentId);
      }
      return null;
    };

    // 可见经销商集合
    let scopeIds: number[] | null;
    if (scope.scopeType === 'HQ') {
      scopeIds = null;
      if (q.dealerId != null) {
        if (!dealerMap.has(q.dealerId)) {
          throw openError(403, 'SCOPE_DENIED', '指定经销商不存在');
        }
        scopeIds = await this.dealerSubtree(q.dealerId);
      }
    } else {
      const baseIds = await this.dealerSubtree(scope.dealerId);
      if (q.dealerId != null) {
        if (!baseIds.includes(q.dealerId)) {
          throw openError(403, 'SCOPE_DENIED', '指定经销商超出操作人范围');
        }
        scopeIds = await this.dealerSubtree(q.dealerId);
      } else {
        scopeIds = baseIds;
      }
    }
    const scopeSet = scopeIds ? new Set(scopeIds) : null;

    // 有效门店集合（isStore=1 且未删）
    const validStoreIds = new Set<number>();
    for (const d of allDealers || []) {
      if (Number(d.isStore) === 1 && Number(d.isDeleted) === 0) {
        validStoreIds.add(Number(d.id));
      }
    }

    // 全部未删美导（isDeleted 为 0 或 NULL）
    const guideQb = this.userGuideEntity
      .createQueryBuilder('a')
      .select([
        'a.id',
        'a.name',
        'a.guideCode',
        'a.phone',
        'a.status',
        'a.dealerId',
        'a.dealerName',
        'a.brandId',
      ])
      .where('(a.isDeleted = 0 OR a.isDeleted IS NULL)');
    const aliveGuides = (await guideQb.getMany()) || [];
    const aliveGuideMap = new Map<number, any>();
    for (const g of aliveGuides) {
      aliveGuideMap.set(Number(g.id), g);
    }

    // 品牌过滤（仅 guides；brands=null 不过滤，空数组恒假，brandId=null 视为不匹配）
    const brandGuides =
      brands === null
        ? aliveGuides
        : brands.length === 0
        ? []
        : aliveGuides.filter(
            g => g.brandId != null && brands.includes(Number(g.brandId))
          );

    const ownerOf = (g: any) => {
      const ownerDealerId = resolveOwnerDealerId(g?.dealerId);
      const d = ownerDealerId != null ? dealerMap.get(ownerDealerId) : null;
      return {
        ownerDealerId,
        ownerDealerName: d?.name ?? g?.dealerName ?? null,
        ownerType: (isHqRow(d) ? 'HQ' : 'DEALER') as 'HQ' | 'DEALER',
      };
    };

    // 本范围美导
    const scopedGuides = brandGuides.filter(g => {
      if (!scopeSet) return true;
      const { ownerDealerId } = ownerOf(g);
      return ownerDealerId != null && scopeSet.has(ownerDealerId);
    });

    const { start, end } = utc8DateWindow(q.days);

    // 批量读取绑定关系与窗口内签到
    const [allBindings, windowVisits] = await Promise.all([
      this.userGuideStoreEntity.find(),
      this.guideStoreVisitEntity.find({
        where: { visitDate: Between(start, end) },
      }),
    ]);

    // 索引：guide → 绑定门店；store → 绑定美导（均只保留有效门店/未删美导）
    const bindingsByGuide = new Map<number, Set<number>>();
    const bindingsByStore = new Map<number, Set<number>>();
    for (const b of allBindings || []) {
      const gid = Number(b.guideId);
      const sid = Number(b.storeId);
      if (!aliveGuideMap.has(gid) || !validStoreIds.has(sid)) continue;
      if (!bindingsByGuide.has(gid)) bindingsByGuide.set(gid, new Set());
      bindingsByGuide.get(gid)!.add(sid);
      if (!bindingsByStore.has(sid)) bindingsByStore.set(sid, new Set());
      bindingsByStore.get(sid)!.add(gid);
    }

    // 索引：窗口内签到
    const visitsByGuide = new Map<number, any[]>();
    const visitsByGuideStore = new Map<string, any[]>();
    const visitsByStore = new Map<number, any[]>();
    const maxIso = (rows: any[]): string | null => {
      let latest: string | null = null;
      for (const r of rows) {
        const iso = this.formatTime(r?.visitedAt);
        if (iso && (latest === null || iso > latest)) latest = iso;
      }
      return latest;
    };
    for (const v of windowVisits || []) {
      const gid = Number(v.guideId);
      const sid = Number(v.storeId);
      const arr = visitsByGuide.get(gid) || [];
      arr.push(v);
      visitsByGuide.set(gid, arr);
      const key = `${gid}:${sid}`;
      const gsArr = visitsByGuideStore.get(key) || [];
      gsArr.push(v);
      visitsByGuideStore.set(key, gsArr);
      const sArr = visitsByStore.get(sid) || [];
      sArr.push(v);
      visitsByStore.set(sid, sArr);
    }

    // guides 组装
    let activeGuideCount = 0;
    const guides = scopedGuides.map(g => {
      const gid = Number(g.id);
      const boundStores = bindingsByGuide.get(gid) || new Set<number>();
      const gVisits = visitsByGuide.get(gid) || [];
      if (gVisits.length > 0) activeGuideCount++;
      const visitedBound = new Set<number>();
      for (const v of gVisits) {
        const sid = Number(v.storeId);
        if (boundStores.has(sid)) visitedBound.add(sid);
      }
      const storeCount = boundStores.size;
      const visitedStoreCount = visitedBound.size;
      const owner = ownerOf(g);
      const phone = g.phone != null ? String(g.phone).trim() : '';
      return {
        guideExtId: gid,
        name: g.name ?? '',
        guideCode: g.guideCode || null,
        phoneTail: phone.length >= 4 ? phone.slice(-4) : null,
        status: g.status != null ? Number(g.status) : null,
        ownerType: owner.ownerType,
        dealerId: owner.ownerDealerId ?? null,
        dealerName: owner.ownerDealerName ?? null,
        storeCount,
        visitedStoreCount,
        visitRate: this.ratio4(visitedStoreCount, storeCount),
        lastVisitAt: maxIso(gVisits),
      };
    });
    guides.sort((a, b) => a.guideExtId - b.guideExtId);

    // stores 组装：本辖区有效门店。
    // includeUnbound=false（缺省）：仅返回被任意有效美导绑定的门店；
    // includeUnbound=true：返回本辖区全部有效门店（未绑定门店 managingGuides=[]）。
    const scopedStores = (allDealers || []).filter((d: any) => {
      if (Number(d.isStore) !== 1 || Number(d.isDeleted) !== 0) return false;
      if (!scopeSet) return true;
      return d.parentId != null && scopeSet.has(Number(d.parentId));
    });
    // summary 口径恒按被绑定门店集合计算，与 includeUnbound 无关
    const boundStores = scopedStores.filter((d: any) =>
      bindingsByStore.has(Number(d.id))
    );
    const visibleStores = q.includeUnbound ? scopedStores : boundStores;
    const stores = visibleStores.map((d: any) => {
      const sid = Number(d.id);
      const managingIds = [...(bindingsByStore.get(sid) || [])].sort(
        (a, b) => a - b
      );
      const managingGuides = managingIds.map(gid => {
        const g = aliveGuideMap.get(gid);
        const owner = ownerOf(g);
        const gsVisits = visitsByGuideStore.get(`${gid}:${sid}`) || [];
        return {
          guideExtId: gid,
          name: g?.name ?? '',
          ownerType: owner.ownerType,
          visited: gsVisits.length > 0,
          lastVisitAt: maxIso(gsVisits),
        };
      });
      const sVisits = visitsByStore.get(sid) || [];
      const parent =
        d.parentId != null ? dealerMap.get(Number(d.parentId)) : null;
      const dealer = parent && Number(parent.isStore) !== 1 ? parent : null;
      return {
        storeExtId: sid,
        name: d.name ?? '',
        dealerId: dealer ? Number(dealer.id) : null,
        dealerName: dealer?.name ?? null,
        managingGuides,
        visitCount: sVisits.length,
        visited: sVisits.length > 0,
        lastVisitAt: maxIso(sVisits),
      };
    });
    stores.sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'zh')
    );

    // summary 门店指标：恒按被绑定门店集合（boundStores）统计
    const boundVisitedStoreCount = boundStores.filter(
      (d: any) => (visitsByStore.get(Number(d.id)) || []).length > 0
    ).length;
    const boundStoreCount = boundStores.length;
    return {
      days: q.days,
      generatedAt: new Date().toISOString(),
      summary: {
        guideCount: guides.length,
        activeGuideCount,
        storeCount: boundStoreCount,
        visitedStoreCount: boundVisitedStoreCount,
        visitRate: this.ratio4(boundVisitedStoreCount, boundStoreCount),
      },
      guides,
      stores,
    };
  }

  /** 比率保留 4 位小数，分母 0 返回 null */
  private ratio4(numerator: number, denominator: number): number | null {
    if (!denominator) return null;
    return Math.round((numerator / denominator) * 10000) / 10000;
  }

  /** 时间列归一 ISO(TypeORM raw 的 Date/字符串两种形态;空值原样) */
  private formatTime(v: any): string | null {
    if (v == null) return null;
    const d = v instanceof Date ? v : new Date(String(v).replace(/-/g, '/'));
    return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
  }

  // ── 门店健康度·mono 域指标(H2a;契约见 open_mall_contract StoreMetrics*)──

  /** mono 侧恒缺数据源的指标(出参恒 null,登记进 meta.missingMetrics,绝不编 0) */
  private static STORE_METRICS_MISSING = [
    'performanceAmountFen',
    'soldAmountFen',
  ];

  /**
   * GET /open/mall/query/store_metrics —— 门店健康度·mono 域指标聚合(H2a)
   *
   * 服务端对服务端批量查询：无员工操作人，鉴权恒等于签名凭据（scope+品牌），
   * 入参 dealerExternalIds 仅作查询过滤。指标口径（实现事实，改须与商城同步）：
   *   - performanceAmountFen / soldAmountFen：mono 无业绩/售出金额列，恒 null
   *     （登记进 meta.missingMetrics，绝不编造 0）；
   *   - stockCouponRedeemedCount：user_coupon.verifyDealerId+usedAt（status=1），
   *     存量券无品牌维度，不受凭据品牌过滤；
   *   - soldCount：inventory_sold_records.soldDealerId+soldTime（含已退，
   *     口径对齐 overview 先例）；
   *   - pointsBalanceTotal：user_expert.storeId → user_info(identity='expert')
   *     → user_account(accountType=1) 的 salePoints 合计（余额指标，与窗口无关）；
   *   - scanCount：员工扫码数（item_code_verify_flow identity 快照：expert 经
   *     user_expert.storeId、guide 经 user_guide.dealerId 归店；顾客扫码/未登录
   *     无门店锚点，不计入）。
   * 门店集合：dealer_dealer.isStore=1 AND isDeleted=0；未知/非门店 id 静默忽略。
   * 窗口含头含尾：dateStart 00:00:00 ≤ x ≤ dateEnd 23:59:59（服务器本地时区）。
   */
  async runStoreMetrics(
    credential: OpenCredential,
    rawQuery: Record<string, any>
  ) {
    const start = Date.now();
    const q: StoreMetricsQuery = parseOpenInput(
      StoreMetricsQuerySchema,
      this.normalizeStoreMetricsQuery(rawQuery)
    );
    // 严格自然日校验:正则过了但 2026-02-30 这类日期须拒绝,否则窗口静默落空
    for (const d of [q.dateStart, q.dateEnd]) {
      if (!this.isValidCalendarDate(d)) {
        throw openError(422, 'INVALID_PARAM', `日期不存在：${d}`);
      }
    }
    let result = 'OK';
    let rowCount = 0;
    try {
      const data = await this.storeMetrics(credential, q);
      rowCount = data.items.length;
      return data;
    } catch (e: any) {
      result = e?.code || 'INTERNAL_ERROR';
      throw e;
    } finally {
      // 审计不阻塞主流程(与员工范围查询同表;服务端对服务端无操作人,操作人列为空)
      try {
        await this.openMallQueryLogEntity.insert({
          credentialId: credential.credentialId,
          appId: credential.appId,
          adminUserId: null,
          staffUserId: null,
          queryType: 'store_metrics',
          scopeType: null,
          query: rawQuery,
          rowCount,
          costMs: Date.now() - start,
          result,
        });
      } catch (e) {
        // ignore
      }
    }
  }

  /** store_metrics 执行段:门店集合 → 四路聚合 → 逐店组装(缺源指标恒 null) */
  private async storeMetrics(credential: OpenCredential, q: StoreMetricsQuery) {
    // 门店集合:isStore=1 且未删;入参白名单仅作过滤(未知/非门店 id 静默忽略)
    const allStores = await this.dealerDealerEntity.find({
      select: ['id'],
      where: { isStore: 1, isDeleted: 0 },
    });
    const requested = q.dealerExternalIds ? new Set(q.dealerExternalIds) : null;
    const storeIds = allStores
      .map(s => s.id)
      .filter(id => requested === null || requested.has(id));
    if (storeIds.length === 0) {
      return {
        items: [],
        meta: {
          missingMetrics: [...MallOpenQueryService.STORE_METRICS_MISSING],
        },
      };
    }

    // 品牌范围 = 凭据品牌(无员工操作人,不做员工品牌交集);'*'=不过滤,空=恒假
    const brands = this.credentialBrands(credential);
    // 含头含尾自然日窗口(datetime 列与完整秒串比较,本地时区即容器 TZ)
    const winFrom = `${q.dateStart} 00:00:00`;
    const winTo = `${q.dateEnd} 23:59:59`;

    const [couponMap, soldMap, pointsMap, scanMap] = await Promise.all([
      this.couponRedeemedMap(storeIds, winFrom, winTo),
      this.soldCountMap(storeIds, winFrom, winTo, brands),
      this.pointsBalanceMap(storeIds, brands),
      this.scanCountMap(storeIds, winFrom, winTo, brands),
    ]);

    const items = storeIds.map(id => ({
      dealerExternalId: String(id),
      metrics: {
        performanceAmountFen: null,
        stockCouponRedeemedCount: couponMap.get(id) ?? 0,
        soldCount: soldMap.get(id) ?? 0,
        soldAmountFen: null,
        pointsBalanceTotal: pointsMap.get(id) ?? 0,
        scanCount: scanMap.get(id) ?? 0,
      },
    }));
    return {
      items,
      meta: {
        missingMetrics: [...MallOpenQueryService.STORE_METRICS_MISSING],
      },
    };
  }

  /** 入参归一:GET 传输 dealerExternalIds 为逗号分隔串(商城客户端 String() 拼参) */
  private normalizeStoreMetricsQuery(raw: Record<string, any>) {
    const rawIds = raw.dealerExternalIds;
    let dealerExternalIds: string[] | undefined;
    if (rawIds != null && rawIds !== '') {
      const arr = Array.isArray(rawIds) ? rawIds : String(rawIds).split(',');
      dealerExternalIds = arr
        .map((s: any) => String(s).trim())
        .filter((s: string) => s !== '');
      // 归一后为空视同缺省(=全部门店),与契约「空=全部 isStore=1」一致
      if (dealerExternalIds.length === 0) {
        dealerExternalIds = undefined;
      }
    }
    return { ...raw, dealerExternalIds };
  }

  /** 严格自然日校验(月份天数用本地 Date 求解,拒绝 2026-02-30 类日期) */
  private isValidCalendarDate(s: string): boolean {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1) return false;
    return d <= new Date(y, mo, 0).getDate();
  }

  /**
   * 品牌范围 = 凭据品牌(store_metrics 无员工操作人,不做员工品牌交集):
   * '*'→null 不过滤;具体列表→IN(空数组恒假,fail-closed)
   */
  private credentialBrands(credential: OpenCredential): number[] | null {
    if (credential.brandIds?.includes('*')) {
      return null;
    }
    return (credential.brandIds || [])
      .map(e => parseInt(e, 10))
      .filter(e => !isNaN(e));
  }

  /** 存量券核销数:user_coupon.status=1 且 verifyDealerId+usedAt 落窗;无品牌维度不受凭据品牌过滤 */
  private async couponRedeemedMap(
    storeIds: number[],
    winFrom: string,
    winTo: string
  ): Promise<Map<number, number>> {
    const qb = this.userCouponEntity
      .createQueryBuilder('a')
      .select('a.verifyDealerId', 'dealerId')
      .addSelect('COUNT(1)', 'cnt')
      .where('a.status = 1')
      .andWhere('a.verifyDealerId IS NOT NULL')
      .andWhere('a.verifyDealerId IN (:...storeIds)', { storeIds })
      .andWhere('a.usedAt >= :winFrom', { winFrom })
      .andWhere('a.usedAt <= :winTo', { winTo })
      .groupBy('a.verifyDealerId');
    const rows = await qb.getRawMany();
    return new Map(rows.map(r => [Number(r.dealerId), Number(r.cnt)]));
  }

  /** 售出数:sold_records.soldDealerId+soldTime,含已退(口径对齐 overview 先例) */
  private async soldCountMap(
    storeIds: number[],
    winFrom: string,
    winTo: string,
    brands: number[] | null
  ): Promise<Map<number, number>> {
    const qb = this.inventorySoldRecordsEntity
      .createQueryBuilder('a')
      .select('a.soldDealerId', 'dealerId')
      .addSelect('COUNT(1)', 'cnt')
      .where('a.soldDealerId IN (:...storeIds)', { storeIds })
      .andWhere('a.soldTime >= :winFrom', { winFrom })
      .andWhere('a.soldTime <= :winTo', { winTo });
    this.brandWhere(qb, 'a', brands);
    const rows = await qb.groupBy('a.soldDealerId').getRawMany();
    return new Map(rows.map(r => [Number(r.dealerId), Number(r.cnt)]));
  }

  /** 美容师销售积分余额:expert.storeId → user_info(identity=expert) → user_account(accountType=1) SUM(salePoints);余额与窗口无关 */
  private async pointsBalanceMap(
    storeIds: number[],
    brands: number[] | null
  ): Promise<Map<number, number>> {
    const qb = this.userExpertEntity
      .createQueryBuilder('e')
      .select('e.storeId', 'dealerId')
      .addSelect('COALESCE(SUM(ua.salePoints),0)', 'pts')
      .leftJoin(
        UserInfoEntity,
        'ui',
        "ui.identityId = e.id AND ui.identity = 'expert'"
      )
      .innerJoin(
        UserAccountEntity,
        'ua',
        'ua.userId = ui.id AND ua.accountType = 1'
      )
      .where('e.storeId IN (:...storeIds)', { storeIds });
    this.brandWhere(qb, 'ua', brands);
    const rows = await qb.groupBy('e.storeId').getRawMany();
    return new Map(rows.map(r => [Number(r.dealerId), Number(r.pts)]));
  }

  /** 员工扫码数:verify_flow.identity 快照归店(expert→storeId;guide→dealerId);顾客扫码/未登录无门店锚点不计 */
  private async scanCountMap(
    storeIds: number[],
    winFrom: string,
    winTo: string,
    brands: number[] | null
  ): Promise<Map<number, number>> {
    const expertQb = this.itemCodeVerifyFlowEntity
      .createQueryBuilder('f')
      .select('e.storeId', 'dealerId')
      .addSelect('COUNT(1)', 'cnt')
      .leftJoin(
        UserInfoEntity,
        'ui',
        "ui.id = f.userId AND ui.identity = 'expert'"
      )
      .innerJoin(UserExpertEntity, 'e', 'e.id = ui.identityId')
      .where('f.verifyTime >= :winFrom', { winFrom })
      .andWhere('f.verifyTime <= :winTo', { winTo })
      .andWhere('e.storeId IN (:...storeIds)', { storeIds });
    this.brandWhere(expertQb, 'f', brands);
    const guideQb = this.itemCodeVerifyFlowEntity
      .createQueryBuilder('f')
      .select('g.dealerId', 'dealerId')
      .addSelect('COUNT(1)', 'cnt')
      .leftJoin(
        UserInfoEntity,
        'ui2',
        "ui2.id = f.userId AND ui2.identity = 'guide'"
      )
      .innerJoin(UserGuideEntity, 'g', 'g.id = ui2.identityId')
      .where('f.verifyTime >= :winFrom', { winFrom })
      .andWhere('f.verifyTime <= :winTo', { winTo })
      .andWhere('g.dealerId IN (:...storeIds)', { storeIds });
    this.brandWhere(guideQb, 'f', brands);
    const [expertRows, guideRows] = await Promise.all([
      expertQb.groupBy('e.storeId').getRawMany(),
      guideQb.groupBy('g.dealerId').getRawMany(),
    ]);
    const map = new Map<number, number>();
    for (const r of [...expertRows, ...guideRows]) {
      const id = Number(r.dealerId);
      map.set(id, (map.get(id) || 0) + Number(r.cnt));
    }
    return map;
  }

  /**
   * 统一分页:size ≤ 200(契约 schema 已限),返回 {page,size,total,rows};
   * raw 键名 = 显式别名(不带表前缀),商城侧直接消费
   */
  private async paged(qb: SelectQueryBuilder<any>, q: StaffQuery) {
    const total = await qb.getCount();
    const rows = await qb
      .skip((q.page - 1) * q.size)
      .take(q.size)
      .getRawMany();
    return { page: q.page, size: q.size, total, rows };
  }

  /**
   * 今日零点(服务器本地时区)
   */
  private todayStart(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  /**
   * 当月起始时刻字符串 'YYYY-MM-01 00:00:00'(UTC+8)。
   * createTime 为 varchar 本地时间(容器 TZ=Asia/Shanghai 即 UTC+8),
   * 字典序即时间序,与 todayStart() 同口径
   */
  private monthStart(): string {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-01 00:00:00`;
  }
}

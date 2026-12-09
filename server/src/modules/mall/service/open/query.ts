import { Provide, Inject } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { InventoryStockEntity } from '../../../inventory/entity/stock';
import { InventoryTransferEntity } from '../../../inventory/entity/transfer';
import { InventorySoldRecordsEntity } from '../../../inventory/entity/soldRecords';
import { ItemCodeClaimEntity } from '../../../itemcode/entity/claim';
import { UserGuidePerformanceRecordEntity } from '../../../user/entity/guidePerformanceRecord';
import { ProductProductEntity } from '../../../product/entity/product';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserGuidePerformanceRecordEntity } from '../../../user/entity/guidePerformanceRecord';
import { UserAccountEntity } from '../../../user/entity/account';
import { UserInfoEntity } from '../../../user/entity/info';
import { OpenMallQueryLogEntity } from '../../entity/open_query_log';
import { StaffScopeService, StaffScope } from '../../../staff/service/scope';
import {
  QueryType,
  StaffQuery,
  StaffQuerySchema,
  CustomerActivityQuery,
  CustomerActivityQuerySchema,
} from '../../open_mall_contract';
import { OpenCredential, openError, parseOpenInput } from '../../open_error';

/**
 * 商城开放通道员工范围类只读查询(拆分方案 §5.3)
 *
 * 数据范围恒等于"操作人解析范围 ∩ 凭据品牌",入参中的范围类参数一律忽略;
 * 每次调用落审计日志(open_mall_query_log)。fail-closed:品牌交集为空不下发任何行。
 */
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

  @InjectEntityModel(UserGuidePerformanceRecordEntity)
  userGuidePerformanceRecordEntity: Repository<UserGuidePerformanceRecordEntity>;

  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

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
    const q: StaffQuery | CustomerActivityQuery =
      queryType === 'customer_activity'
        ? parseOpenInput(CustomerActivityQuerySchema, rawQuery)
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
    q: StaffQuery
  ) {
    switch (queryType) {
      case 'inventory':
        return this.inventory(credential, scope, q);
      case 'transfers':
        return this.transfers(credential, scope, q);
      case 'performance':
        return this.performance(credential, scope, q);
      case 'overview':
        return this.overview(credential, scope, q);
      case 'products':
        return this.products(credential, scope, q);
      case 'customer_activity':
        return this.customerActivity(
          credential,
          scope,
          q as CustomerActivityQuery
        );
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

  /** 时间列归一 ISO(TypeORM raw 的 Date/字符串两种形态;空值原样) */
  private formatTime(v: any): string | null {
    if (v == null) return null;
    const d = v instanceof Date ? v : new Date(String(v).replace(/-/g, '/'));
    return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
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

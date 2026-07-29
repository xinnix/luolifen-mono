import { Provide, Controller, Get, Inject, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Context } from '@midwayjs/koa';
import {
  format,
  subDays,
  differenceInCalendarDays,
  eachDayOfInterval,
} from 'date-fns';
import { OrderOrderEntity } from '../../../order/entity/order';
import { GoodsStockEntity } from '../../../goods/entity/stock';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { BaseSysUserService } from '../../../base/service/sys/user';

/**
 * 积分商城运营数据看板
 * - 有效订单口径：status IN (1,2,3)（已支付/已发货/已完成），排除待支付、已取消
 * - createTime 为 varchar（YYYY-MM-DD HH:mm:ss），区间用字符串比较
 * - 品牌隔离：超管 / 未配置 brandIds 的非超管 → 不限；其余仅看本人品牌；指定品牌越权 → 空集
 */
@Provide()
@CoolController() // 纯自定义看板接口，不暴露 CRUD
export class AdminDatapanelPointShopDashboardController extends BaseController {
  @InjectEntityModel(OrderOrderEntity)
  orderRepo: Repository<OrderOrderEntity>;
  @InjectEntityModel(GoodsStockEntity)
  stockRepo: Repository<GoodsStockEntity>;
  @InjectEntityModel(BrandBrandEntity)
  brandRepo: Repository<BrandBrandEntity>;

  @Inject()
  ctx: Context;

  @Inject()
  baseSysUserService: BaseSysUserService;

  // 有效订单状态：已支付 / 已发货 / 已完成
  private static readonly VALID_STATUS = [1, 2, 3];

  // 订单状态中文标签（与 order.ts 实体 dict 一致）
  private static readonly STATUS_LABELS: Record<number, string> = {
    0: '待支付',
    1: '已支付',
    2: '已发货',
    3: '已完成',
    4: '已取消',
  };

  /**
   * 解析当前登录用户可见的品牌范围
   * @param reqBrandId 前端选择的具体品牌（0/空=未选）
   * @returns null=不限；number[]=限定集合（空数组表示越权/无数据）
   */
  private async getBrandScope(reqBrandId?: number): Promise<number[] | null> {
    const admin = this.ctx?.admin as any;
    let permitted: number[] | null = null; // null 表示不限
    if (admin && admin.username !== 'admin') {
      const userInfo = await this.baseSysUserService.person(admin.userId);
      const ids = (userInfo.brandIds || [])
        .map((id: any) => Number(id))
        .filter((n: number) => Number.isFinite(n) && n > 0);
      if (ids.length > 0) permitted = ids;
    }
    const reqB = Number(reqBrandId);
    const hasReq = Number.isFinite(reqB) && reqB > 0;
    if (hasReq) {
      // 指定品牌必须在权限范围内，越权则置空集
      if (permitted && !permitted.includes(reqB)) return [];
      return [reqB];
    }
    return permitted;
  }

  /** 把品牌条件拼到 queryBuilder（自定义接口走原生 qb，可安全参数化） */
  private applyBrand(qb: any, brandIds: number[] | null, alias = 'o'): void {
    if (brandIds === null) return; // 不限
    if (brandIds.length === 0) {
      qb.andWhere('1 = 0');
      return;
    }
    qb.andWhere(`${alias}.brandId IN (:...brandIds)`, { brandIds });
  }

  private fmt(d: Date): string {
    return format(d, 'yyyy-MM-dd HH:mm:ss');
  }

  /**
   * 解析时间区间，同时返回本期与等长「上期」
   * 入参 startDate/endDate 为 'YYYY-MM-DD'；缺省时默认近 30 天
   */
  private resolveRanges(startDate?: string, endDate?: string) {
    let start: Date;
    let end: Date;
    if (startDate && endDate) {
      start = new Date(`${startDate}T00:00:00`);
      end = new Date(`${endDate}T23:59:59`);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
      start = subDays(end, 29);
      start.setHours(0, 0, 0, 0);
    }
    const days = Math.max(1, differenceInCalendarDays(end, start) + 1);
    const prevEnd = new Date(start.getTime() - 1); // 本期开始前一毫秒
    const prevStart = subDays(start, days);
    return {
      curStart: this.fmt(start),
      curEnd: this.fmt(end),
      prevStart: this.fmt(prevStart),
      prevEnd: this.fmt(prevEnd),
      curStartDate: start,
      curEndDate: end,
      days,
    };
  }

  /** 环比变化率（%） */
  private changeRate(current: number, previous: number): number {
    if (previous === 0) return current > 0 ? 100 : 0;
    return Math.round(((current - previous) / previous) * 100 * 100) / 100;
  }

  /** 构建带品牌+时间+有效状态过滤的订单 queryBuilder */
  private baseOrderQb(brandIds: number[] | null, start: string, end: string) {
    const qb = this.orderRepo
      .createQueryBuilder('o')
      .where('o.status IN (:...statuses)', {
        statuses: AdminDatapanelPointShopDashboardController.VALID_STATUS,
      })
      .andWhere('o.createTime >= :start', { start })
      .andWhere('o.createTime <= :end', { end });
    this.applyBrand(qb, brandIds);
    return qb;
  }

  /**
   * 一次查询 + 内存聚合，得到 4 个核心指标
   * goodsCount 用 goodsInfo[].count 之和（精确），非数组行数
   */
  private async aggregateMetrics(
    brandIds: number[] | null,
    start: string,
    end: string
  ) {
    const qb = this.baseOrderQb(brandIds, start, end).select([
      'o.userId AS userId',
      'o.points AS points',
      'o.goodsInfo AS goodsInfo',
    ]);
    const rows: any[] = await qb.getRawMany();

    let orderCount = 0;
    let totalPoints = 0;
    let goodsCount = 0;
    const userIds = new Set<number>();
    for (const r of rows) {
      orderCount++;
      totalPoints += Number(r.points) || 0;
      if (r.userId != null) userIds.add(Number(r.userId));
      // goodsInfo 为 simple-json，raw 查询返回字符串
      const info = r.goodsInfo;
      if (info) {
        try {
          const arr = typeof info === 'string' ? JSON.parse(info) : info;
          if (Array.isArray(arr)) {
            for (const g of arr) goodsCount += Number(g.count) || 0;
          }
        } catch {
          // 忽略损坏数据
        }
      }
    }
    return {
      orderCount,
      userCount: userIds.size,
      totalPoints,
      goodsCount,
    };
  }

  /**
   * 总览：4 个核心指标（含环比）+ 订单状态分布
   */
  @Get('/overview')
  async overview(
    @Query('brandId') brandId?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    const brandIds = await this.getBrandScope(brandId ? Number(brandId) : 0);
    const r = this.resolveRanges(startDate, endDate);

    const [cur, prev] = await Promise.all([
      this.aggregateMetrics(brandIds, r.curStart, r.curEnd),
      this.aggregateMetrics(brandIds, r.prevStart, r.prevEnd),
    ]);

    const metric = (
      cv: number,
      pv: number
    ): { value: number; prev: number; pct: number } => ({
      value: cv,
      prev: pv,
      pct: this.changeRate(cv, pv),
    });

    const metrics = {
      orderCount: metric(cur.orderCount, prev.orderCount),
      userCount: metric(cur.userCount, prev.userCount),
      totalPoints: metric(cur.totalPoints, prev.totalPoints),
      goodsCount: metric(cur.goodsCount, prev.goodsCount),
    };

    // 订单状态分布（本期，含全部状态 0-4，只按时间+品牌筛）
    const statusQb = this.orderRepo
      .createQueryBuilder('o')
      .select(['o.status AS status', 'COUNT(*) AS cnt'])
      .where('o.createTime >= :start', { start: r.curStart })
      .andWhere('o.createTime <= :end', { end: r.curEnd })
      .groupBy('o.status');
    this.applyBrand(statusQb, brandIds);
    const statusRows: any[] = await statusQb.getRawMany();
    const statusMap = new Map<number, number>();
    for (const row of statusRows) {
      statusMap.set(Number(row.status), Number(row.cnt));
    }
    const statusDist = [0, 1, 2, 3, 4].map(s => ({
      status: s,
      label:
        AdminDatapanelPointShopDashboardController.STATUS_LABELS[s] ?? '未知',
      count: statusMap.get(s) || 0,
    }));

    return this.ok({ metrics, statusDist });
  }

  /**
   * 兑换趋势：按日聚合的订单数 + 消耗积分（补零，避免断线）
   */
  @Get('/trend')
  async trend(
    @Query('brandId') brandId?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    const brandIds = await this.getBrandScope(brandId ? Number(brandId) : 0);
    const r = this.resolveRanges(startDate, endDate);

    const qb = this.baseOrderQb(brandIds, r.curStart, r.curEnd)
      .select([
        'DATE(o.createTime) AS d',
        'COUNT(*) AS orderCount',
        'COALESCE(SUM(o.points), 0) AS points',
      ])
      .groupBy('DATE(o.createTime)')
      .orderBy('d', 'ASC');
    const rows: any[] = await qb.getRawMany();
    const map = new Map<string, { orderCount: number; points: number }>();
    for (const row of rows) {
      // DATE() 经 mysql2 返回 Date 对象（或完整时间串），需统一归一为 yyyy-MM-dd，
      // 否则与下方 format(day, 'yyyy-MM-dd') 的 key 对不上，导致整条趋势恒为 0
      const key = format(new Date(row.d), 'yyyy-MM-dd');
      map.set(key, {
        orderCount: Number(row.orderCount) || 0,
        points: Number(row.points) || 0,
      });
    }

    // 按天补零
    const days = eachDayOfInterval({
      start: r.curStartDate,
      end: r.curEndDate,
    });
    const dates: string[] = [];
    const orderCount: number[] = [];
    const points: number[] = [];
    for (const day of days) {
      const key = format(day, 'yyyy-MM-dd');
      const v = map.get(key) || { orderCount: 0, points: 0 };
      dates.push(key);
      orderCount.push(v.orderCount);
      points.push(v.points);
    }

    return this.ok({ dates, orderCount, points });
  }

  /**
   * 热门兑换商品 Top N（积分精确归集自 goodsInfo[].totalPoints）
   * 内存聚合方案：兼容所有 MySQL 版本，时间+品牌过滤后订单量可控
   */
  @Get('/hotGoods')
  async hotGoods(
    @Query('brandId') brandId?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: number
  ) {
    const brandIds = await this.getBrandScope(brandId ? Number(brandId) : 0);
    const r = this.resolveRanges(startDate, endDate);
    const topN = Math.min(Math.max(Number(limit) || 10, 1), 50);

    const qb = this.baseOrderQb(brandIds, r.curStart, r.curEnd).select([
      'o.id AS orderId',
      'o.goodsInfo AS goodsInfo',
    ]);
    const rows: any[] = await qb.getRawMany();

    const agg = new Map<
      number,
      {
        goodsId: number;
        goodsName: string;
        goodsImage: string;
        orderIds: Set<number>;
        goodsQty: number;
        totalPoints: number;
      }
    >();
    for (const row of rows) {
      const info = row.goodsInfo;
      if (!info) continue;
      let arr: any[];
      try {
        arr = typeof info === 'string' ? JSON.parse(info) : info;
        if (!Array.isArray(arr)) continue;
      } catch {
        continue;
      }
      for (const g of arr) {
        const gid = Number(g.id);
        if (!Number.isFinite(gid) || gid <= 0) continue;
        let item = agg.get(gid);
        if (!item) {
          item = {
            goodsId: gid,
            goodsName: g.name || '',
            goodsImage: g.image || '',
            orderIds: new Set<number>(),
            goodsQty: 0,
            totalPoints: 0,
          };
          agg.set(gid, item);
        }
        item.orderIds.add(Number(row.orderId));
        item.goodsQty += Number(g.count) || 0;
        item.totalPoints += Number(g.totalPoints) || 0;
      }
    }

    const list = Array.from(agg.values())
      .map(it => ({
        goodsId: it.goodsId,
        goodsName: it.goodsName,
        goodsImage: it.goodsImage,
        exchangeCount: it.orderIds.size,
        goodsQty: it.goodsQty,
        totalPoints: it.totalPoints,
      }))
      .sort((a, b) => b.exchangeCount - a.exchangeCount)
      .slice(0, topN);

    // 批量回填剩余库存
    let stockMap = new Map<number, number>();
    if (list.length > 0) {
      const stocks = await this.stockRepo.find({
        where: list.map(it => ({ goodsId: it.goodsId })),
      });
      stockMap = new Map(stocks.map(s => [s.goodsId, s.currentStockQuantity]));
    }
    const result = list.map(it => ({
      ...it,
      currentStock: stockMap.has(it.goodsId)
        ? stockMap.get(it.goodsId) ?? null
        : null,
    }));

    return this.ok({ list: result });
  }

  /**
   * 品牌对比：跨品牌聚合订单数/用户数/消耗积分（忽略入参 brandId，但仍受权限约束）
   */
  @Get('/brandCompare')
  async brandCompare(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    // 始终取权限范围（不接收具体 brandId）
    const brandIds = await this.getBrandScope(0);
    const r = this.resolveRanges(startDate, endDate);

    const qb = this.orderRepo
      .createQueryBuilder('o')
      .leftJoin(BrandBrandEntity, 'b', 'b.id = o.brandId')
      .select([
        'o.brandId AS brandId',
        'b.name AS brandName',
        'COUNT(*) AS orderCount',
        'COUNT(DISTINCT o.userId) AS userCount',
        'COALESCE(SUM(o.points), 0) AS totalPoints',
      ])
      .where('o.status IN (:...statuses)', {
        statuses: AdminDatapanelPointShopDashboardController.VALID_STATUS,
      })
      .andWhere('o.createTime >= :start', { start: r.curStart })
      .andWhere('o.createTime <= :end', { end: r.curEnd })
      .groupBy('o.brandId')
      .addGroupBy('b.name')
      .orderBy('orderCount', 'DESC');
    this.applyBrand(qb, brandIds);
    const rows: any[] = await qb.getRawMany();

    const totalOrder = rows.reduce(
      (s, x) => s + (Number(x.orderCount) || 0),
      0
    );
    const totalPoints = rows.reduce(
      (s, x) => s + (Number(x.totalPoints) || 0),
      0
    );

    const list = rows.map(x => {
      const oc = Number(x.orderCount) || 0;
      const tp = Number(x.totalPoints) || 0;
      return {
        brandId: Number(x.brandId),
        brandName: x.brandName || '未命名品牌',
        orderCount: oc,
        userCount: Number(x.userCount) || 0,
        totalPoints: tp,
        orderPct:
          totalOrder > 0 ? Math.round((oc / totalOrder) * 1000) / 10 : 0,
        pointsPct:
          totalPoints > 0 ? Math.round((tp / totalPoints) * 1000) / 10 : 0,
      };
    });

    return this.ok({ list });
  }
}

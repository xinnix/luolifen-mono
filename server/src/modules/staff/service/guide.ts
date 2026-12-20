import { Provide } from '@midwayjs/core';
import { CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Between, Equal, In, Repository } from 'typeorm';
import { z } from 'zod';
import { StaffScope } from './scope';
import { UserGuideEntity } from '../../user/entity/guide';
import { UserGuideStoreEntity } from '../../user/entity/guideStore';
import { GuideStoreVisitEntity } from '../../user/entity/guideStoreVisit';
import { DealerDealerEntity } from '../../dealer/entity/dealer';

/** UTC+8 偏移毫秒数 */
const UTC8_OFFSET_MS = 8 * 3600 * 1000;

/**
 * 取某时刻的 UTC+8 日桶日期字符串（YYYY-MM-DD）
 */
export function utc8DateString(now: Date = new Date()): string {
  return new Date(now.getTime() + UTC8_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * 计算 UTC+8 日桶窗口 [今天-(days-1), 今天]（含头含尾）
 */
export function utc8DateWindow(
  days: number,
  now: Date = new Date()
): { start: string; end: string } {
  const end = utc8DateString(now);
  const endMs = Date.parse(`${end}T00:00:00.000Z`);
  const start = new Date(endMs - (days - 1) * 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
  return { start, end };
}

/**
 * 两坐标间球面距离（米），与 performance.ts 的 distance() 同公式（Haversine）
 */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * 时间列归一 ISO 字符串（兼容 Date / 'YYYY-MM-DD HH:mm:ss' 字符串）
 */
export function toIsoString(v: any): string | null {
  if (v == null) return null;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : v.toISOString();
  }
  const d = new Date(String(v).replace(/-/g, '/'));
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
}

/**
 * 解析门店坐标（dealer_dealer.coordinates 为 simple-array，格式 [lat, lng]）
 * 缺失或非数字返回 null（门店无坐标 → 签到距离校验放行）
 */
export function parseStoreCoordinates(
  coordinates: any
): { lat: number; lng: number } | null {
  if (!coordinates) return null;
  const arr = Array.isArray(coordinates)
    ? coordinates
    : String(coordinates).split(',');
  if (arr.length < 2) return null;
  const lat = Number(arr[0]);
  const lng = Number(arr[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/**
 * 签到允许的最大距离（米）：环境变量 GUIDE_VISIT_MAX_DISTANCE_M，默认 500。
 * 不新增数据库配置列，按部署环境变量调整。
 */
export function getMaxVisitDistanceMeters(): number {
  const raw = Number(process.env.GUIDE_VISIT_MAX_DISTANCE_M);
  if (Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  return 500;
}

const CheckinBodySchema = z.object({
  storeId: z.number().int().positive('门店ID不正确'),
  latitude: z.number().refine(Number.isFinite, '纬度不正确'),
  longitude: z.number().refine(Number.isFinite, '经度不正确'),
});

/**
 * 美导巡店与下辖门店服务（员工端 /app/staff/guide/*）
 *
 * 身份与门店范围一律取自员工 token 解析出的 StaffScope，
 * 请求体里的 guideId / dealerId 一律不信。
 */
@Provide()
export class StaffGuideService {
  @InjectEntityModel(UserGuideEntity)
  guideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(UserGuideStoreEntity)
  guideStoreEntity: Repository<UserGuideStoreEntity>;

  @InjectEntityModel(GuideStoreVisitEntity)
  visitEntity: Repository<GuideStoreVisitEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerEntity: Repository<DealerDealerEntity>;

  /**
   * 校验当前员工是启用状态的美导档案；否则拒绝
   */
  async requireGuideProfile(scope: StaffScope): Promise<UserGuideEntity> {
    if (!scope?.guideId) {
      throw new CoolCommException('仅美导可查看下辖门店');
    }
    const guide = await this.guideEntity.findOneBy({
      id: Equal(scope.guideId),
    });
    if (!guide || guide.status !== 1 || Number(guide.isDeleted) === 1) {
      throw new CoolCommException('仅美导可查看下辖门店');
    }
    return guide;
  }

  /**
   * 美导下辖门店列表（含今日是否已签到、最近签到时间）
   */
  async getStores(scope: StaffScope) {
    const guide = await this.requireGuideProfile(scope);
    const bindings = await this.guideStoreEntity.find({
      where: { guideId: guide.id },
      select: ['storeId'],
    });
    const storeIds = [...new Set(bindings.map(b => Number(b.storeId)))];
    const guideInfo = {
      id: guide.id,
      name: guide.name,
      guideCode: guide.guideCode ?? null,
    };
    if (storeIds.length === 0) {
      return { guide: guideInfo, stores: [] };
    }
    const stores = await this.dealerEntity.find({
      where: { id: In(storeIds), isStore: 1, isDeleted: 0 },
      select: ['id', 'name', 'address', 'parentId'],
    });
    if (stores.length === 0) {
      return { guide: guideInfo, stores: [] };
    }

    const parentIds = [
      ...new Set(
        stores
          .map(s => Number(s.parentId))
          .filter(id => Number.isInteger(id) && id > 0)
      ),
    ];
    const parents =
      parentIds.length > 0
        ? await this.dealerEntity.find({
            where: { id: In(parentIds) },
            select: ['id', 'name'],
          })
        : [];
    const parentMap = new Map(
      parents.map(p => [p.id, p.name] as [number, string])
    );

    const today = utc8DateString();
    const [todayVisits, lastRows] = await Promise.all([
      this.visitEntity.find({
        where: { guideId: guide.id, visitDate: today },
        select: ['storeId'],
      }),
      this.visitEntity
        .createQueryBuilder('v')
        .select('v.storeId', 'storeId')
        .addSelect('MAX(v.visitedAt)', 'lastVisitAt')
        .where('v.guideId = :guideId', { guideId: guide.id })
        .groupBy('v.storeId')
        .getRawMany(),
    ]);
    const todaySet = new Set(todayVisits.map(v => Number(v.storeId)));
    const lastMap = new Map<number, string>();
    for (const row of lastRows || []) {
      const iso = toIsoString(row?.lastVisitAt);
      if (row?.storeId != null && iso) {
        lastMap.set(Number(row.storeId), iso);
      }
    }

    stores.sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'zh')
    );
    return {
      guide: guideInfo,
      stores: stores.map(s => ({
        storeId: s.id,
        name: s.name,
        address: s.address ?? null,
        dealerId: s.parentId != null ? Number(s.parentId) : null,
        dealerName:
          s.parentId != null ? parentMap.get(Number(s.parentId)) ?? null : null,
        checkedToday: todaySet.has(Number(s.id)),
        lastVisitAt: lastMap.get(Number(s.id)) ?? null,
      })),
    };
  }

  /**
   * 美导到店签到
   *
   * 校验顺序（错误文案直接给 staffapp 展示）：
   *   1. 美导身份（启用档案）
   *   2. storeId 必须在该美导下辖门店绑定中
   *   3. 门店档案存在、isStore=1 且未删
   *   4. 计算 UTC+8 日桶 visitDate 与签到时刻 visitedAt
   *   5. 门店有坐标时校验距离（GUIDE_VISIT_MAX_DISTANCE_M，默认 500 米）；
   *      无坐标放行，distanceMeters 记 null
   *   6. 幂等：同 (guideId, storeId, visitDate) 已存在返回已有记录
   *      （idempotent=true），并发撞唯一键同按幂等处理
   *   7. 插入成功 idempotent=false
   */
  async checkin(scope: StaffScope, body: any) {
    const guide = await this.requireGuideProfile(scope);

    if (body?.storeId == null) {
      throw new CoolCommException('门店ID不能为空');
    }
    if (body?.latitude == null) {
      throw new CoolCommException('纬度不能为空');
    }
    if (body?.longitude == null) {
      throw new CoolCommException('经度不能为空');
    }
    // 兼容数字字符串（小程序表单偶发），归一后再走 zod
    const normalized = {
      storeId: Number(body.storeId),
      latitude: Number(body.latitude),
      longitude: Number(body.longitude),
    };
    const parsed = CheckinBodySchema.safeParse(normalized);
    if (!parsed.success) {
      throw new CoolCommException(
        parsed.error.issues[0]?.message || '参数错误'
      );
    }
    const { storeId, latitude, longitude } = parsed.data;

    const binding = await this.guideStoreEntity.findOneBy({
      guideId: guide.id,
      storeId,
    });
    if (!binding) {
      throw new CoolCommException('该门店不在您的下辖门店中');
    }

    const store = await this.dealerEntity.findOneBy({ id: storeId });
    if (
      !store ||
      Number(store.isStore) !== 1 ||
      Number(store.isDeleted) === 1
    ) {
      throw new CoolCommException('门店不存在或已停用');
    }

    const visitDate = utc8DateString();
    const visitedAt = new Date();

    // 距离校验：门店无坐标放行，distanceMeters 记 null
    let distanceMeters: number | null = null;
    const coords = parseStoreCoordinates(store.coordinates);
    if (coords) {
      const meters = Math.round(
        haversineMeters(latitude, longitude, coords.lat, coords.lng)
      );
      const maxDistance = getMaxVisitDistanceMeters();
      if (meters > maxDistance) {
        throw new CoolCommException(
          `您距离该门店约 ${meters} 米，超出签到范围（${maxDistance} 米内）`
        );
      }
      distanceMeters = meters;
    }

    // 幂等：同店同天已签到直接返回
    const existing = await this.visitEntity.findOneBy({
      guideId: guide.id,
      storeId,
      visitDate,
    });
    if (existing) {
      return this.buildCheckinResult(existing, store.name, true);
    }

    try {
      const row = this.visitEntity.create({
        guideId: guide.id,
        storeId,
        visitDate,
        visitedAt,
        latitude,
        longitude,
        distanceMeters,
        source: 'CHECKIN',
      });
      const saved = await this.visitEntity.save(row);
      return this.buildCheckinResult(
        { ...saved, visitedAt: saved?.visitedAt ?? visitedAt },
        store.name,
        false
      );
    } catch (err: any) {
      // 并发插入撞唯一键 → 按幂等处理
      const isDup =
        err?.code === 'ER_DUP_ENTRY' ||
        err?.errno === 1062 ||
        String(err?.message || '').includes('Duplicate entry');
      if (isDup) {
        const row = await this.visitEntity.findOneBy({
          guideId: guide.id,
          storeId,
          visitDate,
        });
        if (row) {
          return this.buildCheckinResult(row, store.name, true);
        }
      }
      throw err;
    }
  }

  /** 签到结果统一出参（visitedAt 统一 ISO 字符串） */
  private buildCheckinResult(row: any, storeName: string, idempotent: boolean) {
    return {
      id: row.id,
      guideId: Number(row.guideId),
      storeId: Number(row.storeId),
      storeName,
      visitDate: row.visitDate,
      visitedAt: toIsoString(row.visitedAt),
      distanceMeters:
        row.distanceMeters != null ? Number(row.distanceMeters) : null,
      idempotent,
    };
  }

  /**
   * 美导本人近期签到记录（days 1..90 默认 30，按 visitDate 窗口含今天）
   * 按 visitedAt 倒序，上限 200 条。
   */
  async visits(scope: StaffScope, daysInput?: any) {
    const guide = await this.requireGuideProfile(scope);
    const days =
      daysInput === undefined || daysInput === null || daysInput === ''
        ? 30
        : Number(daysInput);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      throw new CoolCommException('days 取值范围为 1-90');
    }
    const { start, end } = utc8DateWindow(days);
    const rows = await this.visitEntity.find({
      where: {
        guideId: guide.id,
        visitDate: Between(start, end),
      },
      order: { visitedAt: 'DESC', id: 'DESC' },
      take: 200,
    });
    const storeIds = [...new Set(rows.map(r => Number(r.storeId)))];
    const stores =
      storeIds.length > 0
        ? await this.dealerEntity.find({
            where: { id: In(storeIds) },
            select: ['id', 'name'],
          })
        : [];
    const nameMap = new Map(stores.map(s => [Number(s.id), s.name]));
    return {
      days,
      items: rows.map(r => ({
        storeId: Number(r.storeId),
        storeName: nameMap.get(Number(r.storeId)) ?? '',
        visitDate: r.visitDate,
        visitedAt: toIsoString(r.visitedAt),
      })),
    };
  }
}

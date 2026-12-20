import 'reflect-metadata';
import { StaffGuideService } from '../src/modules/staff/service/guide';
import {
  utc8DateString,
  utc8DateWindow,
  haversineMeters,
  parseStoreCoordinates,
} from '../src/modules/staff/service/guide';
import { StaffScope } from '../src/modules/staff/service/scope';

/**
 * 美导巡店签到单测：
 * 身份校验、下辖门店校验、距离超限拒绝、同天幂等、门店无坐标放行、UTC+8 日桶窗口。
 * 不连数据库，仓库以内存假件替代。
 */

function scopeOf(partial: Partial<StaffScope> = {}): StaffScope {
  return {
    scopeType: 'SELF_GUID',
    adminId: 10,
    staffUserId: 20,
    dealerId: 25,
    dealerName: '杭州经销',
    isStore: false,
    dealerPath: [1, 25],
    brandIds: [1],
    roles: [],
    guideId: 11,
    name: '张美导',
    phone: '13800008000',
    ...partial,
  } as StaffScope;
}

const GUIDE = {
  id: 11,
  name: '张美导',
  guideCode: 'G1',
  status: 1,
  isDeleted: 0,
};

const NEAR_STORE = {
  id: 88,
  name: '滨江银泰店',
  isStore: 1,
  isDeleted: 0,
  parentId: 25,
  coordinates: ['30.2741', '120.1551'],
};

function buildSvc(opts: {
  guide?: any;
  binding?: boolean;
  store?: any;
  existing?: any;
  dupRow?: any;
  saveError?: any;
} = {}) {
  const svc: any = Object.create(StaffGuideService.prototype);
  const visits: any[] = [];
  let findOneCalls = 0;
  svc.guideEntity = {
    findOneBy: jest.fn(async () =>
      opts.guide === undefined ? GUIDE : opts.guide
    ),
  };
  svc.guideStoreEntity = {
    findOneBy: jest.fn(async ({ storeId }: any) =>
      opts.binding === false ? null : { guideId: 11, storeId }
    ),
    find: jest.fn(async () => []),
  };
  svc.dealerEntity = {
    findOneBy: jest.fn(async () =>
      opts.store === undefined ? NEAR_STORE : opts.store
    ),
    find: jest.fn(async () => []),
  };
  svc.visitEntity = {
    findOneBy: jest.fn(async () => {
      findOneCalls++;
      if (opts.existing) return opts.existing;
      if (opts.dupRow && findOneCalls > 1) return opts.dupRow;
      return null;
    }),
    create: (row: any) => row,
    save: jest.fn(async (row: any) => {
      if (opts.saveError) throw opts.saveError;
      const saved = { id: 101, ...row };
      visits.push(saved);
      return saved;
    }),
    find: jest.fn(async () => []),
    createQueryBuilder: jest.fn(),
  };
  return { svc, visits };
}

afterEach(() => {
  jest.useRealTimers();
  delete process.env.GUIDE_VISIT_MAX_DISTANCE_M;
});

describe('美导身份与下辖门店校验', () => {
  it('非美导身份拒绝（guideId 缺失）', async () => {
    const { svc } = buildSvc();
    await expect(
      svc.checkin(scopeOf({ guideId: undefined }), {
        storeId: 88,
        latitude: 30.2741,
        longitude: 120.1551,
      })
    ).rejects.toThrow('仅美导可查看下辖门店');
  });

  it('美导档案禁用拒绝', async () => {
    const { svc } = buildSvc({ guide: { ...GUIDE, status: 0 } });
    await expect(svc.getStores(scopeOf())).rejects.toThrow(
      '仅美导可查看下辖门店'
    );
  });

  it('门店不在下辖门店中拒绝', async () => {
    const { svc } = buildSvc({ binding: false });
    const save = svc.visitEntity.save;
    await expect(
      svc.checkin(scopeOf(), {
        storeId: 88,
        latitude: 30.2741,
        longitude: 120.1551,
      })
    ).rejects.toThrow('该门店不在您的下辖门店中');
    expect(save).not.toHaveBeenCalled();
  });
});

describe('签到距离校验', () => {
  it('范围外（超出 500 米）拒绝并提示距离', async () => {
    const { svc } = buildSvc();
    const save = svc.visitEntity.save;
    await expect(
      svc.checkin(scopeOf(), {
        storeId: 88,
        latitude: 30.3,
        longitude: 120.2,
      })
    ).rejects.toThrow(/您距离该门店约 \d+ 米，超出签到范围（500 米内）/);
    expect(save).not.toHaveBeenCalled();
  });

  it('阈值可由环境变量 GUIDE_VISIT_MAX_DISTANCE_M 调整', async () => {
    process.env.GUIDE_VISIT_MAX_DISTANCE_M = '10000';
    const { svc } = buildSvc();
    const res = await svc.checkin(scopeOf(), {
      storeId: 88,
      latitude: 30.3,
      longitude: 120.2,
    });
    expect(res.idempotent).toBe(false);
    expect(res.distanceMeters).toBeGreaterThan(500);
  });

  it('范围内签到成功，记录 distanceMeters', async () => {
    const { svc } = buildSvc();
    const res = await svc.checkin(scopeOf(), {
      storeId: 88,
      latitude: 30.2741,
      longitude: 120.1551,
    });
    expect(res).toMatchObject({
      id: 101,
      guideId: 11,
      storeId: 88,
      storeName: '滨江银泰店',
      idempotent: false,
      distanceMeters: 0,
    });
    expect(typeof res.visitedAt).toBe('string');
  });

  it('门店无坐标放行，distanceMeters 记 null', async () => {
    const { svc } = buildSvc({
      store: { ...NEAR_STORE, coordinates: null },
    });
    const res = await svc.checkin(scopeOf(), {
      storeId: 88,
      latitude: 30.3,
      longitude: 120.2,
    });
    expect(res.idempotent).toBe(false);
    expect(res.distanceMeters).toBeNull();
  });

  it('坐标解析与 haversine 距离', () => {
    expect(parseStoreCoordinates(null)).toBeNull();
    expect(parseStoreCoordinates([])).toBeNull();
    expect(parseStoreCoordinates(['abc', '1'])).toBeNull();
    expect(parseStoreCoordinates(['30.2741', '120.1551'])).toEqual({
      lat: 30.2741,
      lng: 120.1551,
    });
    expect(
      haversineMeters(30.2741, 120.1551, 30.2741, 120.1551)
    ).toBeCloseTo(0, 5);
    // 约 1 度纬度 ≈ 111km
    expect(haversineMeters(30, 120, 31, 120)).toBeGreaterThan(110000);
  });
});

describe('同天幂等', () => {
  it('同 (guideId, storeId, visitDate) 已存在返回已有记录且不重复插入', async () => {
    const existing = {
      id: 5,
      guideId: 11,
      storeId: 88,
      visitDate: '2026-12-20',
      visitedAt: new Date('2026-12-20T01:00:00Z'),
      distanceMeters: 12,
    };
    const { svc } = buildSvc({ existing });
    jest.useFakeTimers().setSystemTime(new Date('2026-12-20T02:00:00Z'));
    const res = await svc.checkin(scopeOf(), {
      storeId: 88,
      latitude: 30.2741,
      longitude: 120.1551,
    });
    expect(res).toMatchObject({
      id: 5,
      idempotent: true,
      visitDate: '2026-12-20',
      distanceMeters: 12,
      visitedAt: '2026-12-20T01:00:00.000Z',
    });
    expect(svc.visitEntity.save).not.toHaveBeenCalled();
  });

  it('并发插入撞唯一键（ER_DUP_ENTRY）按幂等处理', async () => {
    const dupRow = {
      id: 6,
      guideId: 11,
      storeId: 88,
      visitDate: '2026-12-20',
      visitedAt: new Date('2026-12-20T02:00:00Z'),
      distanceMeters: 0,
    };
    const { svc } = buildSvc({
      dupRow,
      saveError: Object.assign(new Error('Duplicate entry'), {
        code: 'ER_DUP_ENTRY',
      }),
    });
    jest.useFakeTimers().setSystemTime(new Date('2026-12-20T02:00:00Z'));
    const res = await svc.checkin(scopeOf(), {
      storeId: 88,
      latitude: 30.2741,
      longitude: 120.1551,
    });
    expect(res.idempotent).toBe(true);
    expect(res.id).toBe(6);
  });
});

describe('UTC+8 日桶窗口', () => {
  it('UTC+8 跨日边界：16:00Z 起算次日', () => {
    expect(utc8DateString(new Date('2026-12-19T15:59:59Z'))).toBe(
      '2026-12-19'
    );
    expect(utc8DateString(new Date('2026-12-19T16:00:00Z'))).toBe(
      '2026-12-20'
    );
  });

  it('窗口 [today-(days-1), today] 含头含尾', () => {
    const now = new Date('2026-12-19T16:30:00Z'); // UTC+8 2026-12-20
    expect(utc8DateWindow(30, now)).toEqual({
      start: '2026-11-21',
      end: '2026-12-20',
    });
    expect(utc8DateWindow(1, now)).toEqual({
      start: '2026-12-20',
      end: '2026-12-20',
    });
  });

  it('签到 visitDate 取 UTC+8 日桶', async () => {
    const { svc } = buildSvc();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-19T16:30:00Z'));
    const res = await svc.checkin(scopeOf(), {
      storeId: 88,
      latitude: 30.2741,
      longitude: 120.1551,
    });
    expect(res.visitDate).toBe('2026-12-20');
  });

  it('visits 按窗口查询且 days 限制 1..90', async () => {
    const { svc } = buildSvc();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-19T16:30:00Z'));
    let capturedWhere: any;
    svc.visitEntity.find = jest.fn(async (arg: any) => {
      capturedWhere = arg?.where;
      return [];
    });
    const res = await svc.visits(scopeOf(), '7');
    expect(res).toEqual({ days: 7, items: [] });
    expect(capturedWhere.guideId).toBe(11);
    expect(capturedWhere.visitDate._value).toEqual([
      '2026-12-14',
      '2026-12-20',
    ]);
    await expect(svc.visits(scopeOf(), '0')).rejects.toThrow(
      'days 取值范围为 1-90'
    );
    await expect(svc.visits(scopeOf(), '91')).rejects.toThrow(
      'days 取值范围为 1-90'
    );
  });
});

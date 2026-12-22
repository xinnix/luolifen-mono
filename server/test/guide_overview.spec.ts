import {
  EXAMPLE_GUIDE_OVERVIEW_RESPONSE,
  GuideOverviewQuerySchema,
  GuideOverviewResponseSchema,
  QUERY_ENDPOINTS,
  QUERY_SCOPES,
} from '../src/modules/mall/open_mall_contract';
import { OpenChannelError } from '../src/modules/mall/open_error';
import { MallOpenQueryService } from '../src/modules/mall/service/open/query';
import { StaffScope } from '../src/modules/staff/service/scope';

/**
 * 美导巡店总览 guide_overview 聚合单测：
 * 契约 schema、DEALER/HQ 范围、总部美导计入 managingGuides、
 * 到店率分母 0→null、窗口边界、越权 dealerId 403。
 */

const CRED = (brandIds: string[] = ['*'], scopes: string[] = ['query:guide_overview']) =>
  ({
    appId: 'mall_test',
    brandIds,
    scopes,
    credentialId: 1,
  } as any);

function scopeOf(partial: Partial<StaffScope>): StaffScope {
  return {
    scopeType: 'DEALER',
    adminId: 10,
    staffUserId: 20,
    dealerId: 25,
    dealerName: '杭州经销',
    isStore: false,
    dealerPath: [1, 25],
    brandIds: [1],
    roles: [],
    name: '经销商',
    phone: '13800000000',
    ...partial,
  } as StaffScope;
}

const DEALERS = [
  { id: 1, name: '总部', level: 0, parentId: null, isStore: 0, isDeleted: 0 },
  { id: 25, name: '杭州经销', level: 1, parentId: 1, isStore: 0, isDeleted: 0 },
  { id: 26, name: '宁波经销', level: 1, parentId: 1, isStore: 0, isDeleted: 0 },
  { id: 88, name: '滨江银泰店', level: 2, parentId: 25, isStore: 1, isDeleted: 0 },
  { id: 89, name: '西湖文化广场店', level: 2, parentId: 25, isStore: 1, isDeleted: 0 },
  { id: 90, name: '宁波天一店', level: 2, parentId: 26, isStore: 1, isDeleted: 0 },
  { id: 91, name: '已删门店', level: 2, parentId: 25, isStore: 1, isDeleted: 1 },
];

const GUIDES = [
  {
    id: 11,
    name: '张美导',
    guideCode: 'G1',
    phone: '13800008000',
    status: 1,
    dealerId: 25,
    dealerName: '杭州经销',
    brandId: 1,
  },
  {
    id: 12,
    name: '总部美导',
    guideCode: null,
    phone: null,
    status: 1,
    dealerId: 1,
    dealerName: '总部',
    brandId: 1,
  },
  {
    id: 13,
    name: '宁波美导',
    guideCode: 'G3',
    phone: '13900009000',
    status: 1,
    dealerId: 26,
    dealerName: '宁波经销',
    brandId: 2,
  },
  {
    id: 15,
    name: '无店美导',
    guideCode: 'G5',
    phone: '13700007000',
    status: 1,
    dealerId: 25,
    dealerName: '杭州经销',
    brandId: 1,
  },
];

const BINDINGS = [
  { guideId: 11, storeId: 88 },
  { guideId: 11, storeId: 89 },
  { guideId: 12, storeId: 88 }, // 总部美导下辖门店
  { guideId: 14, storeId: 90 }, // 已删美导的绑定，应忽略
];

const VISITS = [
  {
    id: 1,
    guideId: 11,
    storeId: 88,
    visitDate: '2026-11-21', // 窗口起始边界（含）
    visitedAt: new Date('2026-11-21T01:00:00Z'),
  },
  {
    id: 2,
    guideId: 11,
    storeId: 89,
    visitDate: '2026-11-20', // 窗口外（排除）
    visitedAt: new Date('2026-11-20T01:00:00Z'),
  },
  {
    id: 3,
    guideId: 11,
    storeId: 88,
    visitDate: '2026-12-20', // 窗口结束边界（含）
    visitedAt: new Date('2026-12-20T03:00:00Z'),
  },
  {
    id: 4,
    guideId: 12,
    storeId: 88,
    visitDate: '2026-12-20',
    visitedAt: new Date('2026-12-20T04:00:00Z'),
  },
];

function buildService(opts: { scope: StaffScope; guides?: any[]; dealers?: any[]; bindings?: any[]; visits?: any[] }) {
  const svc: any = new MallOpenQueryService();
  const dealers = opts.dealers ?? DEALERS;
  const guides = opts.guides ?? GUIDES;
  const bindings = opts.bindings ?? BINDINGS;
  const visits = opts.visits ?? VISITS;
  const qbCalls: any[] = [];

  svc.staffScopeService = {
    resolveByStaffUserId: jest.fn(async () => opts.scope),
  };
  svc.openMallQueryLogEntity = {
    insert: async (row: any) => {
      svc.__auditRow = row;
    },
  };
  svc.dealerDealerEntity = {
    find: jest.fn(async (arg?: any) => {
      if (arg?.select) {
        return dealers.map(d => ({ id: d.id, parentId: d.parentId }));
      }
      return dealers;
    }),
  };
  const qb: any = {};
  ['select', 'where', 'andWhere'].forEach(m => {
    qb[m] = (...args: any[]) => {
      qbCalls.push([m, ...args]);
      return qb;
    };
  });
  qb.getMany = async () => guides;
  svc.userGuideEntity = {
    createQueryBuilder: jest.fn(() => qb),
    __qbCalls: qbCalls,
  };
  svc.userGuideStoreEntity = {
    find: jest.fn(async () => bindings),
  };
  svc.guideStoreVisitEntity = {
    find: jest.fn(async (arg: any) => {
      const op = arg?.where?.visitDate;
      const range = op?._value;
      if (Array.isArray(range)) {
        return visits.filter(v => v.visitDate >= range[0] && v.visitDate <= range[1]);
      }
      return visits;
    }),
  };
  return svc;
}

beforeAll(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-20T04:00:00Z'));
});
afterAll(() => {
  jest.useRealTimers();
});

describe('guide_overview 契约', () => {
  it('端点与作用域登记', () => {
    expect(QUERY_ENDPOINTS.guide_overview).toBe('/open/mall/query/guide_overview');
    expect(QUERY_SCOPES.guide_overview).toBe('query:guide_overview');
  });

  it('示例响应恒过 GuideOverviewResponseSchema', () => {
    const r = GuideOverviewResponseSchema.safeParse(EXAMPLE_GUIDE_OVERVIEW_RESPONSE);
    expect(r.success).toBe(true);
  });

  it('入参 schema：days 默认 30、范围 1..90，staffUserId 必填', () => {
    expect(GuideOverviewQuerySchema.parse({ staffUserId: 20 })).toMatchObject({
      staffUserId: 20,
      days: 30,
    });
    expect(() =>
      GuideOverviewQuerySchema.parse({ staffUserId: 20, days: 91 })
    ).toThrow();
    expect(() =>
      GuideOverviewQuerySchema.parse({ staffUserId: 20, days: 0 })
    ).toThrow();
    expect(() => GuideOverviewQuerySchema.parse({})).toThrow();
  });
});

describe('guide_overview DEALER 范围', () => {
  it('仅返回本级子树美导与门店；总部美导计入门店 managingGuides；窗口边界生效', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const svc = buildService({ scope });
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
      days: 30,
    });

    // guides：仅 guide 11、15 属于 25 子树（12 属于总部、13 属于 26）
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11, 15]);
    const g11 = res.guides.find((g: any) => g.guideExtId === 11);
    expect(g11).toMatchObject({
      name: '张美导',
      guideCode: 'G1',
      phoneTail: '8000',
      ownerType: 'DEALER',
      dealerId: 25,
      dealerName: '杭州经销',
      storeCount: 2,
      visitedStoreCount: 1, // 11-20 窗口外排除；88 的 11-21 与 12-20 计入
      visitRate: 0.5,
      lastVisitAt: '2026-12-20T03:00:00.000Z',
    });
    // 无下辖门店的美导：分母 0 → visitRate null
    const g15 = res.guides.find((g: any) => g.guideExtId === 15);
    expect(g15).toMatchObject({
      storeCount: 0,
      visitedStoreCount: 0,
      visitRate: null,
      lastVisitAt: null,
    });

    // stores：本辖区（parentId ∈ 25 子树）且被有效美导下辖 → 88、89；
    // 90 仅被已删美导绑定、91 已删，均不入选
    expect(res.stores.map((s: any) => s.storeExtId)).toEqual([88, 89]);
    const s88 = res.stores.find((s: any) => s.storeExtId === 88);
    expect(s88.dealerId).toBe(25);
    expect(s88.dealerName).toBe('杭州经销');
    // 总部美导(12)计入 88 的 managingGuides
    expect(s88.managingGuides.map((m: any) => m.guideExtId).sort()).toEqual([
      11, 12,
    ]);
    const m11 = s88.managingGuides.find((m: any) => m.guideExtId === 11);
    expect(m11).toMatchObject({
      ownerType: 'DEALER',
      visited: true,
      lastVisitAt: '2026-12-20T03:00:00.000Z',
    });
    const m12 = s88.managingGuides.find((m: any) => m.guideExtId === 12);
    expect(m12).toMatchObject({
      ownerType: 'HQ',
      visited: true,
      lastVisitAt: '2026-12-20T04:00:00.000Z',
    });
    // 88 窗口内 3 条签到（11 两条 + 12 一条）
    expect(s88.visitCount).toBe(3);
    expect(s88.visited).toBe(true);
    expect(s88.lastVisitAt).toBe('2026-12-20T04:00:00.000Z');

    const s89 = res.stores.find((s: any) => s.storeExtId === 89);
    expect(s89.visited).toBe(false);
    expect(s89.visitCount).toBe(0);
    expect(s89.lastVisitAt).toBeNull();
    expect(s89.managingGuides[0]).toMatchObject({
      guideExtId: 11,
      visited: false,
      lastVisitAt: null,
    });

    expect(res.summary).toEqual({
      guideCount: 2,
      activeGuideCount: 1,
      storeCount: 2,
      visitedStoreCount: 1,
      visitRate: 0.5,
    });
    expect(res.days).toBe(30);
    expect(GuideOverviewResponseSchema.safeParse(res).success).toBe(true);
    // 审计落行
    expect(svc.__auditRow).toMatchObject({
      queryType: 'guide_overview',
      result: 'OK',
      rowCount: 2,
    });
  });

  it('品牌过滤 fail-closed：brandId 为 null 的美导在具体品牌列表下不匹配', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const svc = buildService({
      scope,
      guides: [
        ...GUIDES,
        {
          id: 16,
          name: '无品牌美导',
          guideCode: 'G6',
          phone: null,
          status: 1,
          dealerId: 25,
          dealerName: '杭州经销',
          brandId: null,
        },
      ],
    });
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
    });
    expect(res.guides.some((g: any) => g.guideExtId === 16)).toBe(false);
  });

  it('越权 dealerId 403 SCOPE_DENIED', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const svc = buildService({ scope });
    const err = await svc
      .run('guide_overview', CRED(['*']), { staffUserId: 20, dealerId: 26 })
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SCOPE_DENIED');
    expect(svc.__auditRow.result).toBe('SCOPE_DENIED');
  });

  it('范围内下钻 dealerId：收窄到该经销商子树', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const svc = buildService({ scope });
    // 25 子树下再指定 88（门店 id 也在子树内）→ 门店子树仅自身
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
      dealerId: 25,
    });
    expect(res.summary.guideCount).toBe(2);
  });
});

describe('guide_overview HQ 范围', () => {
  it('HQ 看全量美导与门店，ownerType 区分 HQ/DEALER，无门店时 visitRate null', async () => {
    const scope = scopeOf({
      scopeType: 'HQ',
      dealerId: 1,
      brandIds: [],
    });
    const svc = buildService({ scope });
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
      days: 30,
    });

    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11, 12, 13, 15]);
    const g12 = res.guides.find((g: any) => g.guideExtId === 12);
    expect(g12).toMatchObject({
      ownerType: 'HQ',
      dealerId: 1,
      dealerName: '总部',
      phoneTail: null,
      guideCode: null,
    });
    const g13 = res.guides.find((g: any) => g.guideExtId === 13);
    expect(g13.ownerType).toBe('DEALER');

    // 门店 88（含总部美导）、89；90 仅已删美导绑定故不入选
    expect(res.stores.map((s: any) => s.storeExtId)).toEqual([88, 89]);
    const s88 = res.stores.find((s: any) => s.storeExtId === 88);
    expect(s88.managingGuides.map((m: any) => m.guideExtId).sort()).toEqual([
      11, 12,
    ]);
    expect(res.summary.guideCount).toBe(4);
    expect(res.summary.storeCount).toBe(2);
  });

  it('summary 门店分母 0 → visitRate null', async () => {
    const scope = scopeOf({
      scopeType: 'DEALER',
      dealerId: 26,
      dealerName: '宁波经销',
      brandIds: [2],
    });
    const svc = buildService({ scope, bindings: [], visits: [] });
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
    });
    expect(res.stores).toEqual([]);
    expect(res.summary).toMatchObject({
      guideCount: 1,
      storeCount: 0,
      visitedStoreCount: 0,
      visitRate: null,
    });
    expect(res.guides[0]).toMatchObject({
      guideExtId: 13,
      storeCount: 0,
      visitRate: null,
    });
  });

  it('非 HQ/DEALER 操作人（STORE）→ 403 SCOPE_DENIED', async () => {
    const scope = scopeOf({ scopeType: 'STORE', isStore: true });
    const svc = buildService({ scope });
    const err = await svc
      .run('guide_overview', CRED(['*']), { staffUserId: 20 })
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SCOPE_DENIED');
  });

  it('HQ 指定不存在的 dealerId → 403 SCOPE_DENIED', async () => {
    const scope = scopeOf({ scopeType: 'HQ', dealerId: 1, brandIds: [] });
    const svc = buildService({ scope });
    const err = await svc
      .run('guide_overview', CRED(['*']), {
        staffUserId: 20,
        dealerId: 999999,
      })
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SCOPE_DENIED');
  });
});

describe('guide_overview 归属指向门店行的脏数据处理', () => {
  it('美导 dealerId 指向门店行时向上取非门店经销商，不丢人', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const svc = buildService({
      scope,
      guides: [
        {
          id: 21,
          name: '脏归属美导',
          guideCode: 'G21',
          phone: '13600006000',
          status: 1,
          dealerId: 88, // 指向门店行
          dealerName: '滨江银泰店',
          brandId: 1,
        },
      ],
    });
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
    });
    expect(res.guides).toHaveLength(1);
    expect(res.guides[0]).toMatchObject({
      guideExtId: 21,
      ownerType: 'DEALER',
      dealerId: 25,
      dealerName: '杭州经销',
    });
  });
});

describe('guide_overview includeUnbound 扩展（item 113）', () => {
  it('入参 schema：缺省 false；显式布尔或 true/false 字符串归一；非法值拒绝', () => {
    expect(GuideOverviewQuerySchema.parse({ staffUserId: 20 }).includeUnbound).toBe(false);
    expect(GuideOverviewQuerySchema.parse({ staffUserId: 20, includeUnbound: true }).includeUnbound).toBe(true);
    expect(GuideOverviewQuerySchema.parse({ staffUserId: 20, includeUnbound: false }).includeUnbound).toBe(false);
    // GET query 字符串：不能用 z.coerce.boolean（'false' 会被误转成 true）
    expect(GuideOverviewQuerySchema.parse({ staffUserId: 20, includeUnbound: 'true' }).includeUnbound).toBe(true);
    expect(GuideOverviewQuerySchema.parse({ staffUserId: 20, includeUnbound: 'false' }).includeUnbound).toBe(false);
    expect(() =>
      GuideOverviewQuerySchema.parse({ staffUserId: 20, includeUnbound: 'yes' })
    ).toThrow();
    expect(() =>
      GuideOverviewQuerySchema.parse({ staffUserId: 20, includeUnbound: '1' })
    ).toThrow();
  });

  it('DEALER includeUnbound=true：返回辖区全部有效门店，未绑定门店 managingGuides=[]，签到仍计入，summary 口径不变', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const dealers = [
      ...DEALERS,
      { id: 92, name: '未绑定店', level: 2, parentId: 25, isStore: 1, isDeleted: 0 },
    ];
    const visits = [
      ...VISITS,
      {
        id: 5,
        guideId: 11, // 美导未绑定该店，但窗口内到店签到过
        storeId: 92,
        visitDate: '2026-12-19',
        visitedAt: new Date('2026-12-19T02:00:00Z'),
      },
    ];
    const svc = buildService({ scope, dealers, visits });
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
      days: 30,
      includeUnbound: 'true',
    });

    expect(res.stores.map((s: any) => s.storeExtId).sort((a: number, b: number) => a - b)).toEqual([
      88, 89, 92,
    ]);
    const s92 = res.stores.find((s: any) => s.storeExtId === 92);
    expect(s92).toMatchObject({
      name: '未绑定店',
      dealerId: 25,
      dealerName: '杭州经销',
      managingGuides: [],
      visitCount: 1,
      visited: true,
      lastVisitAt: '2026-12-19T02:00:00.000Z',
    });
    // guides 口径不变：未被绑定门店不计入美导下辖门店数
    const g11 = res.guides.find((g: any) => g.guideExtId === 11);
    expect(g11).toMatchObject({
      storeCount: 2,
      visitedStoreCount: 1,
      visitRate: 0.5,
    });
    // summary 仍按「被绑定门店集合」计算（88、89），未绑定门店不参与分母
    expect(res.summary).toEqual({
      guideCount: 2,
      activeGuideCount: 1,
      storeCount: 2,
      visitedStoreCount: 1,
      visitRate: 0.5,
    });
    expect(GuideOverviewResponseSchema.safeParse(res).success).toBe(true);
  });

  it('DEALER includeUnbound=false（含字符串 "false"）与缺省行为一致：仅返回被绑定门店', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const dealers = [
      ...DEALERS,
      { id: 92, name: '未绑定店', level: 2, parentId: 25, isStore: 1, isDeleted: 0 },
    ];
    for (const extra of [{}, { includeUnbound: false }, { includeUnbound: 'false' }]) {
      const svc = buildService({ scope, dealers });
      const res = await svc.run('guide_overview', CRED(['*']), {
        staffUserId: 20,
        days: 30,
        ...extra,
      });
      expect(res.stores.map((s: any) => s.storeExtId)).toEqual([88, 89]);
      expect(res.summary).toEqual({
        guideCount: 2,
        activeGuideCount: 1,
        storeCount: 2,
        visitedStoreCount: 1,
        visitRate: 0.5,
      });
    }
  });

  it('HQ includeUnbound=true：全部有效门店（含未被有效美导绑定的 90），已删门店 91 仍排除', async () => {
    const scope = scopeOf({
      scopeType: 'HQ',
      dealerId: 1,
      brandIds: [],
    });
    const visits = [
      ...VISITS,
      {
        id: 6,
        guideId: 12,
        storeId: 90,
        visitDate: '2026-12-18',
        visitedAt: new Date('2026-12-18T02:00:00Z'),
      },
    ];
    const svc = buildService({ scope, visits });
    const res = await svc.run('guide_overview', CRED(['*']), {
      staffUserId: 20,
      days: 30,
      includeUnbound: true,
    });
    expect(res.stores.map((s: any) => s.storeExtId).sort((a: number, b: number) => a - b)).toEqual([
      88, 89, 90,
    ]);
    const s90 = res.stores.find((s: any) => s.storeExtId === 90);
    expect(s90).toMatchObject({
      managingGuides: [],
      visitCount: 1,
      visited: true,
      lastVisitAt: '2026-12-18T02:00:00.000Z',
    });
    // summary 不变：仍按被绑定门店 88、89 计算
    expect(res.summary).toEqual({
      guideCount: 4,
      activeGuideCount: 2,
      storeCount: 2,
      visitedStoreCount: 1,
      visitRate: 0.5,
    });
  });
});

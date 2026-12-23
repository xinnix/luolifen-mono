import { getClassMetadata, WEB_ROUTER_KEY } from '@midwayjs/core';
import {
  EXAMPLE_GUIDE_STORES_RESPONSE,
  GuideStoresQuerySchema,
  GuideStoresResponseSchema,
  QUERY_ENDPOINTS,
  QUERY_SCOPES,
} from '../src/modules/mall/open_mall_contract';
import {
  OPEN_SCOPES,
  OPEN_SCOPE_OPTIONS,
  OpenChannelError,
} from '../src/modules/mall/open_error';
import { MallOpenQueryService } from '../src/modules/mall/service/open/query';
import { OpenMallQueryController } from '../src/modules/mall/controller/open/query';

/**
 * 美导服务门店只读查询（GET /open/mall/query/guide_stores，item 124）单测：
 * 契约注册/示例守护、scope 校验、响应形状、dealerId/keyword 过滤、
 * 只返回有效门店、非存活美导不返回、审计落行与契约 schema 一致性。
 */

const CRED = (
  brandIds: string[] = ['*'],
  scopes: string[] = ['query:guide_stores']
) =>
  ({
    appId: 'mall_admin_test',
    brandIds,
    scopes,
    credentialId: 7,
  } as any);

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
    isDeleted: 0,
  },
  {
    id: 12,
    name: '总部美导',
    guideCode: null,
    phone: null,
    status: 1,
    dealerId: 1,
    dealerName: '总部',
    isDeleted: 0,
  },
  {
    id: 13,
    name: '宁波美导',
    guideCode: 'G3',
    phone: '13900009000',
    status: 0,
    dealerId: 26,
    dealerName: '宁波经销',
    isDeleted: null, // isDeleted 为 NULL 也算存活
  },
  {
    id: 14,
    name: '已删美导',
    guideCode: 'G4',
    phone: '13600006000',
    status: 1,
    dealerId: 25,
    dealerName: '杭州经销',
    isDeleted: 1,
  },
  {
    id: 15,
    name: '无店美导',
    guideCode: 'G5',
    phone: '137',
    status: 1,
    dealerId: 25,
    dealerName: '杭州经销',
    isDeleted: 0,
  },
  {
    id: 21,
    name: '脏归属美导',
    guideCode: 'G21',
    phone: '13600006000',
    status: 1,
    dealerId: 88, // 指向门店行（数据脏），应向上归到 25
    dealerName: '滨江银泰店',
    isDeleted: 0,
  },
];

const BINDINGS = [
  { guideId: 11, storeId: 88 },
  { guideId: 11, storeId: 89 },
  { guideId: 11, storeId: 91 }, // 已删门店，忽略
  { guideId: 11, storeId: 25 }, // 非门店行，忽略
  { guideId: 12, storeId: 88 }, // 总部美导
  { guideId: 13, storeId: 90 },
  { guideId: 14, storeId: 90 }, // 已删美导，忽略
  { guideId: 21, storeId: 89 },
];

function buildService(opts: { dealers?: any[]; guides?: any[]; bindings?: any[] } = {}) {
  const dealers = opts.dealers ?? DEALERS;
  const guides = opts.guides ?? GUIDES;
  const bindings = opts.bindings ?? BINDINGS;
  const svc: any = new MallOpenQueryService();
  svc.staffScopeService = {
    resolveByStaffUserId: jest.fn(async () => {
      throw new Error('guide_stores 不应解析员工操作人');
    }),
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
  ['select', 'where'].forEach(m => {
    qb[m] = () => qb;
  });
  // 模拟 SQL WHERE (isDeleted = 0 OR isDeleted IS NULL)
  qb.getMany = async () =>
    guides.filter(g => g.isDeleted == null || Number(g.isDeleted) === 0);
  svc.userGuideEntity = {
    createQueryBuilder: jest.fn(() => qb),
  };
  svc.userGuideStoreEntity = {
    find: jest.fn(async () => bindings),
  };
  return svc;
}

beforeAll(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-23T02:00:00Z'));
});
afterAll(() => {
  jest.useRealTimers();
});

describe('guide_stores 契约与 scope 注册', () => {
  it('端点与作用域登记，OPEN_SCOPES 自动派生并带中文标签', () => {
    expect(QUERY_ENDPOINTS.guide_stores).toBe('/open/mall/query/guide_stores');
    expect(QUERY_SCOPES.guide_stores).toBe('query:guide_stores');
    expect([...OPEN_SCOPES]).toContain('query:guide_stores');
    const opt = OPEN_SCOPE_OPTIONS.find(o => o.value === 'query:guide_stores');
    expect(opt).toMatchObject({
      label: '只读查询·美导服务门店',
      group: 'query',
      groupLabel: '只读查询',
    });
  });

  it('示例响应恒过 GuideStoresResponseSchema', () => {
    const r = GuideStoresResponseSchema.safeParse(EXAMPLE_GUIDE_STORES_RESPONSE);
    expect(r.success).toBe(true);
  });

  it('入参 schema：dealerId 可强转正整数、keyword 限长、无 staffUserId 要求', () => {
    expect(GuideStoresQuerySchema.parse({})).toEqual({});
    expect(GuideStoresQuerySchema.parse({ dealerId: '25' })).toEqual({ dealerId: 25 });
    expect(GuideStoresQuerySchema.parse({ keyword: '张美导' })).toEqual({ keyword: '张美导' });
    expect(() => GuideStoresQuerySchema.parse({ dealerId: 'abc' })).toThrow();
    expect(() => GuideStoresQuerySchema.parse({ dealerId: 0 })).toThrow();
    expect(() => GuideStoresQuerySchema.parse({ keyword: 'x'.repeat(65) })).toThrow();
  });

  it('响应 schema 严格校验关键字段', () => {
    const bad = {
      generatedAt: '2026-12-23T02:00:00.000Z',
      guides: [
        {
          ...EXAMPLE_GUIDE_STORES_RESPONSE.guides[0],
          ownerType: 'UNKNOWN',
        },
      ],
    };
    expect(GuideStoresResponseSchema.safeParse(bad).success).toBe(false);
  });
});

describe('guide_stores HQ 视角全量查询', () => {
  it('返回存活美导与其有效下辖门店，形状过契约 schema，审计落行', async () => {
    const svc = buildService();
    const res = await svc.run('guide_stores', CRED(), {});

    // 存活美导：11/12/13/15/21；已删 14 不返回
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11, 12, 13, 15, 21]);

    const g11 = res.guides.find((g: any) => g.guideExtId === 11);
    expect(g11).toEqual({
      guideExtId: 11,
      name: '张美导',
      guideCode: 'G1',
      phoneTail: '8000',
      status: 1,
      ownerType: 'DEALER',
      dealerId: 25,
      dealerName: '杭州经销',
      storeCount: 2,
      stores: [
        { storeExtId: 88, name: '滨江银泰店', dealerId: 25, dealerName: '杭州经销' },
        { storeExtId: 89, name: '西湖文化广场店', dealerId: 25, dealerName: '杭州经销' },
      ],
    });

    // 总部美导：ownerType=HQ；无 phone/guideCode 时为 null
    const g12 = res.guides.find((g: any) => g.guideExtId === 12);
    expect(g12).toMatchObject({
      ownerType: 'HQ',
      dealerId: 1,
      dealerName: '总部',
      guideCode: null,
      phoneTail: null,
      storeCount: 1,
    });
    expect(g12.stores.map((s: any) => s.storeExtId)).toEqual([88]);

    // isDeleted=NULL 的美导算存活；phone 不足 4 位 → phoneTail null
    const g13 = res.guides.find((g: any) => g.guideExtId === 13);
    expect(g13).toMatchObject({
      status: 0,
      phoneTail: '9000',
      storeCount: 1,
      ownerType: 'DEALER',
      dealerId: 26,
    });
    expect(g13.stores[0]).toEqual({
      storeExtId: 90,
      name: '宁波天一店',
      dealerId: 26,
      dealerName: '宁波经销',
    });

    const g15 = res.guides.find((g: any) => g.guideExtId === 15);
    expect(g15).toMatchObject({ phoneTail: null, storeCount: 0, stores: [] });

    // 脏归属：美导 dealerId 指向门店行，向上归到非门店经销商
    const g21 = res.guides.find((g: any) => g.guideExtId === 21);
    expect(g21).toMatchObject({
      ownerType: 'DEALER',
      dealerId: 25,
      dealerName: '杭州经销',
      storeCount: 1,
    });

    // 契约 schema 与实现一致：真实输出恒过 schema
    expect(GuideStoresResponseSchema.safeParse(res).success).toBe(true);
    expect(res.generatedAt).toBe('2026-12-23T02:00:00.000Z');

    // 不解析员工操作人
    expect(svc.staffScopeService.resolveByStaffUserId).not.toHaveBeenCalled();

    // 审计：queryType=guide_stores，无操作人，scopeType='HQ'，rowCount=guides 数
    expect(svc.__auditRow).toMatchObject({
      credentialId: 7,
      appId: 'mall_admin_test',
      adminUserId: null,
      staffUserId: null,
      queryType: 'guide_stores',
      scopeType: 'HQ',
      rowCount: 5,
      result: 'OK',
    });
  });

  it('只返回有效门店（isStore=1 未删）：已删门店/非门店绑定被忽略', async () => {
    const svc = buildService();
    const res = await svc.run('guide_stores', CRED(), {});
    const allStoreIds = res.guides.flatMap((g: any) =>
      g.stores.map((s: any) => s.storeExtId)
    );
    expect(allStoreIds).not.toContain(91);
    expect(allStoreIds).not.toContain(25);
    expect(res.guides.find((g: any) => g.guideExtId === 11).storeCount).toBe(2);
  });

  it('无绑定门店的美导仍返回且 storeCount=0', async () => {
    const svc = buildService({ bindings: [] });
    const res = await svc.run('guide_stores', CRED(), {});
    expect(res.guides).toHaveLength(5);
    for (const g of res.guides) {
      expect(g.storeCount).toBe(0);
      expect(g.stores).toEqual([]);
    }
  });
});

describe('guide_stores 过滤', () => {
  it('dealerId（字符串 query）按归属经销商子树过滤：含 commune/hq 口径一致', async () => {
    const svc = buildService();
    const res = await svc.run('guide_stores', CRED(), { dealerId: '25' });
    // 25 子树（25,88,89）：归属 25 的美导 11/15/21；总部美导 12、宁波 13 排除
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11, 15, 21]);
    expect(GuideStoresResponseSchema.safeParse(res).success).toBe(true);
    expect(svc.__auditRow).toMatchObject({ result: 'OK', rowCount: 3 });
  });

  it('dealerId=1（总部）含全量 HQ 与各经销商美导', async () => {
    const svc = buildService();
    const res = await svc.run('guide_stores', CRED(), { dealerId: 1 });
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11, 12, 13, 15, 21]);
  });

  it('不存在的 dealerId → 403 SCOPE_DENIED 且审计记错误码', async () => {
    const svc = buildService();
    const err = await svc
      .run('guide_stores', CRED(), { dealerId: 999999 })
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SCOPE_DENIED');
    expect(svc.__auditRow).toMatchObject({
      queryType: 'guide_stores',
      result: 'SCOPE_DENIED',
      rowCount: 0,
    });
  });

  it('keyword 模糊匹配美导姓名/编号/门店名（大小写不敏感）', async () => {
    // 姓名
    let svc = buildService();
    let res = await svc.run('guide_stores', CRED(), { keyword: '张' });
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11]);

    // 编号（小写匹配大写 G3）
    svc = buildService();
    res = await svc.run('guide_stores', CRED(), { keyword: 'g3' });
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([13]);

    // 门店名：命中门店名的美导保留完整下辖门店列表
    svc = buildService();
    res = await svc.run('guide_stores', CRED(), { keyword: '银泰店' });
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11, 12]);
    const g11 = res.guides.find((g: any) => g.guideExtId === 11);
    expect(g11.stores).toHaveLength(2);

    // 无命中
    svc = buildService();
    res = await svc.run('guide_stores', CRED(), { keyword: '不存在的关键字' });
    expect(res.guides).toEqual([]);
    expect(svc.__auditRow).toMatchObject({ result: 'OK', rowCount: 0 });
  });

  it('dealerId 与 keyword 组合过滤', async () => {
    const svc = buildService();
    const res = await svc.run('guide_stores', CRED(), {
      dealerId: 25,
      keyword: '银泰店',
    });
    // 25 子树中绑定银泰店(88)的美导：11（12 属总部不在 25 子树，21 绑定 89）
    expect(res.guides.map((g: any) => g.guideExtId)).toEqual([11]);
  });

  it('入参非法 → 422 INVALID_PARAM', async () => {
    const svc = buildService();
    const err = await svc
      .run('guide_stores', CRED(), { dealerId: 'not-a-number' })
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(422);
    expect(err.code).toBe('INVALID_PARAM');
  });
});

describe('OpenMallQueryController 路由与 scope 校验', () => {
  const routesOf = () => {
    const meta = (getClassMetadata(WEB_ROUTER_KEY, OpenMallQueryController) ||
      []) as any[];
    return meta.map(r => ({
      method: r.method,
      path: r.path,
      requestMethod: r.requestMethod,
    }));
  };

  function makeController(credential: any, service: any, logger: any) {
    const ctx: any = {
      credential,
      status: 200,
      body: undefined,
      query: { keyword: '张' },
    };
    const ctrl: any = new OpenMallQueryController();
    ctrl.baseCtx = ctx;
    ctrl.mallOpenQueryService = service;
    ctrl.logger = logger;
    return { ctrl, ctx };
  }

  it('路由元数据含 GET /guide_stores', () => {
    expect(routesOf()).toEqual(
      expect.arrayContaining([
        { method: 'guideStores', path: '/guide_stores', requestMethod: 'get' },
      ])
    );
  });

  it('凭据缺少 query:guide_stores → 403 SCOPE_DENIED，不调用 service', async () => {
    const service = { run: jest.fn() };
    const { ctrl, ctx } = makeController(
      CRED(['*'], ['query:guide_overview']),
      service,
      { error: jest.fn() }
    );
    await ctrl.guideStores();
    expect(ctx.status).toBe(403);
    expect(ctx.body).toEqual({
      error: { code: 'SCOPE_DENIED', message: '凭据无此接口权限' },
    });
    expect(service.run).not.toHaveBeenCalled();
  });

  it('凭据已授权 → 走 doQuery 调用 service.run(queryType, credential, query)', async () => {
    const result = EXAMPLE_GUIDE_STORES_RESPONSE;
    const service = { run: jest.fn(async () => result) };
    const { ctrl, ctx } = makeController(CRED(), service, { error: jest.fn() });
    const res = await ctrl.guideStores();
    expect(res).toEqual(result);
    expect(service.run).toHaveBeenCalledWith(
      'guide_stores',
      ctx.credential,
      ctx.query
    );
  });
});

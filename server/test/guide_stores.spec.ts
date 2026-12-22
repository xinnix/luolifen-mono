import { getClassMetadata, WEB_ROUTER_KEY } from '@midwayjs/core';
import {
  EXAMPLE_GUIDE_SET_STORES_RESPONSE,
  EXAMPLE_GUIDE_SET_GUIDES_RESPONSE,
  GUIDE_ENDPOINTS,
  GUIDE_WRITE_SCOPE,
  GuideSetStoresRequestSchema,
  GuideSetStoresResponseSchema,
  GuideSetGuidesRequestSchema,
  GuideSetGuidesResponseSchema,
} from '../src/modules/mall/open_mall_contract';
import {
  OPEN_SCOPES,
  OPEN_SCOPE_LABELS,
  OPEN_SCOPE_OPTIONS,
  OpenChannelError,
  openError,
} from '../src/modules/mall/open_error';
import { MallOpenGuideService } from '../src/modules/mall/service/open/guide';
import { OpenMallGuideController } from '../src/modules/mall/controller/open/guide';
import { StaffScope } from '../src/modules/staff/service/scope';

/**
 * 美导下辖门店/下辖美导写接口（item 113）单测：
 * 契约、权限矩阵（HQ/DEALER/越权/无效/范围类型）、事务替换、
 * DEALER set_guides 保留总部美导绑定、controller 路由与错误出口。
 */

const CRED = (
  brandIds: string[] = ['*'],
  scopes: string[] = [GUIDE_WRITE_SCOPE]
) =>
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
  { id: 11, name: '张美导', dealerId: 25, isDeleted: 0 },
  { id: 12, name: '总部美导', dealerId: 1, isDeleted: 0 },
  { id: 13, name: '宁波美导', dealerId: 26, isDeleted: 0 },
  { id: 14, name: '已删美导', dealerId: 25, isDeleted: 1 },
  { id: 15, name: '无店美导', dealerId: 25, isDeleted: 0 },
];

const BINDINGS = [
  { guideId: 11, storeId: 88, createBy: 'seed' },
  { guideId: 11, storeId: 89, createBy: 'seed' },
  { guideId: 12, storeId: 88, createBy: 'seed' },
];

/** FindOperator(In) 取 _value；普通值原样返回 */
function extractValue(v: any): any {
  if (v && typeof v === 'object' && 'value' in v) return v.value;
  return v;
}

function matchesCriteria(row: any, criteria: any): boolean {
  return Object.entries(criteria || {}).every(([k, v]) => {
    const val = extractValue(v);
    if (Array.isArray(val)) {
      return val.map(Number).includes(Number(row[k]));
    }
    return Number(row[k]) === Number(val);
  });
}

function buildService(opts: {
  scope: StaffScope | null;
  dealers?: any[];
  guides?: any[];
  bindings?: any[];
}) {
  const dealers = opts.dealers ?? DEALERS;
  const guides = opts.guides ?? GUIDES;
  const state = {
    bindings: (opts.bindings ?? BINDINGS).map(b => ({ ...b })),
  };
  const svc: any = new MallOpenGuideService();
  svc.staffScopeService = {
    resolveByStaffUserId: jest.fn(async () => opts.scope),
  };
  svc.__audits = [];
  svc.openMallQueryLogEntity = {
    insert: async (row: any) => {
      svc.__audits.push(row);
    },
  };
  svc.logger = { info: jest.fn(), error: jest.fn() };
  svc.dealerDealerEntity = {
    find: jest.fn(async () => dealers),
  };
  svc.userGuideEntity = {
    findOneBy: jest.fn(async (arg: any) => {
      return guides.find(g => Number(g.id) === Number(arg.id)) ?? null;
    }),
    find: jest.fn(async () => guides),
  };
  svc.userGuideStoreEntity = {
    find: jest.fn(async () => state.bindings),
  };
  const manager = {
    delete: jest.fn(async (_entity: any, criteria: any) => {
      state.bindings = state.bindings.filter(
        row => !matchesCriteria(row, criteria)
      );
    }),
    create: jest.fn((_entity: any, obj: any) => ({ ...obj })),
    save: jest.fn(async (_entity: any, rows: any[]) => {
      for (const r of rows) {
        if (
          state.bindings.some(
            b => b.guideId === r.guideId && b.storeId === r.storeId
          )
        ) {
          throw new Error('duplicate unique key');
        }
      }
      state.bindings.push(...rows.map(r => ({ ...r })));
      return rows;
    }),
    find: jest.fn(async (_entity: any, findOpts: any) => {
      return state.bindings.filter(row =>
        matchesCriteria(row, findOpts?.where)
      );
    }),
  };
  svc.__state = state;
  svc.__manager = manager;
  svc.__txSpy = jest.fn(async (cb: any) => {
    const snapshot = state.bindings.map(b => ({ ...b }));
    try {
      return await cb(manager);
    } catch (e) {
      state.bindings = snapshot;
      throw e;
    }
  });
  svc.dataSource = { transaction: svc.__txSpy };
  return svc;
}

describe('guide 写接口契约与作用域', () => {
  it('端点常量与作用域登记', () => {
    expect(GUIDE_ENDPOINTS.set_stores).toBe('/open/mall/guide/set_stores');
    expect(GUIDE_ENDPOINTS.set_guides).toBe('/open/mall/guide/set_guides');
    expect(GUIDE_WRITE_SCOPE).toBe('write:guide_stores');
    expect(OPEN_SCOPES).toContain('write:guide_stores');
  });

  it('作用域标签补齐 write:guide_stores，选项字典同源覆盖全部 OPEN_SCOPES', () => {
    expect(OPEN_SCOPE_LABELS['write:guide_stores']).toBe('美导下辖门店调整');
    expect(Object.keys(OPEN_SCOPE_LABELS).sort()).toEqual(
      [...OPEN_SCOPES].sort()
    );
    expect(OPEN_SCOPE_OPTIONS.map(o => o.value)).toEqual([...OPEN_SCOPES]);
    expect(
      OPEN_SCOPE_OPTIONS.find(o => o.value === 'write:guide_stores')?.label
    ).toBe('美导下辖门店调整');
  });

  it('入参/出参 schema 与示例守护', () => {
    const req = GuideSetStoresRequestSchema.parse({
      staffUserId: 20,
      guideExtId: 11,
      storeExtIds: [88, 89],
    });
    expect(req.storeExtIds).toEqual([88, 89]);
    expect(() =>
      GuideSetStoresRequestSchema.parse({
        staffUserId: 20,
        guideExtId: 11,
        storeExtIds: ['88'],
      })
    ).toThrow();
    expect(
      GuideSetStoresResponseSchema.safeParse(EXAMPLE_GUIDE_SET_STORES_RESPONSE)
        .success
    ).toBe(true);

    const req2 = GuideSetGuidesRequestSchema.parse({
      staffUserId: 20,
      storeExtId: 88,
      guideExtIds: [11, 12],
    });
    expect(req2.guideExtIds).toEqual([11, 12]);
    expect(() =>
      GuideSetGuidesRequestSchema.parse({
        staffUserId: 20,
        storeExtId: 88,
        guideExtIds: [11, '12'],
      })
    ).toThrow();
    expect(
      GuideSetGuidesResponseSchema.safeParse(EXAMPLE_GUIDE_SET_GUIDES_RESPONSE)
        .success
    ).toBe(true);
  });
});

describe('POST /open/mall/guide/set_stores 服务逻辑', () => {
  it('HQ：替换任意存活美导的门店绑定，去重升序，createBy=open:<appId>:<staffUserId>，事务内先删后插', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'HQ', dealerId: 1, brandIds: [] }),
    });
    const res = await svc.setStores(
      {
        staffUserId: 20,
        guideExtId: 12,
        storeExtIds: [90, 88, 90],
      },
      CRED()
    );
    expect(res).toEqual({ ok: true, guideExtId: 12, storeExtIds: [88, 90] });
    expect(svc.__txSpy).toHaveBeenCalledTimes(1);
    const guide12 = svc.__state.bindings.filter((b: any) => b.guideId === 12);
    expect(guide12.map((b: any) => b.storeId).sort((a: number, b: number) => a - b)).toEqual([
      88, 90,
    ]);
    expect(guide12.every((b: any) => b.createBy === 'open:mall_test:20')).toBe(true);
    // 其他美导绑定不受影响
    expect(svc.__state.bindings.filter((b: any) => b.guideId === 11)).toHaveLength(2);
    // 审计落行 + logger 结构化行
    expect(svc.__audits).toHaveLength(1);
    expect(svc.__audits[0]).toMatchObject({
      queryType: 'guide_set_stores',
      appId: 'mall_test',
      staffUserId: 20,
      scopeType: 'HQ',
      rowCount: 2,
      result: 'OK',
    });
    expect(svc.logger.info).toHaveBeenCalledTimes(1);
  });

  it('HQ：空数组清空该美导全部绑定', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'HQ', dealerId: 1, brandIds: [] }),
    });
    const res = await svc.setStores(
      { staffUserId: 20, guideExtId: 11, storeExtIds: [] },
      CRED()
    );
    expect(res).toEqual({ ok: true, guideExtId: 11, storeExtIds: [] });
    expect(svc.__state.bindings.filter((b: any) => b.guideId === 11)).toEqual([]);
    expect(svc.__audits[0].rowCount).toBe(0);
  });

  it('DEALER：子树内美导与门店通过；替换后仅保留新绑定', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] }),
    });
    const res = await svc.setStores(
      { staffUserId: 20, guideExtId: 11, storeExtIds: [89] },
      CRED()
    );
    expect(res).toEqual({ ok: true, guideExtId: 11, storeExtIds: [89] });
    const guide11 = svc.__state.bindings.filter((b: any) => b.guideId === 11);
    expect(guide11).toEqual([
      { guideId: 11, storeId: 89, createBy: 'open:mall_test:20' },
    ]);
    // 总部美导绑定不受影响
    expect(
      svc.__state.bindings.some(
        (b: any) => b.guideId === 12 && b.storeId === 88
      )
    ).toBe(true);
  });

  it('DEALER：美导越权（总部美导）→ 403 SCOPE_DENIED，不改绑定', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] }),
    });
    const err = await svc
      .setStores(
        { staffUserId: 20, guideExtId: 12, storeExtIds: [88] },
        CRED()
      )
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SCOPE_DENIED');
    expect(svc.__txSpy).not.toHaveBeenCalled();
    expect(svc.__state.bindings).toHaveLength(3);
    expect(svc.__audits[0].result).toBe('SCOPE_DENIED');
  });

  it('DEALER：门店越权（其他经销商子树）→ 403 SCOPE_DENIED，不改绑定', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] }),
    });
    const err = await svc
      .setStores(
        { staffUserId: 20, guideExtId: 11, storeExtIds: [90] },
        CRED()
      )
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SCOPE_DENIED');
    expect(svc.__txSpy).not.toHaveBeenCalled();
  });

  it('无效实体 → 422 INVALID_PARAM（已删/不存在美导与门店）', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const cases = [
      { guideExtId: 14, storeExtIds: [88] }, // 已删美导
      { guideExtId: 999, storeExtIds: [88] }, // 不存在美导
      { guideExtId: 11, storeExtIds: [91] }, // 已删门店
      { guideExtId: 11, storeExtIds: [999] }, // 不存在门店
    ];
    for (const c of cases) {
      const svc = buildService({ scope });
      const err = await svc
        .setStores({ staffUserId: 20, ...c }, CRED())
        .catch((e: any) => e);
      expect(err).toBeInstanceOf(OpenChannelError);
      expect(err.status).toBe(422);
      expect(err.code).toBe('INVALID_PARAM');
      expect(svc.__txSpy).not.toHaveBeenCalled();
    }
  });

  it('操作人范围：STORE → 403 SCOPE_DENIED；不存在 → 404 SCOPE_NOT_FOUND', async () => {
    const storeSvc = buildService({
      scope: scopeOf({ scopeType: 'STORE', isStore: true }),
    });
    const err1 = await storeSvc
      .setStores({ staffUserId: 20, guideExtId: 11, storeExtIds: [88] }, CRED())
      .catch((e: any) => e);
    expect(err1.status).toBe(403);
    expect(err1.code).toBe('SCOPE_DENIED');

    const missingSvc = buildService({ scope: null });
    const err2 = await missingSvc
      .setStores({ staffUserId: 20, guideExtId: 11, storeExtIds: [88] }, CRED())
      .catch((e: any) => e);
    expect(err2.status).toBe(404);
    expect(err2.code).toBe('SCOPE_NOT_FOUND');
  });

  it('入参非法 → 422 INVALID_PARAM', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'HQ', dealerId: 1, brandIds: [] }),
    });
    const err = await svc
      .setStores({ staffUserId: 20, guideExtId: 11 }, CRED())
      .catch((e: any) => e);
    expect(err.status).toBe(422);
    expect(err.code).toBe('INVALID_PARAM');
  });

  it('事务内插入失败回滚：原绑定保持不变，审计记录 INTERNAL_ERROR', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'HQ', dealerId: 1, brandIds: [] }),
    });
    svc.__manager.save.mockRejectedValueOnce(new Error('db down'));
    const err = await svc
      .setStores(
        { staffUserId: 20, guideExtId: 12, storeExtIds: [90] },
        CRED()
      )
      .catch((e: any) => e);
    expect((err as Error).message).toBe('db down');
    expect(
      svc.__state.bindings.some(
        (b: any) => b.guideId === 12 && b.storeId === 88
      )
    ).toBe(true);
    expect(
      svc.__state.bindings.some(
        (b: any) => b.guideId === 12 && b.storeId === 90
      )
    ).toBe(false);
    expect(svc.__audits[0].result).toBe('INTERNAL_ERROR');
  });
});

describe('POST /open/mall/guide/set_guides 服务逻辑', () => {
  it('DEALER：仅替换可见美导（子树内）绑定，总部美导绑定原样保留，返回保存后全部绑定', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] }),
    });
    const res = await svc.setGuides(
      { staffUserId: 20, storeExtId: 88, guideExtIds: [15, 15] },
      CRED()
    );
    // 保留 12（总部美导），新增 15，移除 11
    expect(res).toEqual({ ok: true, storeExtId: 88, guideExtIds: [12, 15] });
    expect(svc.__txSpy).toHaveBeenCalledTimes(1);
    const store88 = svc.__state.bindings
      .filter((b: any) => b.storeId === 88)
      .map((b: any) => ({ ...b }))
      .sort((a: any, b: any) => a.guideId - b.guideId);
    expect(store88).toEqual([
      { guideId: 12, storeId: 88, createBy: 'seed' },
      { guideId: 15, storeId: 88, createBy: 'open:mall_test:20' },
    ]);
    // 其他门店绑定不受影响
    expect(
      svc.__state.bindings.some(
        (b: any) => b.guideId === 11 && b.storeId === 89
      )
    ).toBe(true);
    expect(svc.__audits[0]).toMatchObject({
      queryType: 'guide_set_guides',
      staffUserId: 20,
      scopeType: 'DEALER',
      rowCount: 1,
      result: 'OK',
    });
    expect(svc.logger.info).toHaveBeenCalledTimes(1);
  });

  it('DEALER：空数组清空可见美导绑定，总部美导绑定仍保留', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] }),
    });
    const res = await svc.setGuides(
      { staffUserId: 20, storeExtId: 88, guideExtIds: [] },
      CRED()
    );
    expect(res).toEqual({ ok: true, storeExtId: 88, guideExtIds: [12] });
    expect(svc.__state.bindings.filter((b: any) => b.storeId === 88)).toEqual([
      { guideId: 12, storeId: 88, createBy: 'seed' },
    ]);
  });

  it('HQ：可见集合=全部存活美导；替换绑定，已删美导的遗留绑定原样保留', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'HQ', dealerId: 1, brandIds: [] }),
      bindings: [
        ...BINDINGS,
        { guideId: 14, storeId: 88, createBy: 'legacy' },
      ],
    });
    const res = await svc.setGuides(
      { staffUserId: 20, storeExtId: 88, guideExtIds: [12, 11, 12] },
      CRED()
    );
    expect(res.guideExtIds).toEqual([11, 12, 14]);
    const store88 = svc.__state.bindings.filter((b: any) => b.storeId === 88);
    expect(store88.map((b: any) => b.guideId).sort((a: number, b: number) => a - b)).toEqual([
      11, 12, 14,
    ]);
    const legacy = store88.find((b: any) => b.guideId === 14);
    expect(legacy.createBy).toBe('legacy');
    expect(
      store88.filter((b: any) => b.guideId !== 14).every((b: any) => b.createBy === 'open:mall_test:20')
    ).toBe(true);
  });

  it('DEALER：目标美导越权（总部美导）→ 403 SCOPE_DENIED，不改绑定', async () => {
    const svc = buildService({
      scope: scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] }),
    });
    const err = await svc
      .setGuides(
        { staffUserId: 20, storeExtId: 88, guideExtIds: [12] },
        CRED()
      )
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SCOPE_DENIED');
    expect(svc.__txSpy).not.toHaveBeenCalled();
    expect(svc.__state.bindings).toHaveLength(3);
    expect(svc.__audits[0].result).toBe('SCOPE_DENIED');
  });

  it('DEALER：无效目标美导（已删/不存在）→ 422 INVALID_PARAM', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    for (const guideId of [14, 999]) {
      const svc = buildService({ scope });
      const err = await svc
        .setGuides(
          { staffUserId: 20, storeExtId: 88, guideExtIds: [guideId] },
          CRED()
        )
        .catch((e: any) => e);
      expect(err.status).toBe(422);
      expect(err.code).toBe('INVALID_PARAM');
      expect(svc.__txSpy).not.toHaveBeenCalled();
    }
  });

  it('DEALER：门店越权 → 403；无效门店 → 422', async () => {
    const scope = scopeOf({ scopeType: 'DEALER', dealerId: 25, brandIds: [1] });
    const svc1 = buildService({ scope });
    const err1 = await svc1
      .setGuides(
        { staffUserId: 20, storeExtId: 90, guideExtIds: [11] },
        CRED()
      )
      .catch((e: any) => e);
    expect(err1.status).toBe(403);
    expect(err1.code).toBe('SCOPE_DENIED');

    for (const storeExtId of [91, 999]) {
      const svc2 = buildService({ scope });
      const err2 = await svc2
        .setGuides(
          { staffUserId: 20, storeExtId, guideExtIds: [11] },
          CRED()
        )
        .catch((e: any) => e);
      expect(err2.status).toBe(422);
      expect(err2.code).toBe('INVALID_PARAM');
    }
  });

  it('操作人范围：STORE → 403；不存在 → 404；入参非法 → 422', async () => {
    const storeSvc = buildService({
      scope: scopeOf({ scopeType: 'STORE', isStore: true }),
    });
    const err1 = await storeSvc
      .setGuides(
        { staffUserId: 20, storeExtId: 88, guideExtIds: [11] },
        CRED()
      )
      .catch((e: any) => e);
    expect(err1.status).toBe(403);
    expect(err1.code).toBe('SCOPE_DENIED');

    const missingSvc = buildService({ scope: null });
    const err2 = await missingSvc
      .setGuides(
        { staffUserId: 20, storeExtId: 88, guideExtIds: [11] },
        CRED()
      )
      .catch((e: any) => e);
    expect(err2.status).toBe(404);
    expect(err2.code).toBe('SCOPE_NOT_FOUND');

    const badSvc = buildService({
      scope: scopeOf({ scopeType: 'HQ', dealerId: 1, brandIds: [] }),
    });
    const err3 = await badSvc
      .setGuides({ staffUserId: 20, storeExtId: 88, guideExtIds: 'x' }, CRED())
      .catch((e: any) => e);
    expect(err3.status).toBe(422);
    expect(err3.code).toBe('INVALID_PARAM');
  });
});

describe('OpenMallGuideController 路由与错误出口', () => {
  const routesOf = () => {
    const meta = (getClassMetadata(WEB_ROUTER_KEY, OpenMallGuideController) ||
      []) as any[];
    return meta.map(r => ({
      method: r.method,
      path: r.path,
      requestMethod: r.requestMethod,
    }));
  };

  function makeController(credential: any, service: any, logger: any) {
    const ctx: any = { credential, status: 200, body: undefined };
    const ctrl: any = new OpenMallGuideController();
    ctrl.baseCtx = ctx;
    ctrl.mallOpenGuideService = service;
    ctrl.logger = logger;
    return { ctrl, ctx };
  }

  it('路由元数据：POST set_stores 与 set_guides', () => {
    const routes = routesOf();
    expect(routes).toEqual(
      expect.arrayContaining([
        { method: 'setStores', path: '/set_stores', requestMethod: 'post' },
        { method: 'setGuides', path: '/set_guides', requestMethod: 'post' },
      ])
    );
  });

  it('凭据缺少 write:guide_stores → 403 SCOPE_DENIED，不调用 service', async () => {
    const service = {
      setStores: jest.fn(),
      setGuides: jest.fn(),
    };
    const { ctrl, ctx } = makeController(
      CRED(['*'], ['query:guide_overview']),
      service,
      { error: jest.fn() }
    );
    await ctrl.setStores({});
    expect(ctx.status).toBe(403);
    expect(ctx.body).toEqual({
      error: { code: 'SCOPE_DENIED', message: '凭据无此接口权限' },
    });
    expect(service.setStores).not.toHaveBeenCalled();
    expect(service.setGuides).not.toHaveBeenCalled();

    await ctrl.setGuides({});
    expect(ctx.status).toBe(403);
    expect(ctx.body.error.code).toBe('SCOPE_DENIED');
  });

  it('凭据已授权 → 透传 service 结果（两个端点）', async () => {
    const service = {
      setStores: jest.fn(async () => EXAMPLE_GUIDE_SET_STORES_RESPONSE),
      setGuides: jest.fn(async () => EXAMPLE_GUIDE_SET_GUIDES_RESPONSE),
    };
    const { ctrl, ctx } = makeController(CRED(), service, { error: jest.fn() });
    const body1 = { staffUserId: 20, guideExtId: 11, storeExtIds: [88] };
    const res1 = await ctrl.setStores(body1);
    expect(res1).toEqual(EXAMPLE_GUIDE_SET_STORES_RESPONSE);
    expect(service.setStores).toHaveBeenCalledWith(body1, ctx.credential);

    const body2 = { staffUserId: 20, storeExtId: 88, guideExtIds: [11] };
    const res2 = await ctrl.setGuides(body2);
    expect(res2).toEqual(EXAMPLE_GUIDE_SET_GUIDES_RESPONSE);
    expect(service.setGuides).toHaveBeenCalledWith(body2, ctx.credential);
  });

  it('OpenChannelError → 直写 status 与 {error:{code,message}}（422/403/404）', async () => {
    for (const [status, code] of [
      [422, 'INVALID_PARAM'],
      [403, 'SCOPE_DENIED'],
      [404, 'SCOPE_NOT_FOUND'],
    ] as const) {
      const service = {
        setStores: jest.fn(async () => {
          throw openError(status, code, 'err');
        }),
        setGuides: jest.fn(async () => {
          throw openError(status, code, 'err');
        }),
      };
      const logger = { error: jest.fn() };
      const { ctrl, ctx } = makeController(CRED(), service, logger);
      await ctrl.setStores({});
      expect(ctx.status).toBe(status);
      expect(ctx.body).toEqual({ error: { code, message: 'err' } });
      expect(logger.error).not.toHaveBeenCalled();

      await ctrl.setGuides({});
      expect(ctx.status).toBe(status);
      expect(ctx.body.error.code).toBe(code);
    }
  });

  it('未预期异常 → 500 INTERNAL_ERROR 并记 error 日志', async () => {
    const service = {
      setStores: jest.fn(async () => {
        throw new Error('boom');
      }),
      setGuides: jest.fn(async () => {
        throw new Error('boom');
      }),
    };
    const logger = { error: jest.fn() };
    const { ctrl, ctx } = makeController(CRED(), service, logger);
    await ctrl.setStores({});
    expect(ctx.status).toBe(500);
    expect(ctx.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: '内部错误，请稍后重试' },
    });
    expect(logger.error).toHaveBeenCalled();
  });
});

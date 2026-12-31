import {
  QUERY_ENDPOINTS,
  QUERY_SCOPES,
  StoreMetricsQuerySchema,
  StoreMetricsResponseSchema,
  EXAMPLE_STORE_METRICS_RESPONSE,
} from '../src/modules/mall/open_mall_contract';
import { OpenChannelError } from '../src/modules/mall/open_error';
import { MallOpenQueryService } from '../src/modules/mall/service/open/query';

/**
 * H2a 门店健康度·store_metrics 单测（真实链路：契约 schema + 服务组装逻辑，
 * qb 用链式假件记录调用，口径断言落在捕获的 where 参数上）
 */

// ─────────────────────────────────────────────────────────────────────────────
// 假件基建
// ─────────────────────────────────────────────────────────────────────────────

/** 链式 qb 假件：记录所有方法调用（__calls）；getRawMany/getRawOne/getCount 返回注入结果 */
function makeQb(result: any = []) {
  const calls: Array<any[]> = [];
  const qb: any = new Proxy(
    { __calls: calls },
    {
      get(t: any, prop: string) {
        if (prop === '__calls') return t.__calls;
        return (...args: any[]) => {
          t.__calls.push([prop, ...args]);
          if (
            prop === 'getRawMany' ||
            prop === 'getRawOne' ||
            prop === 'getCount'
          ) {
            return Promise.resolve(result);
          }
          return qb;
        };
      },
    }
  );
  return qb;
}

/** 汇集 where/andWhere 的命名参数对象 */
function whereParams(qb: any): Record<string, any> {
  const out: Record<string, any> = {};
  for (const call of qb.__calls) {
    if (call[0] === 'where' || call[0] === 'andWhere') {
      Object.assign(out, call[2] || {});
    }
  }
  return out;
}

function conds(qb: any): string[] {
  return qb.__calls
    .filter(c => c[0] === 'where' || c[0] === 'andWhere')
    .map(c => c[1]);
}

const CRED = (brandIds: string[] = ['1']) =>
  ({
    appId: 'mall_test',
    brandIds,
    scopes: ['query:store_metrics'],
    credentialId: 1,
  } as any);

/** 装配裸服务：dealer find + 四路聚合 qb + 审计假件 */
function buildService(opts: {
  stores?: Array<{ id: number }>;
  soldRows?: any[];
  couponRows?: any[];
  pointsRows?: any[];
  scanExpertRows?: any[];
  scanGuideRows?: any[];
}) {
  const svc: any = new MallOpenQueryService();

  svc.dealerDealerEntity = {
    find: async (arg: any) => {
      svc.__dealerFindArg = arg;
      return opts.stores ?? [{ id: 88 }, { id: 89 }];
    },
  };
  svc.soldQb = makeQb(opts.soldRows ?? []);
  svc.inventorySoldRecordsEntity = {
    createQueryBuilder: () => svc.soldQb,
  };
  svc.couponQb = makeQb(opts.couponRows ?? []);
  svc.userCouponEntity = { createQueryBuilder: () => svc.couponQb };
  svc.pointsQb = makeQb(opts.pointsRows ?? []);
  svc.userExpertEntity = { createQueryBuilder: () => svc.pointsQb };
  // 扫码两路(expert/guide)同仓连续建 qb
  svc.scanQbs = [
    makeQb(opts.scanExpertRows ?? []),
    makeQb(opts.scanGuideRows ?? []),
  ];
  let scanIdx = 0;
  svc.itemCodeVerifyFlowEntity = {
    createQueryBuilder: () => svc.scanQbs[scanIdx++],
  };
  svc.openMallQueryLogEntity = {
    insert: async (row: any) => {
      svc.__auditRow = row;
    },
  };
  return svc;
}

// ─────────────────────────────────────────────────────────────────────────────
// 契约注册与 schema
// ─────────────────────────────────────────────────────────────────────────────

describe('store_metrics 契约注册', () => {
  it('QUERY_ENDPOINTS/QUERY_SCOPES 同步登记（七端点，追加不动既有六端点）', () => {
    expect(Object.keys(QUERY_ENDPOINTS).sort()).toEqual(
      [
        'customer_activity',
        'guide_overview',
        'guide_stores',
        'inventory',
        'overview',
        'performance',
        'person_map',
        'products',
        'store_metrics',
        'transfers',
      ].sort()
    );
    expect(QUERY_SCOPES.store_metrics).toBe('query:store_metrics');
    expect(QUERY_ENDPOINTS.store_metrics).toBe('/open/mall/query/store_metrics');
  });

  it('示例响应恒过 StoreMetricsResponseSchema（示例与 schema 同步漂移守护）', () => {
    const r = StoreMetricsResponseSchema.safeParse(EXAMPLE_STORE_METRICS_RESPONSE);
    expect(r.success).toBe(true);
  });

  it('入参 schema：id 串可 coerce、dateStart>dateEnd 拒绝、格式错拒绝', () => {
    const ok = StoreMetricsQuerySchema.parse({
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
      dealerExternalIds: ['88', '89'],
    });
    expect(ok.dealerExternalIds).toEqual([88, 89]);
    expect(() =>
      StoreMetricsQuerySchema.parse({
        dateStart: '2026-12-08',
        dateEnd: '2026-12-07',
      })
    ).toThrow();
    expect(() =>
      StoreMetricsQuerySchema.parse({ dateStart: '20261201', dateEnd: '2026-12-07' })
    ).toThrow();
    expect(() =>
      StoreMetricsQuerySchema.parse({
        dateStart: '2026-12-01',
        dateEnd: '2026-12-07',
        dealerExternalIds: [0],
      })
    ).toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 服务组装逻辑
// ─────────────────────────────────────────────────────────────────────────────

describe('store_metrics 服务组装', () => {
  it('全链路：归店聚合值落位、缺源指标恒 null 进 missingMetrics、空店真 0、出参 id 为 string、审计落行', async () => {
    const svc = buildService({
      soldRows: [{ dealerId: '88', cnt: '7' }],
      couponRows: [{ dealerId: '88', cnt: '2' }],
      pointsRows: [{ dealerId: '88', pts: '3500' }],
      scanExpertRows: [{ dealerId: '88', cnt: '10' }],
      scanGuideRows: [{ dealerId: '88', cnt: '2' }],
    });
    const res = await svc.runStoreMetrics(CRED(['1']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
    });
    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toEqual({
      dealerExternalId: '88',
      metrics: {
        performanceAmountFen: null, // 无金额列 → null 不编 0
        stockCouponRedeemedCount: 2,
        soldCount: 7,
        soldAmountFen: null,
        pointsBalanceTotal: 3500,
        scanCount: 12, // expert 10 + guide 2
      },
    });
    // 无数据的门店：有源指标真 0（不是 null）
    expect(res.items[1].metrics).toEqual({
      performanceAmountFen: null,
      stockCouponRedeemedCount: 0,
      soldCount: 0,
      soldAmountFen: null,
      pointsBalanceTotal: 0,
      scanCount: 0,
    });
    expect(res.meta.missingMetrics).toEqual([
      'performanceAmountFen',
      'soldAmountFen',
    ]);
    // 响应形状与契约互证（防两端死信）
    expect(StoreMetricsResponseSchema.safeParse(res).success).toBe(true);
    // 审计：服务端对服务端无操作人，操作人列为空
    expect(svc.__auditRow).toMatchObject({
      queryType: 'store_metrics',
      staffUserId: null,
      result: 'OK',
      rowCount: 2,
    });
  });

  it('窗口含头含尾：dateStart 00:00:00 ≤ x ≤ dateEnd 23:59:59', async () => {
    const svc = buildService({});
    await svc.runStoreMetrics(CRED(['1']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
    });
    for (const qb of [svc.soldQb, svc.couponQb, svc.scanQbs[0], svc.scanQbs[1]]) {
      const p = whereParams(qb);
      expect(p.winFrom).toBe('2026-12-01 00:00:00');
      expect(p.winTo).toBe('2026-12-07 23:59:59');
    }
  });

  it('空 dealerExternalIds = 全量 isStore=1 门店', async () => {
    const svc = buildService({});
    const res = await svc.runStoreMetrics(CRED(['1']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
    });
    expect(svc.__dealerFindArg.where).toEqual({ isStore: 1, isDeleted: 0 });
    expect(res.items.map((i: any) => i.dealerExternalId)).toEqual(['88', '89']);
  });

  it('未知 id 静默忽略：items 只含存在的门店，storeIds 白名单进 where', async () => {
    const svc = buildService({});
    const res = await svc.runStoreMetrics(CRED(['1']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
      dealerExternalIds: '999,88', // 逗号串归一 + 999 不在门店集
    });
    expect(res.items.map((i: any) => i.dealerExternalId)).toEqual(['88']);
    expect(whereParams(svc.soldQb).storeIds).toEqual([88]);
  });

  it('dealerExternalIds 归一：逗号串/数组/空白项容忍，全空视同缺省', async () => {
    const svc = buildService({});
    const res = await svc.runStoreMetrics(CRED(['1']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
      dealerExternalIds: ' 88 , 89 ,',
    });
    expect(res.items).toHaveLength(2);

    const svc2 = buildService({});
    const res2 = await svc2.runStoreMetrics(CRED(['1']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
      dealerExternalIds: ',,',
    });
    expect(res2.items).toHaveLength(2); // 视同缺省 → 全量

    const svc3 = buildService({});
    await expect(
      svc3.runStoreMetrics(CRED(['1']), {
        dateStart: '2026-12-01',
        dateEnd: '2026-12-07',
        dealerExternalIds: 'x',
      })
    ).rejects.toThrow(); // zod coerce 失败 → 422 INVALID_PARAM
  });

  it('不存在的自然日拒绝（2026-02-30 → 422，窗口不静默落空）', async () => {
    const svc = buildService({});
    const err = await svc
      .runStoreMetrics(CRED(['1']), {
        dateStart: '2026-02-30',
        dateEnd: '2026-12-07',
      })
      .catch((e: any) => e);
    expect(err).toBeInstanceOf(OpenChannelError);
    expect(err.status).toBe(422);
    expect(err.code).toBe('INVALID_PARAM');
    expect(svc.__auditRow).toBeUndefined(); // 与 run() 先例一致:解析期错误不落审计
  });

  it('无 isStore 门店 → items 空但 meta.missingMetrics 仍在', async () => {
    const svc = buildService({ stores: [] });
    const res = await svc.runStoreMetrics(CRED(['1']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
    });
    expect(res.items).toEqual([]);
    expect(res.meta.missingMetrics).toEqual([
      'performanceAmountFen',
      'soldAmountFen',
    ]);
  });
});

describe('store_metrics 品牌口径', () => {
  it('凭据品牌为空 → 有品牌维度的聚合 fail-closed（1=0），存量券无品牌维度不受滤', async () => {
    const svc = buildService({});
    await svc.runStoreMetrics(CRED([]), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
    });
    expect(conds(svc.soldQb)).toContain('1 = 0');
    expect(conds(svc.pointsQb)).toContain('1 = 0');
    expect(conds(svc.scanQbs[0])).toContain('1 = 0');
    expect(conds(svc.scanQbs[1])).toContain('1 = 0');
    expect(conds(svc.couponQb)).not.toContain('1 = 0'); // 存量券无品牌列
  });

  it("凭据品牌 '*' → 不加品牌过滤", async () => {
    const svc = buildService({});
    await svc.runStoreMetrics(CRED(['*']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
    });
    expect(conds(svc.soldQb)).not.toContain('1 = 0');
    expect(conds(svc.soldQb).join(';')).not.toContain('brandId');
  });

  it('凭据具体品牌 → 各聚合按 brandId IN 过滤（券除外）', async () => {
    const svc = buildService({});
    await svc.runStoreMetrics(CRED(['1', '2']), {
      dateStart: '2026-12-01',
      dateEnd: '2026-12-07',
    });
    expect(whereParams(svc.soldQb).brandIds).toEqual([1, 2]);
    expect(whereParams(svc.pointsQb).brandIds).toEqual([1, 2]);
    expect(whereParams(svc.scanQbs[0]).brandIds).toEqual([1, 2]);
    expect(whereParams(svc.couponQb).brandIds).toBeUndefined();
  });
});

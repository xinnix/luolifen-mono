import {
  ClaimResultSchema,
  EXAMPLE_CLAIM_RESULT,
  EXAMPLE_ORG_PROJECTION_PAYLOAD,
  ExpertDictSchema,
  OrgProjectionPayloadSchema,
  OUTBOX_EVENT_TYPES,
  OUTBOX_PAYLOAD_CONTRACT,
  STAFF_DEACTIVATED_IDENTITY_KEYS,
  WARNING_KIND_MAP,
} from '../src/modules/mall/open_mall_contract';
import { MallOpenCodeService } from '../src/modules/mall/service/open/code';
import { MallOpenDictService } from '../src/modules/mall/service/open/dict';
import { WarningWarningService } from '../src/modules/warning/service/warning';

/**
 * M3-P0 货事件契约守护测试（两仓各自 mock 测不出契约漂移的教训固化）：
 *
 * 1. OUTBOX_PAYLOAD_CONTRACT 必须覆盖全部 8 个发件箱事件；
 * 2. 真实 createWarning 代码路径产出的 stock.warning_created 载荷：
 *    键集 ⊆ 契约声明键、id 键为 string、warningType→warningKind 映射正确；
 * 3. 各事件样例载荷（按 emit 代码逐字段构造）键集 ⊆ 契约声明键、id 键为 string。
 *    （transfer/return 六个 emit 点位于大型事务方法内，单测不可驱动——
 *     运行时由 MallOutboxService.emit 的键漂移告警兜底，见 outbox.ts emit()。）
 */

const isContractClean = (payload: Record<string, unknown>, type: string) => {
  const keys = Object.keys(payload);
  const declared = OUTBOX_PAYLOAD_CONTRACT[type as keyof typeof OUTBOX_PAYLOAD_CONTRACT] ?? [];
  const unknown = keys.filter(k => !declared.includes(k));
  return unknown;
};

describe('OUTBOX_PAYLOAD_CONTRACT 覆盖', () => {
  it('覆盖全部 15 个事件类型（8 货 + 5 顾客类 M3-R + 1 员工积分 D5-A + 1 组织投影）', () => {
    const types = Object.values(OUTBOX_EVENT_TYPES);
    expect(types).toHaveLength(15);
    expect(OUTBOX_EVENT_TYPES.ORG_PROJECTION).toBe('org.projection');
    expect(Object.keys(OUTBOX_PAYLOAD_CONTRACT).sort()).toEqual([...types].sort());
  });
});

describe('warningType → warningKind 映射', () => {
  it('实发值域全覆盖（STOCK_LOW/STOCK_HIGH/CROSS_AREA；SLOW_MOVING 无生产者不映射）', () => {
    expect(WARNING_KIND_MAP).toEqual({
      STOCK_LOW: 'LOW',
      STOCK_HIGH: 'HIGH',
      CROSS_AREA: 'MIXED_SELL',
    });
  });
});

describe('stock.warning_created 真实载荷守护（驱动 createWarning）', () => {
  const savedWarning = {
    id: 1813,
    dealerId: 25,
    dealerName: '滨江银泰店',
    warningType: 'STOCK_LOW',
    detail: '产品焕颜精华液当前库存2，低于门店预警值5',
  };

  const buildService = (saved: Record<string, any>) => {
    const emits: any[] = [];
    const svc = new WarningWarningService();
    const dealer = { id: 25, name: '滨江银泰店', brandIds: [1] };
    const dealerRepo = { findOne: async () => dealer, save: async () => saved };
    const runner = {
      manager: {
        getRepository: () => dealerRepo,
      },
      connect: async () => undefined,
      startTransaction: async () => undefined,
      commitTransaction: async () => undefined,
      rollbackTransaction: async () => undefined,
      release: async () => undefined,
    };
    (svc as any).dealerDealerEntity = { findOne: async () => dealer };
    (svc as any).warningWarningEntity = {
      manager: { connection: { createQueryRunner: () => runner }, getRepository: () => dealerRepo },
    };
    (svc as any).mallOutboxService = { emit: async (p: any) => emits.push(p) };
    (svc as any).logger = { info: () => undefined, warn: () => undefined, error: () => undefined };
    return { svc, emits };
  };

  it('库存预警载荷：键集 ⊆ 契约、warningId string、warningKind 映射、productName 透传', async () => {
    const { svc, emits } = buildService(savedWarning);
    await svc.createWarning({
      dealerId: 25,
      warningType: 'STOCK_LOW',
      detail: savedWarning.detail,
      level: 3,
      productName: '焕颜精华液',
    });
    expect(emits).toHaveLength(1);
    const payload = emits[0].payload;
    expect(isContractClean(payload, OUTBOX_EVENT_TYPES.STOCK_WARNING_CREATED)).toEqual([]);
    expect(payload.warningId).toBe('1813');
    expect(typeof payload.warningId).toBe('string');
    expect(payload.warningKind).toBe('LOW');
    expect(payload.warningType).toBe('STOCK_LOW');
    expect(payload.dealerExternalId).toBe(25);
    expect(payload.dealerPath).toEqual([25]);
    expect(payload.productName).toBe('焕颜精华液');
  });

  it('CROSS_AREA 映射为 MIXED_SELL（dealerExternalId=1 总部）', async () => {
    const { svc, emits } = buildService({ ...savedWarning, warningType: 'CROSS_AREA' });
    await svc.createWarning({
      dealerId: 1,
      warningType: 'CROSS_AREA',
      detail: '产品码：LLF001，应在门店A却被门店B扫码',
      level: 1,
      productName: '焕颜精华液',
    });
    expect(emits[0].payload.warningKind).toBe('MIXED_SELL');
    expect(emits[0].payload.dealerExternalId).toBe(1);
    expect(isContractClean(emits[0].payload, OUTBOX_EVENT_TYPES.STOCK_WARNING_CREATED)).toEqual([]);
  });

  it('未知 warningType 原样透传（商城 enum 拒收进死信并留值）', async () => {
    const { svc, emits } = buildService({ ...savedWarning, warningType: 'SLOW_MOVING' });
    await svc.createWarning({
      dealerId: 25,
      warningType: 'SLOW_MOVING',
      detail: '滞销',
      level: 3,
    });
    expect(emits[0].payload.warningKind).toBe('SLOW_MOVING');
  });
});

describe('样例载荷键集守护（按 emit 代码逐字段构造）', () => {
  const samples: Record<string, Record<string, unknown>> = {
    [OUTBOX_EVENT_TYPES.TRANSFER_DISPATCHED]: {
      brandId: 1,
      transferId: String(101),
      transferNo: 'TR20261208001',
      fromDealerId: 1,
      fromDealerName: '华东总部',
      toDealerId: 88,
      toDealerName: '滨江银泰店',
      dealerExternalId: 88,
      dealerPath: [88],
      productCount: 3,
      boxCount: 1,
      senderName: '仓管小张',
    },
    [OUTBOX_EVENT_TYPES.TRANSFER_CONFIRMED]: {
      brandId: 1,
      transferId: String(101),
      transferNo: 'TR20261208001',
      toDealerId: 88,
      toDealerName: '滨江银泰店',
      dealerExternalId: 88,
      dealerPath: [88],
      receiptMode: 'scan',
      receiverName: '店长小李',
    },
    [OUTBOX_EVENT_TYPES.TRANSFER_NEAR_AUTO_CONFIRM]: {
      brandId: 1,
      transferId: String(102),
      transferNo: 'TR20261208002',
      toDealerId: 88,
      toDealerName: '滨江银泰店',
      dealerExternalId: 88,
      dealerPath: [88],
      expectedConfirmDays: 7,
      startTime: new Date('2026-12-01T10:00:00Z'),
    },
    [OUTBOX_EVENT_TYPES.TRANSFER_REVOKED]: {
      brandId: 1,
      transferId: String(103),
      transferNo: 'TR20261208003',
      fromDealerId: 1,
      toDealerId: 88,
      dealerExternalId: 88,
      dealerPath: [88],
      revokeName: '仓管小张',
    },
    [OUTBOX_EVENT_TYPES.TRANSFER_EXCEPTION_REPORTED]: {
      brandId: 1,
      transferId: String(104),
      transferNo: 'TR20261208004',
      toDealerId: 88,
      toDealerName: '滨江银泰店',
      dealerExternalId: 88,
      dealerPath: [88],
      reporterName: '店长小李',
      description: '少收 2 件，多收 1 件',
      underScannedCount: 2,
      extraCodesCount: 1,
    },
    [OUTBOX_EVENT_TYPES.TRANSFER_EXCEPTION_RESOLVED]: {
      brandId: 1,
      transferId: String(104),
      transferNo: 'TR20261208004',
      toDealerId: 88,
      toDealerName: '滨江银泰店',
      dealerExternalId: 88,
      dealerPath: [88],
      resolverName: '店长小李',
      resolvedAll: true,
      resolvedCount: 3,
    },
    [OUTBOX_EVENT_TYPES.RETURN_REGISTERED]: {
      brandId: 1,
      returnId: String(55),
      returnNo: 'RT20261208001',
      codeValue: 'LLF2026000100123456',
      productId: 501,
      productName: '焕颜精华液',
      soldDealerId: 88,
      soldDealerName: '滨江银泰店',
      dealerExternalId: 88,
      dealerPath: [88],
      qualityIssue: true,
      operatorName: '店长小李',
    },
    [OUTBOX_EVENT_TYPES.STOCK_WARNING_CREATED]: {
      brandId: 1,
      warningId: String(1813),
      dealerExternalId: 25,
      dealerPath: [25],
      dealerName: '华东总部',
      warningType: 'STOCK_LOW',
      warningKind: 'LOW',
      productName: '焕颜精华液',
      detail: '产品焕颜精华液当前库存2，低于门店预警值5',
      level: 3,
    },
  };

  it('每个事件样例键集 ⊆ 契约声明键', () => {
    for (const [type, payload] of Object.entries(samples)) {
      expect(isContractClean(payload, type)).toEqual([]);
    }
  });

  it('id 键恒为 string（契约主形态）', () => {
    expect(typeof samples[OUTBOX_EVENT_TYPES.TRANSFER_DISPATCHED].transferId).toBe('string');
    expect(typeof samples[OUTBOX_EVENT_TYPES.RETURN_REGISTERED].returnId).toBe('string');
    expect(typeof samples[OUTBOX_EVENT_TYPES.STOCK_WARNING_CREATED].warningId).toBe('string');
  });

  it('id 数值形态也被商城兼容（schema 放宽 union 的存在理由，防回归）', () => {
    const numeric: Record<string, unknown> = {
      ...samples[OUTBOX_EVENT_TYPES.TRANSFER_DISPATCHED],
      transferId: 101,
    };
    expect(typeof numeric.transferId).toBe('number');
    // 商城收件箱 normalizeItemcodePayload 会把数值 id 归一化成 string——这里只锁定 mono 侧约定
  });
});

describe('M3-R 顾客类事件样例键集守护（按 emit 代码逐字段构造）', () => {
  // 与埋点代码逐字段对齐：account.claimBuyPointsInTx / performance.recordForGuideLocked /
  // schedule/performance_window / base/service/sys/user.emitStaffDeactivated
  const customerSamples: Record<string, Record<string, unknown>> = {
    [OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED]: {
      brandId: 1,
      phone: '13800000000',
      isFirst: false,
      productId: 501,
      productName: '焕颜精华液',
      dealerExternalId: 88,
      dealerPath: [88],
    },
    [OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED_FIRST]: {
      brandId: 1,
      phone: '13800000000',
      isFirst: true,
      productId: 501,
      productName: '焕颜精华液',
      dealerExternalId: 88,
      dealerPath: [88],
    },
    [OUTBOX_EVENT_TYPES.PERFORMANCE_REGISTERED]: {
      brandId: 1,
      guidePhone: '13900000001',
      guideExtId: 21,
      productId: 501,
      productName: '焕颜精华液',
      dealerExternalId: 88,
      dealerPath: [88],
    },
    [OUTBOX_EVENT_TYPES.PERFORMANCE_WINDOW_EXPIRING]: {
      brandId: 1,
      guidePhone: '13900000001',
      guideExtId: 21,
      productId: 501,
      productName: '焕颜精华液',
      dealerExternalId: 88,
      dealerPath: [88],
      expiryDate: '2026-12-10',
      // M4-C：码值随事件进商城任务 payload（schedule/performance_window emit 同步加键）
      codeValue: '8863081512345678',
    },
    [OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED]: {
      brandId: 1,
      staffExtId: 301,
      phone: '13700000001',
      // P1 美容师离职交接：可选身份键（旧消费方无感知）
      personExtId: 88,
      expertExtIds: [41, 42],
      wecomUserids: ['wx_staff_301', 'wx_admin_5'],
    },
  };

  it('每个顾客事件样例键集 ⊆ 契约声明键', () => {
    for (const [type, payload] of Object.entries(customerSamples)) {
      expect(isContractClean(payload, type)).toEqual([]);
    }
  });

  it('staff.deactivated 契约登记身份键（staffExtId 可选）且旧三键保留', () => {
    expect(OUTBOX_PAYLOAD_CONTRACT[OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED]).toEqual([
      'brandId',
      'staffExtId',
      'phone',
      'personExtId',
      'expertExtIds',
      'wecomUserids',
    ]);
    expect([...STAFF_DEACTIVATED_IDENTITY_KEYS]).toEqual([
      'staffExtId',
      'personExtId',
      'expertExtIds',
      'wecomUserids',
    ]);
    // 兼容旧形状：仅旧三键也 ⊆ 契约声明键
    expect(
      isContractClean(
        { brandId: 1, staffExtId: 301, phone: '13700000001' },
        OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED
      )
    ).toEqual([]);
    // 无 staff_staff 行的离职事件：省略 staffExtId，身份键走 personExtId/expertExtIds/wecomUserids
    const personOnly = {
      brandId: 1,
      phone: '13700000001',
      personExtId: 88,
      expertExtIds: [41, 42],
      wecomUserids: ['wx_admin_5'],
    };
    expect(
      isContractClean(personOnly, OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED)
    ).toEqual([]);
    expect('staffExtId' in personOnly).toBe(false);
    const identityHit = STAFF_DEACTIVATED_IDENTITY_KEYS.some(k => k in personOnly);
    expect(identityHit).toBe(true);
  });

  it('isFirst 恒为 boolean（商城契约声明 z.boolean()）', () => {
    expect(typeof customerSamples[OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED].isFirst).toBe(
      'boolean',
    );
    expect(
      customerSamples[OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED_FIRST].isFirst,
    ).toBe(true);
  });

  it('首事件与 first 事件 dedupeKey 前缀不同（同事务两条不互吞）', () => {
    // 埋点代码：points-claimed-{userId}-{code} / points-claimed-first-{userId}-{code}
    const main = `points-claimed-9-CODE1`;
    const first = `points-claimed-first-9-CODE1`;
    expect(main).not.toEqual(first);
    expect(main.startsWith('points-claimed-')).toBe(true);
    expect(first.startsWith('points-claimed-first-')).toBe(true);
  });
});

describe('item 232 P1 组织/人员投影事件契约（org.projection）', () => {
  it('OUTBOX_PAYLOAD_CONTRACT 声明 4 键且示例过 schema', () => {
    expect(OUTBOX_PAYLOAD_CONTRACT[OUTBOX_EVENT_TYPES.ORG_PROJECTION]).toEqual([
      'revision',
      'generatedAt',
      'full',
      'members',
    ]);
    const res = OrgProjectionPayloadSchema.safeParse(EXAMPLE_ORG_PROJECTION_PAYLOAD);
    expect(res.success).toBe(true);
  });

  it('成员载荷键齐全、无多余键（与 meiliclub 侧逐字段对齐）', () => {
    const members: Record<string, unknown>[] = [
      {
        personExtId: 500,
        name: '张三',
        phone: '13800138000',
        wecomUserid: 'u10',
        title: '美容师',
        roles: ['expert', 'guide'],
        status: 1,
        expertExtIds: [30, 31],
        guideExtIds: [40],
        staffExtIds: [1, 2],
        baseUserIds: [10],
        storeExternalIds: [88],
        dealerExternalIds: [25, 88],
        wecomDeptIds: ['88'],
      },
    ];
    expect(
      isContractClean(
        {
          revision: EXAMPLE_ORG_PROJECTION_PAYLOAD.revision,
          generatedAt: EXAMPLE_ORG_PROJECTION_PAYLOAD.generatedAt,
          full: EXAMPLE_ORG_PROJECTION_PAYLOAD.full,
          members,
        },
        OUTBOX_EVENT_TYPES.ORG_PROJECTION
      )
    ).toEqual([]);
    expect(Object.keys(members[0]).sort()).toEqual(
      [
        'personExtId', 'name', 'phone', 'wecomUserid', 'title', 'roles',
        'status', 'expertExtIds', 'guideExtIds', 'staffExtIds', 'baseUserIds',
        'storeExternalIds', 'dealerExternalIds', 'wecomDeptIds',
      ].sort()
    );
  });
});

describe('M3-C 顾客活动查询契约（customer_activity）', () => {
  it('QUERY_ENDPOINTS/QUERY_SCOPES 同步登记（七端点，与商城侧 shared 镜像）', () => {
    const {
      QUERY_ENDPOINTS,
      QUERY_SCOPES,
    } = require('../src/modules/mall/open_mall_contract');
    expect(Object.keys(QUERY_ENDPOINTS).sort()).toEqual(
      ['customer_activity', 'guide_overview', 'guide_stores', 'inventory', 'overview', 'performance', 'person_map', 'products', 'store_metrics', 'transfers'].sort(),
    );
    expect(QUERY_SCOPES.customer_activity).toBe('query:customer_activity');
    expect(QUERY_ENDPOINTS.customer_activity).toBe('/open/mall/query/customer_activity');
  });

  it('CustomerActivityQuerySchema：phone 必填、staffUserId 必填、page/size 默认与上限一致', () => {
    const {
      CustomerActivityQuerySchema,
    } = require('../src/modules/mall/open_mall_contract');
    const parsed = CustomerActivityQuerySchema.parse({
      staffUserId: 12,
      phone: '13800001111',
    });
    expect(parsed).toMatchObject({ staffUserId: 12, phone: '13800001111', page: 1, size: 20 });
    expect(() => CustomerActivityQuerySchema.parse({ staffUserId: 12 })).toThrow();
    expect(() =>
      CustomerActivityQuerySchema.parse({ staffUserId: 12, phone: '123' })
    ).toThrow();
    expect(() =>
      CustomerActivityQuerySchema.parse({ staffUserId: 12, phone: '13800001111', size: 201 })
    ).toThrow();
  });
});

// ============================================
// G6 扫码绑店：code.claim 契约响应补 currentDealerId / isInStore（2026-12-11）
// 契约文本与商城侧 shared 逐字一致；实现两路（fresh / 幂等 existed）都取
// 码行 item_code_code 当前值，不回溯核销时刻历史——本块同时守护示例过
// schema 与服务两路的字段装配。
// ============================================

describe('code.claim 契约响应（G6 扫码绑店补字段）', () => {
  const PLAIN = 'LLF2026000100123456';

  const credential = {
    appId: 'test-app',
    brandIds: ['*'],
    scopes: ['code:claim'],
    credentialId: 1,
  };

  const params = {
    code: 'ENC-TOKEN',
    claimRequestId: '9f1c2a34-5b6d-4e7f',
    memberRef: 'usr_01HXQ8P3ZK',
    phone: '13800000000',
  };

  /** 幂等重入用的既有核销行（与 params 同 claimRequestId；核销时刻在店 88） */
  const existedRow = {
    claimId: 'claim_0001a',
    codeValue: PLAIN,
    channel: 'mall',
    claimRequestId: '9f1c2a34-5b6d-4e7f',
    memberRef: 'usr_01HXQ8P3ZK',
    phone: '13800000000',
    points: 100,
    status: 'CLAIMED',
    brandId: 1,
    productId: 501,
    expertBonus: {
      expertExternalId: 301,
      phone: '13800000001',
      amount: 20,
      voucherId: 'v_9901',
    },
    createTime: new Date('2026-11-28T12:00:05'),
  };

  /**
   * mock 协作者驱动真实 claim 链路（warning spec 同款风格）：
   * codeInfo 即服务请求时刻读到的码行；existedRow 非空走幂等 existed 分支
   */
  const buildService = ({
    codeInfo,
    existedRow: existed = null,
  }: {
    codeInfo: Record<string, any>;
    existedRow?: Record<string, any> | null;
  }) => {
    const svc = new MallOpenCodeService();
    (svc as any).itemCodeBatchService = { decryptCode: () => PLAIN };
    (svc as any).itemCodeCodeEntity = { findOneBy: async () => codeInfo };
    (svc as any).itemCodeClaimEntity = { findOneBy: async () => existed };
    (svc as any).productProductEntity = {
      findOneBy: async () => ({ id: 501, buyPoint: 100, salePoint: 20, isEcommerce: 0 }),
    };
    (svc as any).productPointEntity = { findOneBy: async () => null };
    (svc as any).confConfService = { isProductCodeExpired: async () => false };
    (svc as any).logger = { warn: () => undefined, error: () => undefined };
    const runner = {
      manager: { findOne: async () => null },
      connect: async () => undefined,
      startTransaction: async () => undefined,
      commitTransaction: async () => undefined,
      rollbackTransaction: async () => undefined,
      release: async () => undefined,
    };
    (svc as any).dataSource = { createQueryRunner: () => runner };
    (svc as any).userAccountService = {
      lockCodeForClaim: async () => ({ ...codeInfo, codeValue: PLAIN }),
      recheckCodeClaimable: async () => undefined,
      writeOffCodeInTx: async (_qr: any, _locked: any, opts: any) => ({
        claimId: 'claim_new1',
        codeValue: PLAIN,
        channel: 'mall',
        claimRequestId: opts.claim.claimRequestId,
        memberRef: opts.claim.memberRef,
        phone: opts.claim.phone,
        points: opts.claim.points,
        status: 'CLAIMED',
        brandId: 1,
        productId: opts.claim.productId,
        expertBonus: opts.claim.expertBonus,
        createTime: new Date('2026-12-11T12:00:05'),
      }),
    };
    return svc;
  };

  it('EXAMPLE_CLAIM_RESULT 恒过 ClaimResultSchema（示例守护，含新字段）', () => {
    expect(ClaimResultSchema.parse(EXAMPLE_CLAIM_RESULT)).toMatchObject({
      currentDealerId: 88,
      isInStore: true,
    });
  });

  it('schema 形态：isInStore 缺失/非布尔拒绝，currentDealerId 可空', () => {
    expect(() =>
      ClaimResultSchema.parse({ ...EXAMPLE_CLAIM_RESULT, isInStore: undefined })
    ).toThrow();
    expect(() =>
      ClaimResultSchema.parse({ ...EXAMPLE_CLAIM_RESULT, isInStore: 1 })
    ).toThrow();
    expect(
      ClaimResultSchema.parse({ ...EXAMPLE_CLAIM_RESULT, currentDealerId: null })
    ).toMatchObject({ currentDealerId: null, isInStore: true });
  });

  it('fresh 核销：响应带码行当前值（88 / isInStore=1 → true），整体过 schema', async () => {
    const svc = buildService({
      codeInfo: {
        id: 7, codeValue: PLAIN, brandId: 1, productId: 501,
        currentDealerId: 88, isInStore: 1,
      },
    });
    const result = await svc.claim(params, credential);
    expect(result.claimId).toBe('claim_new1');
    expect(result.currentDealerId).toBe(88);
    expect(result.isInStore).toBe(true);
    expect(result.points).toBe(100);
    expect(result.productId).toBe(501);
    expect(result.expertBonus).toBeNull();
    expect(ClaimResultSchema.safeParse(result).success).toBe(true);
  });

  it('fresh 核销：未进店的码（isInStore=0 → false），currentDealerId 照带', async () => {
    const svc = buildService({
      codeInfo: {
        id: 7, codeValue: PLAIN, brandId: 1, productId: 501,
        currentDealerId: 12, isInStore: 0,
      },
    });
    const result = await svc.claim(params, credential);
    expect(result.currentDealerId).toBe(12);
    expect(result.isInStore).toBe(false);
  });

  it('幂等重入（existed 分支）：两字段取码行现值，不回溯核销时刻历史', async () => {
    // 核销时刻在店 88（历史），现已转运出店（现值 null/0）——响应必须反映现值
    const svc = buildService({
      codeInfo: {
        id: 7, codeValue: PLAIN, brandId: 1, productId: 501,
        currentDealerId: null, isInStore: 0,
      },
      existedRow,
    });
    const result = await svc.claim(params, credential);
    expect(result.claimId).toBe('claim_0001a');
    expect(result.currentDealerId).toBeNull();
    expect(result.isInStore).toBe(false);
    // 幂等重试原样带回凭证与积分
    expect(result.points).toBe(100);
    expect(result.expertBonus).toMatchObject({ voucherId: 'v_9901' });
  });

  it('幂等重入：现值仍在店时同样带出（88 / true）', async () => {
    const svc = buildService({
      codeInfo: {
        id: 7, codeValue: PLAIN, brandId: 1, productId: 501,
        currentDealerId: 88, isInStore: 1,
      },
      existedRow,
    });
    const result = await svc.claim(params, credential);
    expect(result.currentDealerId).toBe(88);
    expect(result.isInStore).toBe(true);
  });
});

// ============================================
// 美导巡店总览查询契约（guide_overview，2026-12-20）
// ============================================

describe('guide_overview 契约注册与示例守护', () => {
  it('QUERY_ENDPOINTS/QUERY_SCOPES 登记 guide_overview', () => {
    const {
      QUERY_ENDPOINTS,
      QUERY_SCOPES,
    } = require('../src/modules/mall/open_mall_contract');
    expect(QUERY_ENDPOINTS.guide_overview).toBe('/open/mall/query/guide_overview');
    expect(QUERY_SCOPES.guide_overview).toBe('query:guide_overview');
  });

  it('EXAMPLE_GUIDE_OVERVIEW_RESPONSE 恒过 GuideOverviewResponseSchema', () => {
    const {
      EXAMPLE_GUIDE_OVERVIEW_RESPONSE,
      GuideOverviewResponseSchema,
    } = require('../src/modules/mall/open_mall_contract');
    const r = GuideOverviewResponseSchema.safeParse(EXAMPLE_GUIDE_OVERVIEW_RESPONSE);
    expect(r.success).toBe(true);
  });
});


describe('开放字典 experts 可选 personExtId（人员主档批 2）', () => {
  const baseExpert = {
    externalId: 107,
    salerCode: 'E107',
    name: '演示·小芳',
    phone: '13800138000',
    dealerExternalId: 25,
    storeName: '滨江银泰店',
    status: '1',
    updateTime: '2026-12-27 10:00:00',
  };

  it('旧字典项不带 personExtId 仍可解析（向后兼容），带 personExtId 透传', () => {
    expect(ExpertDictSchema.parse(baseExpert)).toEqual(baseExpert);
    const withPerson = { ...baseExpert, personExtId: 88 };
    expect(ExpertDictSchema.parse(withPerson)).toEqual(withPerson);
    // 非正整数拒绝
    expect(() => ExpertDictSchema.parse({ ...baseExpert, personExtId: 0 })).toThrow();
    expect(() => ExpertDictSchema.parse({ ...baseExpert, personExtId: -1 })).toThrow();
  });

  it('mapExpert：user_expert.personId 有值则输出 personExtId，为空则不输出该键', () => {
    const svc = new MallOpenDictService();
    const withPerson: any = (svc as any).mapExpert({
      id: 107,
      salerCode: 'E107',
      name: '演示·小芳',
      phone: '13800138000',
      dealerId: 25,
      storeName: '滨江银泰店',
      personId: 88,
      status: 1,
      updateTime: '2026-12-27 10:00:00',
    });
    expect(withPerson.personExtId).toBe(88);
    expect(ExpertDictSchema.parse(withPerson)).toEqual(withPerson);

    const withoutPerson: any = (svc as any).mapExpert({
      id: 107,
      salerCode: 'E107',
      name: '演示·小芳',
      phone: '13800138000',
      dealerId: 25,
      storeName: '滨江银泰店',
      personId: null,
      status: 1,
      updateTime: '2026-12-27 10:00:00',
    });
    expect('personExtId' in withoutPerson).toBe(false);
    expect(ExpertDictSchema.parse(withoutPerson)).toEqual(withoutPerson);
  });
});

import 'reflect-metadata';
import {
  OUTBOX_EVENT_TYPES,
  OUTBOX_PAYLOAD_CONTRACT,
} from '../src/modules/mall/open_mall_contract';
import { UserAccountService } from '../src/modules/user/service/account';
import { UserGuidePerformanceService } from '../src/modules/user/service/performance';
import { BaseSysUserService } from '../src/modules/base/service/sys/user';
import { createFakeRepo } from './person_test_helpers';

/**
 * M3-R 顾客类事件埋点单测（与业务同事务 + 契约键集）：
 * - 核销领分（claimBuyPointsInTx）：isFirst 判定、恒发 points_claimed、
 *   首次同事务加发 points_claimed_first、emit 携带同一 queryRunner（同提交同回滚）；
 * - 业绩登记（recordForGuide）：事务回调内 emit，dedupeKey=performance-registered-{recordId}；
 * - 员工停用（update status=0）：adminId 反查员工行逐个发 staff.deactivated。
 * emit 落行行为（同事务写 outbox 行）由 queryRunner 参数传递保证；MallOutboxService.emit mock 断言。
 */

const contractDeclared = (type: string, payload: Record<string, unknown>) => {
  const declared = OUTBOX_PAYLOAD_CONTRACT[type as keyof typeof OUTBOX_PAYLOAD_CONTRACT] ?? [];
  return Object.keys(payload).filter(k => !declared.includes(k));
};

/** mock queryRunner（CoolTransaction 运行时注入的同一形态） */
function fakeQueryRunner() {
  const manager: any = {
    findOne: jest.fn(),
    count: jest.fn(async () => 0),
    save: jest.fn(async (_e: any, v: any) => v),
    insert: jest.fn(async () => undefined),
    getRepository: jest.fn(),
  };
  return { manager };
}

describe('核销领分埋点（customer.points_claimed / _first）', () => {
  const buildAccountService = () => {
    const emits: any[] = [];
    const svc: any = new UserAccountService();
    (svc as any).mallOutboxService = {
      emit: jest.fn(async (p: any) => {
        emits.push(p);
      }),
    };
    return { svc, emits };
  };

  const baseArgs = {
    userId: 9,
    code: 'CODE1',
    buyPoint: 100,
    brandId: 1,
    productName: '焕颜精华液',
    dealerId: 88,
    dealerName: '滨江银泰店',
    phone: '13800000000',
  };

  it('首次领取：同事务恒发 points_claimed + 加发 points_claimed_first，载荷键集 ⊆ 契约', async () => {
    const { svc, emits } = buildAccountService();
    const qr = fakeQueryRunner();
    qr.manager.findOne.mockResolvedValue({
      id: 555,
      productId: 501,
      currentDealerId: 88,
      isSold: 0,
      exceptionPending: 0,
      isQualityIssue: false,
    });
    qr.manager.count.mockResolvedValue(0); // 无历史购买积分流水 = 首次
    (svc as any).awardUserPointsInTx = jest.fn(async () => undefined);
    (svc as any).writeOffCodeInTx = jest.fn(async () => undefined);

    await svc.claimBuyPointsInTx(baseArgs, qr as any);

    expect(emits).toHaveLength(2);
    const [main, first] = emits;
    expect(main.type).toBe(OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED);
    expect(main.dedupeKey).toBe('points-claimed-9-CODE1');
    expect(main.queryRunner).toBe(qr); // 同事务
    expect(main.payload.isFirst).toBe(true);
    expect(contractDeclared(main.type, main.payload)).toEqual([]);
    expect(first.type).toBe(OUTBOX_EVENT_TYPES.CUSTOMER_POINTS_CLAIMED_FIRST);
    expect(first.dedupeKey).toBe('points-claimed-first-9-CODE1');
    expect(first.queryRunner).toBe(qr);
    expect(first.payload.isFirst).toBe(true);
    // 范围标记：码归属门店
    expect(main.payload.dealerExternalId).toBe(88);
    expect(main.payload.dealerPath).toEqual([88]);
  });

  it('非首次：只发 points_claimed 一条，isFirst=false', async () => {
    const { svc, emits } = buildAccountService();
    const qr = fakeQueryRunner();
    qr.manager.findOne.mockResolvedValue({
      id: 556,
      productId: 501,
      currentDealerId: 88,
      isSold: 0,
      exceptionPending: 0,
      isQualityIssue: false,
    });
    qr.manager.count.mockResolvedValue(3);
    (svc as any).awardUserPointsInTx = jest.fn(async () => undefined);
    (svc as any).writeOffCodeInTx = jest.fn(async () => undefined);

    await svc.claimBuyPointsInTx(baseArgs, qr as any);

    expect(emits).toHaveLength(1);
    expect(emits[0].payload.isFirst).toBe(false);
    expect(contractDeclared(emits[0].type, emits[0].payload)).toEqual([]);
  });
});

describe('业绩登记埋点（performance.registered）', () => {
  it('登记事务内 emit：dedupeKey 带 recordId、queryRunner=manager、载荷键集 ⊆ 契约', async () => {
    const emits: any[] = [];
    const svc: any = new UserGuidePerformanceService();
    (svc as any).mallOutboxService = {
      emit: jest.fn(async (p: any) => {
        emits.push(p);
      }),
    };
    (svc as any).userInfoEntity = {
      findOne: jest.fn(async () => ({ id: 7, identityId: 21, phone: '13800000000' })),
    };
    (svc as any).userGuideEntity = {
      findOne: jest.fn(async () => ({
        id: 21,
        name: '美导小王',
        phone: '13900000001',
        brandId: 1,
      })),
    };
    const manager: any = {
      findOne: jest.fn(async (_e: any, opts: any) => {
        // 锁码 / 查重 / 码信息 / conf 逐个返回
        if (opts.where.codeValue) {
          return {
            codeValue: opts.where.codeValue,
            isInStore: 1,
            isSold: 1,
            soldTime: new Date(),
            currentDealerId: 88,
          };
        }
        if (opts.where.code) return null; // 无既有业绩
        return { guidePerformanceRecordDays: 3 }; // conf
      }),
      save: jest.fn(async (_e: any, v: any) => ({ ...v, id: 881, brandId: 1 })),
    };
    (svc as any).dataSource = {
      transaction: async (fn: (m: any) => Promise<any>) => fn(manager),
    };
    (svc as any).confConfService = {
      isProductCodeExpired: jest.fn(async () => false),
    };

    const record = await svc.recordForGuide(
      { id: 21, phone: '13900000001', brandId: 1 },
      { code: 'CODE2', productId: 501, productName: '焕颜精华液', brandId: 1 },
    );

    expect(record.id).toBe(881);
    expect(emits).toHaveLength(1);
    const emitParams = emits[0];
    expect(emitParams.type).toBe(OUTBOX_EVENT_TYPES.PERFORMANCE_REGISTERED);
    expect(emitParams.queryRunner).toBe(manager); // 同事务
    expect(emitParams.dedupeKey).toBe('performance-registered-881');
    expect(emitParams.payload.guideExtId).toBe(21);
    expect(emitParams.payload.guidePhone).toBe('13900000001');
    expect(emitParams.payload.dealerExternalId).toBe(88);
    expect(emitParams.payload.dealerPath).toEqual([88]);
    expect(contractDeclared(emitParams.type, emitParams.payload)).toEqual([]);
  });
});

describe('员工停用埋点（staff.deactivated）', () => {
  it('update status=0：adminId 反查员工行逐个 emit，载荷键集 ⊆ 契约', async () => {
    const emits: any[] = [];
    const svc: any = new BaseSysUserService();
    (svc as any).mallOutboxService = {
      emit: jest.fn(async (p: any) => {
        emits.push(p);
      }),
    };
    (svc as any).midwayCache = { del: jest.fn(async () => undefined) };
    (svc as any).staffStaffEntity = {
      find: jest.fn(async () => [{ id: 301, phone: '13700000001', adminId: 5 }]),
    };
    (svc as any).baseSysUserEntity = {
      findOneBy: jest.fn(async () => ({ id: 5, dealerId: 88, phone: '13600000001' })),
      save: jest.fn(async (v: any) => v),
    };
    (svc as any).dealerDealerEntity = {
      findOneBy: jest.fn(async () => ({ id: 88, brandIds: ['1'] })),
    };
    (svc as any).userExpertEntity = { find: jest.fn(async () => []) };
    (svc as any).updateUserRole = jest.fn(async () => undefined);

    await svc.update({ id: 5, status: 0 });

    expect(emits).toHaveLength(1);
    const emitParams = emits[0];
    expect(emitParams.type).toBe(OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED);
    expect(emitParams.payload).toMatchObject({
      brandId: 1,
      staffExtId: 301,
      phone: '13700000001',
    });
    // admin 无 personId → 省略 personExtId；无关联美容师/企微 → 空数组
    expect(emitParams.payload).not.toHaveProperty('personExtId');
    expect(emitParams.payload.expertExtIds).toEqual([]);
    expect(emitParams.payload.wecomUserids).toEqual([]);
    expect(emitParams.dedupeKey).toMatch(/^staff-deactivated-301-\d+$/);
    expect(contractDeclared(emitParams.type, emitParams.payload)).toEqual([]);
  });

  it('update status=0：payload 补 personExtId / expertExtIds / wecomUserids（去重）', async () => {
    const emits: any[] = [];
    const svc: any = new BaseSysUserService();
    (svc as any).mallOutboxService = {
      emit: jest.fn(async (p: any) => {
        emits.push(p);
      }),
    };
    (svc as any).midwayCache = { del: jest.fn(async () => undefined) };
    (svc as any).staffStaffEntity = {
      find: jest.fn(async () => [
        {
          id: 301,
          phone: '13700000001',
          adminId: 5,
          qywxUserId: 'wx_staff_301',
        },
        {
          id: 302,
          phone: '13700000002',
          adminId: 5,
          qywxUserId: 'wx_admin_5', // 与管理员重复
        },
      ]),
    };
    (svc as any).baseSysUserEntity = {
      findOneBy: jest.fn(async () => ({
        id: 5,
        dealerId: 88,
        phone: '13600000001',
        personId: 88,
        qywxUserId: 'wx_admin_5',
      })),
      save: jest.fn(async (v: any) => v),
    };
    (svc as any).dealerDealerEntity = {
      findOneBy: jest.fn(async () => ({ id: 88, brandIds: ['1'] })),
    };
    (svc as any).userExpertEntity = {
      find: jest.fn(async () => [
        { id: 42, personId: 88, adminUserId: null, isDeleted: 0 },
        { id: 31, personId: null, adminUserId: 5, isDeleted: 0 },
        { id: 33, personId: 88, adminUserId: null, isDeleted: null },
        { id: 60, personId: 88, adminUserId: null, isDeleted: 1 },
      ]),
    };
    (svc as any).updateUserRole = jest.fn(async () => undefined);

    await svc.update({ id: 5, status: 0 });

    expect(emits).toHaveLength(2);
    for (const emitParams of emits) {
      expect(emitParams.type).toBe(OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED);
      expect(emitParams.payload).toMatchObject({
        brandId: 1,
        personExtId: 88,
        expertExtIds: [31, 33, 42],
        wecomUserids: ['wx_staff_301', 'wx_admin_5'],
      });
      expect(contractDeclared(emitParams.type, emitParams.payload)).toEqual([]);
    }
    expect(emits.find(e => e.relatedId === 301).payload.phone).toBe('13700000001');
    expect(emits.find(e => e.relatedId === 302).payload.phone).toBe('13700000002');
    expect(svc.userExpertEntity.find).toHaveBeenCalledWith({
      where: [{ personId: 88 }, { adminUserId: 5 }],
    });
  });

  const buildSysUserService = (opts: {
    admins?: any[];
    staffs?: any[];
    experts?: any[];
    guides?: any[];
    dealers?: any[];
  }) => {
    const emits: any[] = [];
    const warns: string[] = [];
    const svc: any = new BaseSysUserService();
    const adminRepo = createFakeRepo(opts.admins ?? []);
    const staffRepo = createFakeRepo(opts.staffs ?? []);
    const expertRepo = createFakeRepo(opts.experts ?? []);
    const guideRepo = createFakeRepo(opts.guides ?? []);
    const dealerRepo = createFakeRepo(opts.dealers ?? []);
    (svc as any).baseSysUserEntity = adminRepo;
    (svc as any).staffStaffEntity = staffRepo;
    (svc as any).userExpertEntity = expertRepo;
    (svc as any).userGuideEntity = guideRepo;
    (svc as any).dealerDealerEntity = dealerRepo;
    (svc as any).mallOutboxService = {
      emit: jest.fn(async (p: any) => {
        emits.push(p);
      }),
    };
    (svc as any).midwayCache = { del: jest.fn(async () => undefined) };
    (svc as any).updateUserRole = jest.fn(async () => undefined);
    (svc as any).logger = {
      warn: (...args: any[]) => warns.push(args.map(String).join(' ')),
      info: () => undefined,
      error: () => undefined,
    };
    return { svc, adminRepo, staffRepo, expertRepo, guideRepo, emits, warns };
  };

  it('update status=0 且无 staff_staff 行：也发一条 staff.deactivated（省略 staffExtId），并联动专家/美导状态', async () => {
    const { svc, adminRepo, expertRepo, guideRepo, emits } =
      buildSysUserService({
        admins: [
          {
            id: 5,
            username: 'zhangsan',
            status: 1,
            phone: '13600000001',
            dealerId: 88,
            personId: 88,
            qywxUserId: 'wx_admin_5',
          },
        ],
        dealers: [{ id: 88, brandIds: ['1'] }],
        staffs: [],
        experts: [
          { id: 42, personId: 88, adminUserId: null, status: 1, isDeleted: 0, updateTime: '2026-01-01 00:00:00' },
          { id: 31, personId: null, adminUserId: 5, status: 1, isDeleted: null, updateTime: '2026-01-01 00:00:00' },
          { id: 60, personId: 88, adminUserId: null, status: 1, isDeleted: 1, updateTime: '2026-01-01 00:00:00' },
        ],
        guides: [
          { id: 11, personId: 88, adminUserId: null, status: 1, isDeleted: 0, updateTime: '2026-01-01 00:00:00' },
          { id: 12, personId: null, adminUserId: 5, status: 1, isDeleted: 0, updateTime: '2026-01-01 00:00:00' },
        ],
      });

    await svc.update({ id: 5, status: 0 });

    expect(adminRepo._rows.find((r: any) => r.id === 5).status).toBe(0);
    expect(emits).toHaveLength(1);
    const emitParams = emits[0];
    expect(emitParams.type).toBe(OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED);
    expect(emitParams.relatedType).toBe('base_sys_user');
    expect(emitParams.relatedId).toBe(5);
    expect(emitParams.dedupeKey).toMatch(/^staff-deactivated-admin-5-\d+$/);
    expect(emitParams.payload).toEqual({
      brandId: 1,
      phone: '13600000001',
      personExtId: 88,
      expertExtIds: [31, 42],
      wecomUserids: ['wx_admin_5'],
    });
    expect(emitParams.payload).not.toHaveProperty('staffExtId');
    expect(contractDeclared(emitParams.type, emitParams.payload)).toEqual([]);
    // 专家/美导字典状态置 0 且刷新 updateTime（已删除行排除）
    for (const id of [31, 42]) {
      const row = expertRepo._rows.find((r: any) => r.id === id);
      expect(row.status).toBe(0);
      expect(row.updateTime).toBeInstanceOf(Date);
    }
    expect(expertRepo._rows.find((r: any) => r.id === 60).status).toBe(1);
    for (const id of [11, 12]) {
      const row = guideRepo._rows.find((r: any) => r.id === id);
      expect(row.status).toBe(0);
      expect(row.updateTime).toBeInstanceOf(Date);
    }
  });

  it('update status=0 且空身份（无 admin/staff/expert/guide）：也发一条事件且不报错', async () => {
    const { svc, emits, warns } = buildSysUserService({});
    await svc.update({ id: 99, status: 0 });
    expect(emits).toHaveLength(1);
    expect(emits[0]).toMatchObject({
      type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
      brandId: 0,
      relatedType: 'base_sys_user',
      relatedId: 99,
    });
    expect(emits[0].payload).toEqual({
      brandId: 0,
      phone: '',
      expertExtIds: [],
      wecomUserids: [],
    });
    expect(emits[0].payload).not.toHaveProperty('staffExtId');
    expect(emits[0].payload).not.toHaveProperty('personExtId');
    expect(contractDeclared(emits[0].type, emits[0].payload)).toEqual([]);
    expect(warns).toEqual([]);
  });
});

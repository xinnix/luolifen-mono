import 'reflect-metadata';
import { BaseService } from '@cool-midway/core';
import { UserExpertService } from '../src/modules/user/service/expert';
import { createFakeRepo } from './person_test_helpers';

/**
 * 美容师门店归属不可变单测（不连库）：
 * - migrate：在职被拒；离职态通过并写 OFFBOARD_MIGRATE 历史；
 * - update：在职改店被拒（即使同请求置 0）；离职态再入职校验门店并统一重算字段 + 写 REHIRE；
 *   再入职未给门店报错；状态 1→0 走统一停用链路；
 * - importExperts：手机号已存在（美容师）直接 failList 拒绝；
 * - storeHistory：按 expertId 查询历史。
 */

const STORE_IMMUTABLE_MSG =
  '在职美容师不能调整门店，请先办理离职，再入职时选择新门店';

const DEALERS = [
  {
    id: 101,
    name: '集团',
    dealerCode: 'G1',
    parentId: 0,
    isStore: 0,
    level: 1,
    province: '福建',
    city: '厦门',
    district: '思明',
    address: '总部地址',
  },
  {
    id: 100,
    name: '美诺',
    dealerCode: 'D-A',
    parentId: 101,
    isStore: 1,
    level: 2,
    province: '福建',
    city: '厦门',
    district: '思明',
    address: '美诺地址',
  },
  {
    id: 200,
    name: '美雅',
    dealerCode: 'D-B',
    parentId: 101,
    isStore: 1,
    level: 2,
    province: '福建',
    city: '福州',
    district: '鼓楼',
    address: '美雅地址',
  },
];

const buildService = (
  opts: {
    experts?: any[];
    dealers?: any[];
    histories?: any[];
    admins?: any[];
    userInfos?: any[];
    guides?: any[];
    ctx?: any;
  } = {}
) => {
  const svc = new UserExpertService();
  const expertRepo = createFakeRepo(opts.experts ?? []);
  const dealerRepo: any = createFakeRepo(opts.dealers ?? DEALERS);
  const historyRepo = createFakeRepo(opts.histories ?? []);
  const adminRepo = createFakeRepo(opts.admins ?? []);
  const userInfoRepo = createFakeRepo(opts.userInfos ?? []);
  const guideRepo = createFakeRepo(opts.guides ?? []);
  const personCalls: { pid: number; status: number }[] = [];
  const adminDeactivateCalls: number[] = [];
  const provisionCalls: string[] = [];
  Object.assign(svc as any, {
    userExpertEntity: expertRepo,
    dealerDealerEntity: dealerRepo,
    expertStoreHistoryEntity: historyRepo,
    baseSysUserEntity: adminRepo,
    userInfoEntity: userInfoRepo,
    userGuideEntity: guideRepo,
    ctx: opts.ctx ?? { admin: { userId: 1, name: '张管理' } },
    staffProvisionService: {
      tryProvision: async (phone: string) => {
        provisionCalls.push(phone);
      },
    },
    staffScopeService: { clearCache: () => undefined },
    basePersonService: {
      setPersonStatus: async (pid: number, status: number) => {
        personCalls.push({ pid, status });
      },
    },
    baseSysUserService: {
      deactivateByAdminId: async (id: number) => {
        adminDeactivateCalls.push(id);
      },
    },
  } as any);
  return {
    svc,
    expertRepo,
    dealerRepo,
    historyRepo,
    adminRepo,
    userInfoRepo,
    personCalls,
    adminDeactivateCalls,
    provisionCalls,
  };
};

describe('UserExpertService.migrate 门店不可变', () => {
  it('在职美容师 migrate 被拒', async () => {
    const { svc, expertRepo, historyRepo } = buildService({
      experts: [
        { id: 1, status: 1, dealerId: 100, storeId: 100, storeName: '美诺-D-A' },
      ],
    });
    await expect(svc.migrate({ id: 1, toDealerId: 200 })).rejects.toThrow(
      STORE_IMMUTABLE_MSG
    );
    expect(expertRepo._rows[0].dealerId).toBe(100);
    expect(historyRepo._rows).toHaveLength(0);
  });

  it('离职态 migrate 通过、统一字段并写 OFFBOARD_MIGRATE 历史', async () => {
    const { svc, expertRepo, historyRepo } = buildService({
      experts: [
        {
          id: 1,
          status: 0,
          dealerId: 100,
          storeId: 100,
          storeName: '美诺-D-A',
          dealerName: '集团-G1',
        },
      ],
    });
    await svc.migrate({ id: 1, toDealerId: 200 });
    expect(expertRepo._rows[0]).toMatchObject({
      dealerId: 200,
      storeId: 200,
      storeName: '美雅-D-B',
      dealerName: '集团-G1',
      area: '福建/福州/鼓楼',
      address: '美雅地址',
      status: 0,
    });
    expect(historyRepo._rows).toHaveLength(1);
    expect(historyRepo._rows[0]).toMatchObject({
      expertId: 1,
      fromDealerId: 100,
      fromStoreId: 100,
      fromStoreName: '美诺-D-A',
      toDealerId: 200,
      toStoreId: 200,
      toStoreName: '美雅-D-B',
      action: 'OFFBOARD_MIGRATE',
      operatorId: '1',
      operatorName: '张管理',
    });
  });
});

describe('UserExpertService.update 门店不可变与再入职', () => {
  let updateSpy: jest.SpyInstance;

  beforeEach(() => {
    // 拦截 BaseService.update 落库行为：把入参写回内存行
    updateSpy = jest
      .spyOn(BaseService.prototype, 'update' as any)
      .mockImplementation(async function (this: any, param: any) {
        const rows = this.userExpertEntity?._rows || [];
        const row = rows.find((r: any) => Number(r.id) === Number(param.id));
        if (row) {
          Object.assign(row, param);
        }
        return undefined as any;
      });
  });

  afterEach(() => {
    updateSpy.mockRestore();
  });

  it('在职美容师改门店（storeId）被拒，即使同时把 status 改成 0', async () => {
    const { svc, expertRepo, historyRepo } = buildService({
      experts: [
        {
          id: 1,
          status: 1,
          dealerId: 100,
          storeId: 100,
          storeName: '美诺-D-A',
          adminUserId: 5,
        },
      ],
    });
    await expect(
      svc.update({ id: 1, status: 0, storeId: 200 })
    ).rejects.toThrow(STORE_IMMUTABLE_MSG);
    expect(expertRepo._rows[0].storeId).toBe(100);
    expect(expertRepo._rows[0].status).toBe(1);
    expect(historyRepo._rows).toHaveLength(0);
  });

  it('在职美容师改 dealerId/dealerName 同样被拒', async () => {
    const { svc } = buildService({
      experts: [
        { id: 1, status: 1, dealerId: 100, storeId: 100, storeName: '美诺-D-A' },
      ],
    });
    await expect(svc.update({ id: 1, dealerId: 200 })).rejects.toThrow(
      STORE_IMMUTABLE_MSG
    );
    await expect(
      svc.update({ id: 1, dealerName: '别的名字' })
    ).rejects.toThrow(STORE_IMMUTABLE_MSG);
  });

  it('在职美容师改姓名等非门店字段不受影响', async () => {
    const { svc, expertRepo } = buildService({
      experts: [
        { id: 1, status: 1, dealerId: 100, storeId: 100, storeName: '美诺-D-A', name: '旧名' },
      ],
    });
    await svc.update({
      id: 1,
      name: '新名',
      dealerId: 100,
      storeId: 100,
      storeName: '美诺-D-A',
    });
    expect(expertRepo._rows[0].name).toBe('新名');
  });

  it('离职态再入职并改门店：统一重算字段并写 REHIRE 历史', async () => {
    const { svc, expertRepo, historyRepo } = buildService({
      experts: [
        {
          id: 1,
          status: 0,
          dealerId: 100,
          storeId: 100,
          storeName: '美诺-D-A',
          dealerName: '集团-G1',
        },
      ],
    });
    await svc.update({ id: 1, status: 1, storeId: 200, dealerId: 200 });
    expect(expertRepo._rows[0]).toMatchObject({
      status: 1,
      dealerId: 200,
      storeId: 200,
      storeName: '美雅-D-B',
      dealerName: '集团-G1',
      area: '福建/福州/鼓楼',
      address: '美雅地址',
    });
    expect(historyRepo._rows).toHaveLength(1);
    expect(historyRepo._rows[0]).toMatchObject({
      expertId: 1,
      action: 'REHIRE',
      fromDealerId: 100,
      fromStoreId: 100,
      toDealerId: 200,
      toStoreId: 200,
      toStoreName: '美雅-D-B',
    });
  });

  it('离职态再入职仅传 storeId 时 dealerId 同步为目标门店', async () => {
    const { svc, expertRepo, historyRepo } = buildService({
      experts: [
        {
          id: 1,
          status: 0,
          dealerId: 100,
          storeId: 100,
          storeName: '美诺-D-A',
        },
      ],
    });
    await svc.update({ id: 1, status: 1, storeId: 200, dealerId: 100 });
    expect(expertRepo._rows[0]).toMatchObject({
      status: 1,
      dealerId: 200,
      storeId: 200,
      storeName: '美雅-D-B',
    });
    expect(historyRepo._rows[0].action).toBe('REHIRE');
  });

  it('再入职未给门店且现有行无所属门店时报错', async () => {
    const { svc, expertRepo } = buildService({
      experts: [
        { id: 1, status: 0, dealerId: null, storeId: null, storeName: null },
      ],
    });
    await expect(svc.update({ id: 1, status: 1 })).rejects.toThrow(
      '再入职必须选择归属门店'
    );
    expect(expertRepo._rows[0].status).toBe(0);
  });

  it('再入职目标不是门店时报错', async () => {
    const { svc } = buildService({
      experts: [
        { id: 1, status: 0, dealerId: 100, storeId: 100, storeName: '美诺-D-A' },
      ],
    });
    await expect(
      svc.update({ id: 1, status: 1, storeId: 101 })
    ).rejects.toThrow('目标必须是门店');
  });

  it('再入职同店：不写历史', async () => {
    const { svc, expertRepo, historyRepo } = buildService({
      experts: [
        {
          id: 1,
          status: 0,
          dealerId: 100,
          storeId: 100,
          storeName: '美诺-D-A',
          dealerName: '集团-G1',
        },
      ],
    });
    await svc.update({ id: 1, status: 1 });
    expect(expertRepo._rows[0].status).toBe(1);
    expect(historyRepo._rows).toHaveLength(0);
  });

  it('状态 1→0 且有 personId：调用 setPersonStatus(personId, 0)', async () => {
    const { svc, expertRepo, personCalls, adminDeactivateCalls } =
      buildService({
        experts: [
          {
            id: 1,
            status: 1,
            dealerId: 100,
            storeId: 100,
            personId: 88,
            adminUserId: 5,
          },
        ],
      });
    await svc.update({ id: 1, status: 0 });
    expect(expertRepo._rows[0].status).toBe(0);
    expect(personCalls).toEqual([{ pid: 88, status: 0 }]);
    expect(adminDeactivateCalls).toHaveLength(0);
  });

  it('状态 1→0 且无 personId：按 adminUserId 停用 admin/staff', async () => {
    const { svc, expertRepo, personCalls, adminDeactivateCalls } =
      buildService({
        experts: [
          {
            id: 1,
            status: 1,
            dealerId: 100,
            storeId: 100,
            adminUserId: 5,
          },
        ],
      });
    await svc.update({ id: 1, status: 0 });
    expect(expertRepo._rows[0].status).toBe(0);
    expect(personCalls).toHaveLength(0);
    expect(adminDeactivateCalls).toEqual([5]);
  });

  it('状态 1→0 且无任何关联：只更新 user_expert.status 不报错', async () => {
    const { svc, expertRepo, personCalls, adminDeactivateCalls } =
      buildService({
        experts: [{ id: 1, status: 1, dealerId: 100, storeId: 100 }],
      });
    await svc.update({ id: 1, status: 0 });
    expect(expertRepo._rows[0].status).toBe(0);
    expect(personCalls).toHaveLength(0);
    expect(adminDeactivateCalls).toHaveLength(0);
  });
});

describe('UserExpertService.importExperts 手机号已存在拒绝', () => {
  it('手机号已存在（美容师）的行 failList 拒绝，不覆盖门店', async () => {
    const { svc, expertRepo, provisionCalls } = buildService({
      experts: [
        {
          id: 1,
          status: 0,
          phone: '13800138000',
          dealerId: 100,
          storeId: 100,
          storeName: '美诺-D-A',
        },
      ],
    });
    (svc as any).dealerDealerEntity.createQueryBuilder = () => {
      const qb: any = {
        select: () => qb,
        addSelect: () => qb,
        where: () => qb,
        getRawMany: async () => [
          {
            id: 200,
            name: '美雅',
            dealerCode: 'D-B',
            parentId: 101,
            province: '福建',
            city: '福州',
            district: '鼓楼',
            address: '美雅地址',
            level: 2,
            isStore: 1,
          },
        ],
      };
      return qb;
    };
    const res = await svc.importExperts({
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          storeName: '美雅-D-B',
          status: 1,
        },
      ],
    });
    expect(res.successCount).toBe(0);
    expect(res.failCount).toBe(1);
    expect(res.failList[0].reason).toBe(
      '手机号已存在（美容师），不能通过导入调整归属门店'
    );
    expect(expertRepo._rows[0].dealerId).toBe(100);
    expect(expertRepo._rows[0].storeId).toBe(100);
    expect(provisionCalls).toHaveLength(0);
  });
});

describe('UserExpertService.storeHistory 查询', () => {
  it('按 expertId 返回历史列表，缺少 expertId 报错', async () => {
    const { svc } = buildService({
      histories: [
        { id: 1, expertId: 1, action: 'INIT', createdAt: new Date('2026-01-01') },
        { id: 2, expertId: 1, action: 'REHIRE', createdAt: new Date('2026-02-01') },
        { id: 3, expertId: 2, action: 'INIT', createdAt: new Date('2026-03-01') },
      ],
    });
    const list = await svc.storeHistory({ expertId: 1 });
    expect(list).toHaveLength(2);
    expect(list.every((x: any) => x.expertId === 1)).toBe(true);
    await expect(svc.storeHistory({})).rejects.toThrow('缺少美容师ID');
  });
});

import { BaseSysUserService } from '../src/modules/base/service/sys/user';

describe('美容师状态开关 1→0 停用链路（真实 BaseSysUserService）', () => {
  it('无 personId 时停用 admin/staff 并触发 staff.deactivated（载荷键保持现有契约）', async () => {
    const { svc, expertRepo, adminDeactivateCalls } = buildService({
      experts: [
        {
          id: 1,
          status: 1,
          dealerId: 100,
          storeId: 100,
          adminUserId: 5,
        },
      ],
    });
    const updateSpy = jest
      .spyOn(BaseService.prototype, 'update' as any)
      .mockImplementation(async function (this: any, param: any) {
        const rows = this.userExpertEntity?._rows || [];
        const row = rows.find((r: any) => Number(r.id) === Number(param.id));
        if (row) Object.assign(row, param);
        return undefined as any;
      });
    const adminRepo = createFakeRepo([
      { id: 5, status: 1, phone: '13800138000', dealerId: 7, personId: null },
    ]);
    const staffRepo = createFakeRepo([
      { id: 9, adminId: 5, status: 1, phone: '', personId: null },
    ]);
    const dealerRepo = createFakeRepo([{ id: 7, brandIds: ['2'] }]);
    const emits: any[] = [];
    const cacheDels: string[] = [];
    const userSvc = new BaseSysUserService();
    Object.assign(userSvc as any, {
      baseSysUserEntity: adminRepo,
      staffStaffEntity: staffRepo,
      dealerDealerEntity: dealerRepo,
      userExpertEntity: expertRepo,
      midwayCache: {
        del: async (k: string) => {
          cacheDels.push(k);
        },
      },
      mallOutboxService: {
        emit: async (p: any) => {
          emits.push(p);
        },
      },
    });
    Object.assign(svc as any, {
      baseSysUserService: userSvc,
    });
    try {
      await svc.update({ id: 1, status: 0 });
      expect(expertRepo._rows[0].status).toBe(0);
      expect(adminRepo._rows[0].status).toBe(0);
      expect(staffRepo._rows[0].status).toBe(0);
      expect(cacheDels).toContain('admin:token:5');
      expect(adminDeactivateCalls).toHaveLength(0);
      expect(emits).toHaveLength(1);
      expect(emits[0].type).toBe('staff.deactivated');
      expect(emits[0].relatedType).toBe('staff_staff');
      expect(emits[0].relatedId).toBe(9);
      expect(emits[0].payload).toMatchObject({
        brandId: 2,
        staffExtId: 9,
        phone: '13800138000',
        expertExtIds: [1],
        wecomUserids: [],
      });
      expect(Object.keys(emits[0].payload).sort()).toEqual([
        'brandId',
        'expertExtIds',
        'phone',
        'staffExtId',
        'wecomUserids',
      ]);
    } finally {
      updateSpy.mockRestore();
    }
  });
});

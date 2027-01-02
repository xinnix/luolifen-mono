import 'reflect-metadata';
import * as md5 from 'md5';
import { DealerDealerService } from '../src/modules/dealer/service/dealer';
import { UserExpertService } from '../src/modules/user/service/expert';
import { UserGuideService } from '../src/modules/user/service/guide';
import { PersonIdentityService } from '../src/modules/base/service/person_identity';
import { createFakeRepo } from './person_test_helpers';

/**
 * 导入合并单测（不连库）：
 * - 经销商/门店导入（统一人员/账号/身份、adminUsername 绑定与冲突、overwrite 改派停旧、dryRun）；
 * - 美容师/美导导入（按编号 upsert、去掉身份互斥、同手机号跨身份共用账号、冲突 failList、dryRun）。
 */

const DEFAULT_ROLES = [
  { id: 2, name: '经销商负责人', label: 'dealer_op' },
  { id: 3, name: '店长', label: 'store_manager' },
  { id: 7, name: '美容师', label: 'self_expert' },
  { id: 8, name: '美导', label: 'self_guide' },
];

const buildShared = (opts: any = {}) => {
  const repos = {
    persons: createFakeRepo(opts.persons ?? []),
    personIdentities: createFakeRepo(opts.personIdentities ?? []),
    userIdentities: createFakeRepo(opts.userIdentities ?? []),
    admins: createFakeRepo(opts.admins ?? []),
    roles: createFakeRepo(opts.roles ?? DEFAULT_ROLES),
    dealers: createFakeRepo(opts.dealers ?? []),
    brands: createFakeRepo(opts.brands ?? []),
    experts: createFakeRepo(opts.experts ?? []),
    guides: createFakeRepo(opts.guides ?? []),
  };
  const identityService = new PersonIdentityService();
  (identityService as any).personEntity = repos.persons;
  (identityService as any).personIdentityEntity = repos.personIdentities;
  (identityService as any).userIdentityEntity = repos.userIdentities;
  (identityService as any).baseSysUserEntity = repos.admins;
  (identityService as any).baseSysRoleEntity = repos.roles;
  (identityService as any).dealerDealerEntity = repos.dealers;
  (identityService as any).brandBrandEntity = repos.brands;
  (identityService as any).logger = {
    warn: () => undefined,
    info: () => undefined,
    error: () => undefined,
  };
  return { repos, identityService };
};

const buildDealerService = (opts: any = {}) => {
  const shared = buildShared(opts);
  const svc = new DealerDealerService();
  (svc as any).dealerDealerEntity = shared.repos.dealers;
  (svc as any).baseSysUserEntity = shared.repos.admins;
  (svc as any).brandBrandEntity = shared.repos.brands;
  (svc as any).personIdentityService = shared.identityService;
  (svc as any).baseSysRoleService = {
    getRoleByLabel: async (label: string) =>
      shared.repos.roles._rows.find((r: any) => r.label === label) || null,
  };
  const legacyAddCalls: any[] = [];
  (svc as any).baseSysUserService = {
    add: async (p: any) => {
      legacyAddCalls.push(p);
      const saved = await shared.repos.admins.save({ ...p, isDeleted: 0 });
      return saved.id;
    },
    updateUserRole: async () => undefined,
  };
  (svc as any).amapConfig = {};
  return { ...shared, svc, legacyAddCalls };
};

const buildExpertService = (opts: any = {}) => {
  const shared = buildShared(opts);
  const svc = new UserExpertService();
  (svc as any).userExpertEntity = shared.repos.experts;
  (svc as any).userGuideEntity = shared.repos.guides;
  (svc as any).dealerDealerEntity = shared.repos.dealers;
  (svc as any).baseSysUserEntity = shared.repos.admins;
  (svc as any).personIdentityService = shared.identityService;
  (svc as any).expertStoreHistoryEntity = createFakeRepo(opts.histories ?? []);
  (svc as any).staffScopeService = { clearCache: () => undefined };
  const provisionCalls: string[] = [];
  (svc as any).staffProvisionService = {
    ensureRoles: async () =>
      new Map<string, number>([
        ['self_expert', 7],
        ['self_guide', 8],
      ]),
    tryProvision: async (phone: string) => {
      provisionCalls.push(phone);
      return null;
    },
  };
  // 门店匹配查询用 createQueryBuilder 兜底
  (shared.repos.dealers as any).createQueryBuilder = () => {
    let names: string[] = [];
    const qb: any = {
      select: () => qb,
      addSelect: () => qb,
      where: (_sql: string, params: any) => {
        names = params?.storeNames || [];
        return qb;
      },
      getRawMany: async () =>
        shared.repos.dealers._rows
          .filter((d: any) => names.includes(`${d.name}-${d.dealerCode}`))
          .map((d: any) => ({ ...d })),
    };
    return qb;
  };
  return { ...shared, svc, provisionCalls };
};

const buildGuideService = (opts: any = {}) => {
  const shared = buildShared(opts);
  const svc = new UserGuideService();
  (svc as any).userGuideEntity = shared.repos.guides;
  (svc as any).userExpertEntity = shared.repos.experts;
  (svc as any).dealerDealerEntity = shared.repos.dealers;
  (svc as any).brandBrandEntity = shared.repos.brands;
  (svc as any).baseSysUserEntity = shared.repos.admins;
  (svc as any).personIdentityService = shared.identityService;
  (svc as any).staffScopeService = { clearCache: () => undefined };
  const provisionCalls: string[] = [];
  (svc as any).staffProvisionService = {
    ensureRoles: async () =>
      new Map<string, number>([
        ['self_expert', 7],
        ['self_guide', 8],
      ]),
    tryProvision: async (phone: string) => {
      provisionCalls.push(phone);
      return null;
    },
  };
  return { ...shared, svc, provisionCalls };
};

const baseDealers = () => [
  { id: 1, name: '总部', dealerCode: 'HQ', level: 0, isStore: 0, parentId: null, brandIds: '', isDeleted: 0 },
  { id: 2, name: '桥水陕西总代', dealerCode: 'D001', level: 1, isStore: 0, parentId: 1, brandIds: '3,4', isDeleted: 0 },
];

const storeDealer = () => ({
  id: 10,
  name: '厦门XX店',
  dealerCode: 'S001',
  level: 2,
  isStore: 1,
  parentId: 2,
  province: '福建',
  city: '厦门',
  district: '思明',
  address: '某路1号',
  brandIds: '3',
  isDeleted: 0,
});

describe('经销商/门店导入合并', () => {
  it('新增经销商：创建人员主档 + 统一账号 + DEALER 身份（不再直接建重复账号）', async () => {
    const { svc, repos, legacyAddCalls } = buildDealerService({
      dealers: baseDealers(),
    });
    const res: any = await svc.import({
      type: 'dealer',
      data: [
        {
          name: '桥水陕西总代',
          dealerCode: 'D100',
          parentDealerCode: 'HQ',
          phone: '+86 138-0013-8000',
          contact: '张三',
          brandIds: '3,4',
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(1);
    expect(res.addCount).toBe(1);
    expect(res.dryRun).toBe(false);
    const row = res.successList[0];
    expect(row.personId).toBeGreaterThan(0);
    expect(row.userId).toBeGreaterThan(0);
    expect(row.identityId).toBeGreaterThan(0);
    expect(row.mergedTo).toBeNull();

    const dealer = repos.dealers._rows.find((d: any) => d.dealerCode === 'D100');
    expect(dealer).toMatchObject({
      name: '桥水陕西总代',
      level: 1,
      parentId: 1,
      isStore: 0,
      isImport: 1,
    });

    expect(repos.persons._rows).toHaveLength(1);
    expect(repos.persons._rows[0]).toMatchObject({
      name: '张三',
      phone: '13800138000',
      status: 1,
    });
    expect(repos.personIdentities._rows).toHaveLength(1);
    expect(repos.personIdentities._rows[0]).toMatchObject({
      personId: row.personId,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'dealer_dealer',
      sourceId: dealer.id,
    });

    expect(repos.admins._rows).toHaveLength(1);
    expect(legacyAddCalls).toHaveLength(0);
    expect(repos.admins._rows[0]).toMatchObject({
      id: row.userId,
      username: '13800138000',
      password: md5('138000'),
      mustChangePassword: 1,
      phone: '13800138000',
      dealerId: dealer.id,
      dealerName: '桥水陕西总代',
      brandIds: ['3', '4'],
      personId: row.personId,
    });

    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0]).toMatchObject({
      id: row.identityId,
      userId: row.userId,
      identityType: 'DEALER',
      roleId: 2,
      dealerId: dealer.id,
      brandId: 3,
      sourceTable: 'dealer_dealer',
      sourceId: dealer.id,
      label: '桥水陕西总代·经销商管理员',
      status: 1,
    });
  });

  it('新增门店：创建 STORE 身份（roleId=store_manager）与店长标签', async () => {
    const { svc, repos } = buildDealerService({
      dealers: baseDealers(),
    });
    const res: any = await svc.import({
      type: 'store',
      data: [
        {
          name: '厦门XX店',
          dealerCode: 'S100',
          parentDealerCode: 'D001',
          phone: '13900139000',
          contact: '李四',
          brandIds: '3',
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(1);
    const row = res.successList[0];
    const store = repos.dealers._rows.find((d: any) => d.dealerCode === 'S100');
    expect(store).toMatchObject({ isStore: 1, level: 2, parentId: 2 });
    expect(repos.admins._rows[0]).toMatchObject({
      id: row.userId,
      username: '13900139000',
      dealerId: store.id,
    });
    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0]).toMatchObject({
      id: row.identityId,
      userId: row.userId,
      identityType: 'STORE',
      roleId: 3,
      dealerId: store.id,
      brandId: 3,
      sourceTable: 'dealer_dealer',
      sourceId: store.id,
      label: '厦门XX店·店长',
    });
  });

  it('同一手机号先后导入经销商与门店：共用同一人员/账号，生成两条不同身份行', async () => {
    const { svc, repos } = buildDealerService({
      dealers: baseDealers(),
    });
    const r1: any = await svc.import({
      type: 'dealer',
      data: [
        {
          name: '桥水陕西总代',
          dealerCode: 'D200',
          parentDealerCode: 'HQ',
          phone: '13800138000',
          contact: '张三',
          brandIds: '3,4',
        },
      ],
    });
    const r2: any = await svc.import({
      type: 'store',
      data: [
        {
          name: '厦门XX店',
          dealerCode: 'S200',
          parentDealerCode: 'D200',
          phone: '13800138000',
          contact: '张三',
          brandIds: '3',
        },
      ],
    });
    expect(r1.failCount).toBe(0);
    expect(r2.failCount).toBe(0);
    expect(r2.successList[0].personId).toBe(r1.successList[0].personId);
    expect(r2.successList[0].userId).toBe(r1.successList[0].userId);
    expect(r2.successList[0].identityId).not.toBe(r1.successList[0].identityId);
    expect(repos.persons._rows).toHaveLength(1);
    expect(repos.admins._rows).toHaveLength(1);
    expect(
      repos.userIdentities._rows.map((i: any) => i.identityType).sort()
    ).toEqual(['DEALER', 'STORE']);
    expect(repos.userIdentities._rows.every((i: any) => i.status === 1)).toBe(true);
  });

  it('导入行 adminUsername 已存在账号：绑定到该人员并复用账号（不新建账号）', async () => {
    const { svc, repos } = buildDealerService({
      dealers: baseDealers(),
      admins: [
        {
          id: 50,
          username: 'boss',
          phone: '13800138000',
          personId: null,
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    const res: any = await svc.import({
      type: 'dealer',
      data: [
        {
          name: '桥水陕西总代',
          dealerCode: 'D201',
          parentDealerCode: 'HQ',
          phone: '13800138000',
          contact: '张三',
          adminUsername: 'boss',
          brandIds: '3',
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successList[0].userId).toBe(50);
    expect(res.successList[0].personId).toBeGreaterThan(0);
    expect(repos.admins._rows).toHaveLength(1);
    expect(repos.admins._rows[0].personId).toBe(res.successList[0].personId);
    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0]).toMatchObject({
      userId: 50,
      identityType: 'DEALER',
      status: 1,
    });
  });

  it('导入行 adminUsername 已属不同人员：记 failList 冲突（带 mergedTo）不合并、不建孤儿人员', async () => {
    const { svc, repos } = buildDealerService({
      dealers: baseDealers(),
      persons: [
        { id: 11, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      personIdentities: [
        {
          id: 1,
          personId: 11,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 50,
          isShared: 0,
        },
      ],
      admins: [
        {
          id: 50,
          username: 'boss',
          phone: '13800138000',
          personId: 11,
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    const res: any = await svc.import({
      type: 'dealer',
      data: [
        {
          name: '桥水陕西总代',
          dealerCode: 'D202',
          parentDealerCode: 'HQ',
          phone: '13900139000',
          contact: '王五',
          adminUsername: 'boss',
          brandIds: '3',
        },
      ],
    });
    expect(res.successCount).toBe(0);
    expect(res.failCount).toBe(1);
    expect(res.failList[0]).toMatchObject({
      row: 1,
      mergedTo: 11,
      personId: null,
      userId: null,
      identityId: null,
    });
    expect(res.failList[0].reason).toContain('未自动合并');
    expect(repos.persons._rows).toHaveLength(1);
    expect(repos.admins._rows).toHaveLength(1);
    expect(repos.userIdentities._rows).toHaveLength(0);
  });

  it('overwrite 改派管理员手机号：更新经销商并停用旧身份行、为新账号建新身份', async () => {
    const { svc, repos } = buildDealerService({
      dealers: [
        ...baseDealers(),
        {
          id: 10,
          name: '老经销商',
          dealerCode: 'D100',
          level: 1,
          isStore: 0,
          parentId: 1,
          phone: '13800138000',
          contact: '张三',
          brandIds: '3',
          isDeleted: 0,
        },
      ],
      persons: [
        { id: 11, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      personIdentities: [
        {
          id: 1,
          personId: 11,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'dealer_dealer',
          sourceId: 10,
          isShared: 0,
        },
      ],
      admins: [
        {
          id: 50,
          username: '13800138000',
          phone: '13800138000',
          personId: 11,
          status: 1,
          isDeleted: 0,
        },
      ],
      userIdentities: [
        {
          id: 70,
          userId: 50,
          identityType: 'DEALER',
          roleId: 2,
          dealerId: 10,
          brandId: 3,
          sourceTable: 'dealer_dealer',
          sourceId: 10,
          label: '老经销商·经销商管理员',
          status: 1,
          sort: 0,
        },
      ],
    });
    const res: any = await svc.import({
      type: 'dealer',
      data: [
        {
          name: '老经销商',
          dealerCode: 'D100',
          parentDealerCode: 'HQ',
          phone: '13900139000',
          contact: '李四',
          brandIds: '3',
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.updateCount).toBe(1);
    const row = res.successList[0];
    expect(row.userId).not.toBe(50);
    expect(row.personId).not.toBe(11);
    // 旧账号保留可用（不删除/不停用），仅旧身份行停用
    const oldAdmin = repos.admins._rows.find((u: any) => u.id === 50);
    expect(oldAdmin).toMatchObject({ status: 1, personId: 11 });
    expect(repos.admins._rows).toHaveLength(2);
    const oldIdentity = repos.userIdentities._rows.find((i: any) => i.id === 70);
    expect(oldIdentity.status).toBe(0);
    const newIdentity = repos.userIdentities._rows.find(
      (i: any) => i.id === row.identityId
    );
    expect(newIdentity).toMatchObject({
      userId: row.userId,
      identityType: 'DEALER',
      dealerId: 10,
      sourceTable: 'dealer_dealer',
      sourceId: 10,
      status: 1,
    });
    expect(repos.userIdentities._rows).toHaveLength(2);
  });

  it('人员冲突（同号异名）：导入行进 failList 不合并', async () => {
    const { svc, repos } = buildDealerService({
      dealers: baseDealers(),
      persons: [
        { id: 11, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      personIdentities: [
        {
          id: 1,
          personId: 11,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 0,
        },
      ],
    });
    const res: any = await svc.import({
      type: 'dealer',
      data: [
        {
          name: '桥水陕西总代',
          dealerCode: 'D203',
          parentDealerCode: 'HQ',
          phone: '13800138000',
          contact: '李四',
          brandIds: '3',
        },
      ],
    });
    expect(res.successCount).toBe(0);
    expect(res.failCount).toBe(1);
    expect(res.failList[0].mergedTo).toBe(11);
    expect(res.failList[0].reason).toContain('未自动合并');
    expect(repos.admins._rows).toHaveLength(0);
    expect(repos.userIdentities._rows).toHaveLength(0);
    expect(repos.persons._rows).toHaveLength(1);
  });

  it('dryRun 预览：不写经销商/人员/账号/身份，返回 dryRun 标记与空 id', async () => {
    const { svc, repos } = buildDealerService({
      dealers: baseDealers(),
    });
    const res: any = await svc.import({
      type: 'dealer',
      dryRun: true,
      data: [
        {
          name: '桥水陕西总代',
          dealerCode: 'D300',
          parentDealerCode: 'HQ',
          phone: '13800138000',
          contact: '张三',
          brandIds: '3',
        },
      ],
    });
    expect(res.dryRun).toBe(true);
    expect(res.successCount).toBe(1);
    expect(res.successList[0]).toMatchObject({
      personId: null,
      userId: null,
      identityId: null,
      mergedTo: null,
    });
    expect(repos.dealers._rows.some((d: any) => d.dealerCode === 'D300')).toBe(false);
    expect(repos.persons._rows).toHaveLength(0);
    expect(repos.admins._rows).toHaveLength(0);
    expect(repos.userIdentities._rows).toHaveLength(0);
  });
});

describe('美容师导入合并（importExperts）', () => {
  it('新增美容师：按门店回填、建 EXPERT 身份并调用 staffProvision', async () => {
    const { svc, repos, provisionCalls } = buildExpertService({
      dealers: [...baseDealers(), storeDealer()],
    });
    const res: any = await svc.importExperts({
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          salerCode: 'E001',
          storeName: '厦门XX店-S001',
          status: 1,
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(1);
    expect(res.createCount).toBe(1);
    expect(res.dryRun).toBe(false);
    const row = res.successList[0];
    expect(row.personId).toBeGreaterThan(0);
    expect(row.userId).toBeGreaterThan(0);
    expect(row.identityId).toBeGreaterThan(0);

    expect(repos.experts._rows).toHaveLength(1);
    expect(repos.experts._rows[0]).toMatchObject({
      salerCode: 'E001',
      dealerId: 10,
      storeId: 10,
      dealerName: '桥水陕西总代-D001',
      storeName: '厦门XX店-S001',
      area: '福建/厦门/思明',
      address: '某路1号',
      status: 1,
      personId: row.personId,
    });
    expect(repos.persons._rows).toHaveLength(1);
    expect(repos.admins._rows[0]).toMatchObject({
      username: '13800138000',
      mustChangePassword: 1,
      dealerId: 10,
    });
    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0]).toMatchObject({
      id: row.identityId,
      userId: row.userId,
      identityType: 'EXPERT',
      roleId: 7,
      dealerId: 10,
      sourceTable: 'user_expert',
      sourceId: repos.experts._rows[0].id,
      label: '美容师',
      status: 1,
    });
    expect(provisionCalls).toEqual(['13800138000']);
  });

  it('去掉专家↔美导互斥：手机号已是美导仍可导入美容师，共用人员/账号', async () => {
    const { svc, repos } = buildExpertService({
      dealers: [...baseDealers(), storeDealer()],
      guides: [
        {
          id: 1,
          guideCode: 'G001',
          name: '王五',
          phone: '13800138000',
          dealerId: 1,
          brandId: 3,
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    const res: any = await svc.importExperts({
      list: [
        {
          rowNo: 2,
          name: '王五',
          phone: '13800138000',
          salerCode: 'E002',
          storeName: '厦门XX店-S001',
          status: 1,
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(1);
    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0].identityType).toBe('EXPERT');
  });

  it('按 salerCode upsert：更新白名单字段并保留 adminUserId/personId 等', async () => {
    const { svc, repos } = buildExpertService({
      dealers: [...baseDealers(), storeDealer()],
      persons: [
        { id: 8, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      personIdentities: [
        {
          id: 1,
          personId: 8,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 77,
          isShared: 0,
        },
      ],
      admins: [
        {
          id: 77,
          username: 'boss77',
          phone: '13800138000',
          personId: 8,
          status: 1,
          isDeleted: 0,
        },
      ],
      experts: [
        {
          id: 5,
          salerCode: 'E001',
          name: '张三',
          phone: '13800138000',
          dealerId: 1,
          dealerName: '总部',
          storeId: null,
          storeName: '',
          status: 1,
          isDeleted: 0,
          adminUserId: 77,
          personId: 8,
          points: 100,
        },
      ],
    });
    const res: any = await svc.importExperts({
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          salerCode: 'E001',
          storeName: '厦门XX店-S001',
          status: 0,
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(1);
    expect(res.updateCount).toBe(1);
    expect(res.createCount).toBe(0);
    expect(res.successList[0].action).toBe('update');
    expect(repos.experts._rows).toHaveLength(1);
    expect(repos.experts._rows[0]).toMatchObject({
      id: 5,
      salerCode: 'E001',
      dealerId: 10,
      storeId: 10,
      status: 0,
      adminUserId: 77,
      personId: 8,
      points: 100,
    });
    expect(repos.admins._rows).toHaveLength(1);
    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0]).toMatchObject({
      userId: 77,
      identityType: 'EXPERT',
      sourceId: 5,
    });
  });

  it('按 salerCode upsert：在职美容师导入改门店被拒绝（沿用 #113 门店不可变）', async () => {
    const { svc, repos } = buildExpertService({
      dealers: [
        ...baseDealers(),
        storeDealer(),
        {
          id: 11,
          name: '美雅',
          dealerCode: 'S002',
          level: 2,
          isStore: 1,
          parentId: 2,
          province: '福建',
          city: '福州',
          district: '鼓楼',
          address: '美雅地址',
          brandIds: '3',
          isDeleted: 0,
        },
      ],
      experts: [
        {
          id: 5,
          salerCode: 'E001',
          name: '张三',
          phone: '13800138000',
          dealerId: 10,
          dealerName: '桥水陕西总代-D001',
          storeId: 10,
          storeName: '厦门XX店-S001',
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    const res: any = await svc.importExperts({
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          salerCode: 'E001',
          storeName: '美雅-S002',
          status: 1,
        },
      ],
    });
    expect(res.successCount).toBe(0);
    expect(res.failCount).toBe(1);
    expect(res.failList[0].reason).toContain('在职美容师不能调整门店');
    expect(repos.experts._rows[0]).toMatchObject({
      id: 5,
      dealerId: 10,
      storeId: 10,
      storeName: '厦门XX店-S001',
    });
  });

  it('手机号已绑定其他美容师（不同编号）→ failList 冲突', async () => {
    const { svc, repos } = buildExpertService({
      dealers: [...baseDealers(), storeDealer()],
      experts: [
        {
          id: 5,
          salerCode: 'E001',
          name: '张三',
          phone: '13800138000',
          dealerId: 10,
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    const res: any = await svc.importExperts({
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          salerCode: 'E999',
          storeName: '厦门XX店-S001',
          status: 1,
        },
      ],
    });
    expect(res.successCount).toBe(0);
    expect(res.failCount).toBe(1);
    expect(res.failList[0].reason).toContain('该手机号已绑定其他美容师');
    expect(repos.experts._rows).toHaveLength(1);
  });

  it('人员冲突（同号异名）→ failList 带 mergedTo 冲突字段，不写档案/账号/身份', async () => {
    const { svc, repos, provisionCalls } = buildExpertService({
      dealers: [...baseDealers(), storeDealer()],
      persons: [
        { id: 11, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      personIdentities: [
        {
          id: 1,
          personId: 11,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 0,
        },
      ],
    });
    const res: any = await svc.importExperts({
      list: [
        {
          rowNo: 2,
          name: '李四',
          phone: '13800138000',
          salerCode: 'E010',
          storeName: '厦门XX店-S001',
          status: 1,
        },
      ],
    });
    expect(res.successCount).toBe(0);
    expect(res.failCount).toBe(1);
    expect(res.failList[0]).toMatchObject({
      row: 2,
      mergedTo: 11,
      personId: null,
      userId: null,
      identityId: null,
    });
    expect(res.failList[0].reason).toContain('未自动合并');
    expect(repos.experts._rows).toHaveLength(0);
    expect(repos.admins._rows).toHaveLength(0);
    expect(repos.userIdentities._rows).toHaveLength(0);
    expect(provisionCalls).toEqual([]);
  });

  it('dryRun 预览：不写档案/人员/账号/身份，不调用 staffProvision', async () => {
    const { svc, repos, provisionCalls } = buildExpertService({
      dealers: [...baseDealers(), storeDealer()],
    });
    const res: any = await svc.importExperts({
      dryRun: true,
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          salerCode: 'E001',
          storeName: '厦门XX店-S001',
          status: 1,
        },
      ],
    });
    expect(res.dryRun).toBe(true);
    expect(res.successCount).toBe(1);
    expect(res.successList[0]).toMatchObject({
      action: 'create',
      salerCode: 'E001',
      personId: null,
      userId: null,
      identityId: null,
      mergedTo: null,
    });
    expect(repos.experts._rows).toHaveLength(0);
    expect(repos.persons._rows).toHaveLength(0);
    expect(repos.admins._rows).toHaveLength(0);
    expect(repos.userIdentities._rows).toHaveLength(0);
    expect(provisionCalls).toEqual([]);
  });
});

describe('美导导入合并（importGuides）', () => {
  const brands = () => [
    { id: 3, name: '品牌B', status: 1, isDeleted: 0 },
    { id: 4, name: '品牌C', status: 1, isDeleted: 0 },
  ];

  it('新增美导：挂总部+品牌、建 GUIDE 身份并调用 staffProvision', async () => {
    const { svc, repos, provisionCalls } = buildGuideService({
      dealers: baseDealers(),
      brands: brands(),
    });
    const res: any = await svc.importGuides({
      brandId: 3,
      list: [
        {
          rowNo: 2,
          name: '王五',
          phone: '+86 138 0013 8000',
          guideCode: 'G001',
          status: 1,
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(1);
    expect(res.updatedCount).toBe(0);
    expect(res.dryRun).toBe(false);
    const row = res.successList[0];
    expect(row.personId).toBeGreaterThan(0);
    expect(row.userId).toBeGreaterThan(0);
    expect(row.identityId).toBeGreaterThan(0);
    expect(repos.guides._rows).toHaveLength(1);
    expect(repos.guides._rows[0]).toMatchObject({
      guideCode: 'G001',
      name: '王五',
      phone: '13800138000',
      dealerId: 1,
      dealerName: '总部',
      brandId: 3,
      brandName: '品牌B',
      personId: row.personId,
    });
    expect(repos.admins._rows[0]).toMatchObject({
      username: '13800138000',
      mustChangePassword: 1,
      dealerId: 1,
    });
    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0]).toMatchObject({
      id: row.identityId,
      userId: row.userId,
      identityType: 'GUIDE',
      roleId: 8,
      dealerId: 1,
      brandId: 3,
      sourceTable: 'user_guide',
      sourceId: repos.guides._rows[0].id,
      label: '美导',
      status: 1,
    });
    expect(provisionCalls).toEqual(['13800138000']);
  });

  it('按 guideCode upsert：更新白名单字段（name/phone/dealerId/brandId/status）并保留 adminUserId/personId', async () => {
    const { svc, repos } = buildGuideService({
      dealers: baseDealers(),
      brands: brands(),
      persons: [
        { id: 8, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      ],
      personIdentities: [
        {
          id: 1,
          personId: 8,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 66,
          isShared: 0,
        },
      ],
      admins: [
        {
          id: 66,
          username: 'boss66',
          phone: '13800138000',
          personId: 8,
          status: 1,
          isDeleted: 0,
        },
      ],
      guides: [
        {
          id: 3,
          guideCode: 'G001',
          name: '张三',
          phone: '13800138000',
          dealerId: 1,
          dealerName: '总部',
          brandId: 3,
          brandName: '品牌B',
          status: 1,
          isDeleted: 0,
          adminUserId: 66,
          personId: 8,
          createType: '导入',
          createBy: 'x',
        },
      ],
    });
    const res: any = await svc.importGuides({
      brandId: 4,
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          guideCode: 'G001',
          status: 0,
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(0);
    expect(res.updatedCount).toBe(1);
    expect(res.totalSuccess).toBe(1);
    expect(res.successList[0].action).toBe('update');
    expect(repos.guides._rows).toHaveLength(1);
    expect(repos.guides._rows[0]).toMatchObject({
      id: 3,
      brandId: 4,
      brandName: '品牌C',
      status: 0,
      adminUserId: 66,
      personId: 8,
      createType: '导入',
      createBy: 'x',
    });
    expect(repos.admins._rows).toHaveLength(1);
    expect(repos.userIdentities._rows).toHaveLength(1);
    expect(repos.userIdentities._rows[0]).toMatchObject({
      userId: 66,
      identityType: 'GUIDE',
      sourceId: 3,
      brandId: 4,
      roleId: 8,
    });
  });

  it('去掉美导↔美容师互斥：同一手机号可同时导入美导（与美容师共用人员/账号/两条身份）', async () => {
    const { svc, repos } = buildGuideService({
      dealers: [...baseDealers(), storeDealer()],
      brands: brands(),
    });
    // 先通过美容师导入创建人员/账号
    const expertSvc = buildExpertService({
      dealers: [...baseDealers(), storeDealer()],
    });
    // 为共用同一组假仓库，这里直接预置美容师导入产生的人员/账号/身份，模拟跨身份场景
    repos.persons._rows.push({
      id: 20,
      name: '王五',
      phone: '13800138000',
      phoneKind: 'personal',
      status: 1,
    });
    repos.personIdentities._rows.push({
      id: 1,
      personId: 20,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'user_expert',
      sourceId: 9,
      isShared: 0,
    });
    repos.experts._rows.push({
      id: 9,
      salerCode: 'E009',
      name: '王五',
      phone: '13800138000',
      dealerId: 10,
      status: 1,
      isDeleted: 0,
      personId: 20,
    });
    repos.admins._rows.push({
      id: 60,
      username: '13800138000',
      phone: '13800138000',
      personId: 20,
      status: 1,
      isDeleted: 0,
      dealerId: 10,
    });
    repos.userIdentities._rows.push({
      id: 400,
      userId: 60,
      identityType: 'EXPERT',
      roleId: 7,
      dealerId: 10,
      brandId: 0,
      sourceTable: 'user_expert',
      sourceId: 9,
      label: '美容师',
      status: 1,
      sort: 0,
    });
    void expertSvc;

    const res: any = await svc.importGuides({
      brandId: 3,
      list: [
        {
          rowNo: 2,
          name: '王五',
          phone: '13800138000',
          guideCode: 'G010',
          status: 1,
        },
      ],
    });
    expect(res.failCount).toBe(0);
    expect(res.successCount).toBe(1);
    expect(res.successList[0].personId).toBe(20);
    expect(res.successList[0].userId).toBe(60);
    expect(repos.persons._rows).toHaveLength(1);
    expect(repos.admins._rows).toHaveLength(1);
    expect(
      repos.userIdentities._rows.map((i: any) => i.identityType).sort()
    ).toEqual(['EXPERT', 'GUIDE']);
    expect(repos.userIdentities._rows.every((i: any) => i.status === 1)).toBe(true);
  });

  it('按编号未匹配且手机号已被绑定为美导 → failList 冲突', async () => {
    const { svc, repos } = buildGuideService({
      dealers: baseDealers(),
      brands: brands(),
      guides: [
        {
          id: 3,
          guideCode: 'G001',
          name: '张三',
          phone: '13800138000',
          dealerId: 1,
          brandId: 3,
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    const res: any = await svc.importGuides({
      brandId: 4,
      list: [
        {
          rowNo: 2,
          name: '张三',
          phone: '13800138000',
          guideCode: 'G999',
          status: 1,
        },
      ],
    });
    expect(res.successCount).toBe(0);
    expect(res.updatedCount).toBe(0);
    expect(res.failCount).toBe(1);
    expect(res.failList[0].reason).toContain('已被绑定为美导');
    expect(repos.guides._rows).toHaveLength(1);
  });

  it('dryRun 预览：不写档案/人员/账号/身份，不调用 staffProvision', async () => {
    const { svc, repos, provisionCalls } = buildGuideService({
      dealers: baseDealers(),
      brands: brands(),
    });
    const res: any = await svc.importGuides({
      brandId: 3,
      dryRun: true,
      list: [
        {
          rowNo: 2,
          name: '王五',
          phone: '13800138000',
          guideCode: 'G001',
          status: 1,
        },
      ],
    });
    expect(res.dryRun).toBe(true);
    expect(res.successCount).toBe(1);
    expect(res.successList[0]).toMatchObject({
      action: 'create',
      guideCode: 'G001',
      personId: null,
      userId: null,
      identityId: null,
      mergedTo: null,
    });
    expect(repos.guides._rows).toHaveLength(0);
    expect(repos.persons._rows).toHaveLength(0);
    expect(repos.admins._rows).toHaveLength(0);
    expect(repos.userIdentities._rows).toHaveLength(0);
    expect(provisionCalls).toEqual([]);
  });
});

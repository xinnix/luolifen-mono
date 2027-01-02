import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import * as md5 from 'md5';
import { CoolCommException } from '@cool-midway/core';
import { StaffScopeService } from '../src/modules/staff/service/scope';
import { StaffIdentityService } from '../src/modules/staff/service/identity';
import { StaffTicketService } from '../src/modules/staff/service/ticket';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { STAFF_TICKET_KEY_SUFFIX } from '../src/modules/mall/open_mall_contract';
import { createFakeRepo } from './person_test_helpers';

/**
 * 统一身份 P1（员工端）：
 * - StaffScopeService.resolveByIdentity 按身份类型/归属/角色/品牌解析，缓存按 identityId 隔离；
 * - StaffIdentityService 合并 base_user_identity 与 legacy staff 行，canSelectIdentity 校验归属；
 * - StaffTicketService.issue({ identityId }) 按身份签票并签发带 identityId 的 staffSession；
 * - 员工登录响应带 identities / identityId / mustChangePassword，单身份自动选中；
 * - changePassword 校验旧密码与强度并写回 mustChangePassword=0。
 */

const buildScopeService = (data: {
  staffs?: any[];
  admins?: any[];
  dealers?: any[];
  roles?: any[];
  userRoles?: any[];
  guides?: any[];
  experts?: any[];
  identities?: any[];
}) => {
  const svc = new StaffScopeService();
  (svc as any).staffEntity = createFakeRepo(data.staffs ?? []);
  (svc as any).sysUserEntity = createFakeRepo(data.admins ?? []);
  (svc as any).dealerEntity = createFakeRepo(data.dealers ?? []);
  (svc as any).sysRoleEntity = createFakeRepo(data.roles ?? []);
  (svc as any).sysUserRoleEntity = createFakeRepo(data.userRoles ?? []);
  (svc as any).guideEntity = createFakeRepo(data.guides ?? []);
  (svc as any).expertEntity = createFakeRepo(data.experts ?? []);
  (svc as any).userIdentityEntity = createFakeRepo(data.identities ?? []);
  return svc;
};

const baseScopeData = () => ({
  staffs: [{ id: 501, adminId: 3001, status: 1, isDeleted: 0, phone: '13800000000' }],
  admins: [
    {
      id: 3001,
      username: 'zhang',
      name: '张美导',
      dealerId: 10,
      status: 1,
      isDeleted: 0,
    },
  ],
  dealers: [
    { id: 1, name: '总部', level: 0, parentId: null, isStore: 0, status: 1, brandIds: [] },
    { id: 10, name: '雁塔门店', level: 2, parentId: 1, isStore: 1, status: 1, brandIds: ['1', '2'] },
  ],
  roles: [
    { id: 21, name: 'guideRole', label: '美导' },
    { id: 22, name: 'expertRole', label: '美容师' },
  ],
  userRoles: [{ userId: 3001, roleId: 21 }],
});

describe('StaffScopeService.resolveByIdentity', () => {
  it('GUIDE 身份：SELF_GUID + guideId=sourceId + 身份归属/品牌/角色优先', async () => {
    const svc = buildScopeService({
      ...baseScopeData(),
      identities: [
        {
          id: 11,
          userId: 3001,
          identityType: 'GUIDE',
          roleId: 21,
          dealerId: 10,
          brandId: 2,
          sourceId: 88,
          label: '美导',
          status: 1,
        },
      ],
    });
    const scope = await svc.resolveByIdentity(501, 11);
    expect(scope).toMatchObject({
      scopeType: 'SELF_GUID',
      adminId: 3001,
      staffUserId: 501,
      dealerId: 10,
      dealerName: '雁塔门店',
      dealerPath: [1, 10],
      brandIds: [2],
      roles: ['美导'],
      guideId: 88,
      expertId: undefined,
      identityId: 11,
      identityType: 'GUIDE',
      name: '张美导',
      phone: '13800000000',
    });
  });

  it('EXPERT 身份：SELF_EXPERT + expertId=sourceId；同人两个身份互不串缓存', async () => {
    const svc = buildScopeService({
      ...baseScopeData(),
      identities: [
        {
          id: 11,
          userId: 3001,
          identityType: 'GUIDE',
          roleId: 21,
          dealerId: 10,
          brandId: 0,
          sourceId: 88,
          status: 1,
        },
        {
          id: 12,
          userId: 3001,
          identityType: 'EXPERT',
          roleId: 22,
          dealerId: 1,
          brandId: 0,
          sourceId: 99,
          status: 1,
        },
      ],
    });
    const guide = await svc.resolveByIdentity(501, 11);
    const expert = await svc.resolveByIdentity(501, 12);
    expect(guide?.scopeType).toBe('SELF_GUID');
    expect(guide?.guideId).toBe(88);
    expect(guide?.expertId).toBeUndefined();
    expect(expert?.scopeType).toBe('SELF_EXPERT');
    expect(expert?.expertId).toBe(99);
    expect(expert?.guideId).toBeUndefined();
    expect(expert?.dealerId).toBe(1);
    expect(expert?.dealerName).toBe('总部');
    // 品牌回落经销商 brandIds
    expect(expert?.brandIds).toEqual([]);
    // 缓存按 identityId 隔离
    expect((svc as any).cache.has('501:11')).toBe(true);
    expect((svc as any).cache.has('501:12')).toBe(true);
    svc.clearCache(501);
    expect((svc as any).cache.has('501:11')).toBe(false);
  });

  it('HQ 身份 dealerId=0 回落管理员归属；DEALER/STORE 类型正确', async () => {
    const svc = buildScopeService({
      staffs: [
        { id: 501, adminId: 3001, status: 1, isDeleted: 0 },
        { id: 502, adminId: 3002, status: 1, isDeleted: 0 },
      ],
      admins: [
        { id: 3001, username: 'hq', name: '总部人', dealerId: 1, status: 1, isDeleted: 0 },
        { id: 3002, username: 'dealer', name: '经销商', dealerId: 10, status: 1, isDeleted: 0 },
      ],
      dealers: baseScopeData().dealers,
      roles: baseScopeData().roles,
      identities: [
        { id: 21, userId: 3001, identityType: 'HQ', roleId: 0, dealerId: 0, brandId: 0, status: 1 },
        { id: 22, userId: 3002, identityType: 'DEALER', roleId: 21, dealerId: 10, brandId: 0, status: 1 },
      ],
    });
    const hq = await svc.resolveByIdentity(501, 21);
    expect(hq?.scopeType).toBe('HQ');
    expect(hq?.dealerId).toBe(1);
    expect(hq?.roles).toEqual([]);
    const dealer = await svc.resolveByIdentity(502, 22);
    expect(dealer?.scopeType).toBe('DEALER');
    expect(dealer?.dealerId).toBe(10);
  });

  it('身份不属于该账号 / 已停用 / 经销商停用 / 非法 id 返回 null', async () => {
    const data = baseScopeData();
    const svc = buildScopeService({
      ...data,
      identities: [
        { id: 11, userId: 9999, identityType: 'GUIDE', roleId: 21, dealerId: 10, status: 1 },
        { id: 12, userId: 3001, identityType: 'GUIDE', roleId: 21, dealerId: 10, status: 0 },
        { id: 13, userId: 3001, identityType: 'STORE', roleId: 21, dealerId: 10, status: 1 },
      ],
    });
    await expect(svc.resolveByIdentity(501, 11)).resolves.toBeNull();
    await expect(svc.resolveByIdentity(501, 12)).resolves.toBeNull();
    await expect(svc.resolveByIdentity(501, 0)).resolves.toBeNull();
    // 停用经销商
    (svc as any).dealerEntity._rows[1].status = 0;
    await expect(svc.resolveByIdentity(501, 13)).resolves.toBeNull();
  });
});

const buildIdentitySvc = (opts: {
  staffRows: any[];
  adminRows: any[];
  identityRows?: any[];
  resolveMap?: Record<string, any>;
}) => {
  const svc = new StaffIdentityService();
  (svc as any).staffEntity = createFakeRepo(opts.staffRows);
  (svc as any).sysUserEntity = createFakeRepo(opts.adminRows);
  (svc as any).userIdentityEntity = createFakeRepo(opts.identityRows ?? []);
  (svc as any).staffScopeService = {
    resolveByIdentity: async (staffId: number, identityId: number) =>
      opts.resolveMap?.[`${staffId}:${identityId}`] ?? null,
    resolveByStaffUserId: async (staffId: number) =>
      opts.resolveMap?.[`staff:${staffId}`] ?? null,
  };
  return svc;
};

describe('StaffIdentityService 统一身份 P1', () => {
  const staffRows = [
    { id: 501, adminId: 3001, personId: 11, status: 1, isDeleted: 0, name: '张三' },
    { id: 502, adminId: 3002, personId: 11, status: 1, isDeleted: 0, name: '张三' },
  ];
  const adminRows = [
    { id: 3001, status: 1, isDeleted: 0 },
    { id: 3002, status: 1, isDeleted: 0 },
  ];
  const identityRows = [
    { id: 1, userId: 3001, identityType: 'GUIDE', roleId: 21, dealerId: 10, label: '美导', status: 1, sort: 1 },
    { id: 2, userId: 3001, identityType: 'EXPERT', roleId: 22, dealerId: 10, label: '', status: 1, sort: 2 },
    { id: 3, userId: 3001, identityType: 'GUIDE', roleId: 21, dealerId: 10, label: '停用', status: 0, sort: 3 },
  ];
  const scope = (over: any = {}) => ({
    scopeType: 'SELF_GUID',
    adminId: 3001,
    staffUserId: 501,
    dealerId: 10,
    dealerName: '雁塔门店',
    brandIds: [1],
    roles: ['美导'],
    name: '张三',
    phone: '138',
    ...over,
  });
  const resolveMap = {
    '501:1': scope({ scopeType: 'SELF_GUID', guideId: 88 }),
    '501:2': scope({ scopeType: 'SELF_EXPERT', expertId: 99 }),
    'staff:502': scope({ scopeType: 'STORE', adminId: 3002, dealerName: '另一店' }),
  };

  it('identity 行生成身份项（degenerate legacy 行不重复），isCurrent 按 identityId', async () => {
    const svc = buildIdentitySvc({ staffRows, adminRows, identityRows, resolveMap });
    const list = await svc.listByStaffUserId(501, 1);
    expect(list).toEqual([
      {
        staffId: 501,
        adminId: 3001,
        name: '张三',
        roleLabel: '美导',
        scopeType: 'SELF_GUID',
        orgName: '雁塔门店',
        isCurrent: true,
        identityId: 1,
        identityType: 'GUIDE',
        label: '美导',
      },
      {
        staffId: 501,
        adminId: 3001,
        name: '张三',
        roleLabel: '美容师',
        scopeType: 'SELF_EXPERT',
        orgName: '雁塔门店',
        isCurrent: false,
        identityId: 2,
        identityType: 'EXPERT',
        label: '美容师',
      },
      {
        staffId: 502,
        adminId: 3002,
        name: '张三',
        roleLabel: '门店店长',
        scopeType: 'STORE',
        orgName: '另一店',
        isCurrent: false,
        identityId: null,
        identityType: null,
        label: '门店店长',
      },
    ]);
  });

  it('canSelectIdentity 只允许本人启用身份', async () => {
    const svc = buildIdentitySvc({ staffRows, adminRows, identityRows, resolveMap });
    await expect(svc.canSelectIdentity(501, 1)).resolves.toBe(true);
    await expect(svc.canSelectIdentity(501, 2)).resolves.toBe(true);
    await expect(svc.canSelectIdentity(501, 3)).resolves.toBe(false);
    await expect(svc.canSelectIdentity(501, 999)).resolves.toBe(false);
    await expect(svc.canSelectIdentity(501, 0)).resolves.toBe(false);
  });
});

const buildTicketSvc = (opts: {
  ctxStaff?: any;
  identityMap?: Record<string, any>;
  allowedIdentityIds?: number[];
}) => {
  const tokenCalls: any[] = [];
  const warns: string[] = [];
  const svc = new StaffTicketService();
  (svc as any).ctx = { staff: opts.ctxStaff ?? { id: 501 } };
  (svc as any).logger = {
    warn: (m: string) => warns.push(String(m)),
    info: () => undefined,
    error: () => undefined,
  };
  (svc as any).staffScopeService = {
    resolveByStaffUserId: async () => null,
    resolveByIdentity: async (staffId: number, identityId: number) =>
      opts.identityMap?.[`${staffId}:${identityId}`] ?? null,
  };
  (svc as any).staffIdentityService = {
    canSwitchTo: async () => false,
    canSelectIdentity: async (_cur: number, id: number) =>
      (opts.allowedIdentityIds || []).includes(id),
  };
  (svc as any).staffLoginService = {
    token: async (info: any) => {
      tokenCalls.push(info);
      return {
        expire: 100,
        token: `staff-token-${info.id}-${info.identityId ?? 'none'}`,
        refreshExpire: 200,
        refreshToken: `staff-refresh-${info.id}-${info.identityId ?? 'none'}`,
      };
    },
  };
  (svc as any).credentialEntity = {
    find: async () => [
      { appId: 'app', appSecret: 'secret', brandIds: ['*'], scopes: ['staff:ticket'] },
    ],
  };
  (svc as any).brandConfEntity = {
    findOneBy: async () => ({ mallBaseUrl: 'https://mall.example.com' }),
  };
  (svc as any).brandEntity = {
    findOneBy: async () => ({ id: 1, name: '测试品牌' }),
  };
  (svc as any).staffStaffEntity = { findOneBy: async () => null };
  (svc as any).issuerCache = null;
  return { svc, tokenCalls, warns };
};

const guideScope = (over: any = {}) => ({
  scopeType: 'SELF_GUID',
  adminId: 3001,
  staffUserId: 501,
  dealerId: 10,
  dealerName: '雁塔门店',
  isStore: true,
  dealerPath: [1, 10],
  brandIds: [1],
  roles: ['美导'],
  guideId: 88,
  expertId: undefined,
  name: '张三',
  phone: '138',
  identityId: 1,
  identityType: 'GUIDE',
  ...over,
});

describe('StaffTicketService /issue 按 identityId 选身份', () => {
  it('传 identityId：按该身份解析并签票，附带带 identityId 的 staffSession', async () => {
    const { svc, tokenCalls } = buildTicketSvc({
      ctxStaff: { id: 501 },
      identityMap: { '501:1': guideScope() },
      allowedIdentityIds: [1],
    });
    const result = await svc.issue({ identityId: 1 });
    const payload: any = jwt.verify(result.ticket, 'secret|' + STAFF_TICKET_KEY_SUFFIX);
    expect(payload.staff.extId).toBe(501);
    expect(payload.identities).toEqual([{ type: 'guide', extId: 88 }]);
    expect(payload.scope).toBe('SELF');
    expect(tokenCalls).toEqual([{ id: 501, identityId: 1 }]);
    expect(result.staffSession?.token).toBe('staff-token-501-1');
  });

  it('EXPERT 身份票载荷只带 expert 身份', async () => {
    const { svc } = buildTicketSvc({
      ctxStaff: { id: 501 },
      identityMap: {
        '501:2': guideScope({
          scopeType: 'SELF_EXPERT',
          guideId: undefined,
          expertId: 99,
          identityId: 2,
          identityType: 'EXPERT',
        }),
      },
      allowedIdentityIds: [2],
    });
    const result = await svc.issue({ identityId: 2 });
    const payload: any = jwt.verify(result.ticket, 'secret|' + STAFF_TICKET_KEY_SUFFIX);
    expect(payload.identities).toEqual([{ type: 'expert', extId: 99 }]);
    expect(payload.scope).toBe('SELF');
  });

  it('当前 token 已带 identityId 且不传参：按当前身份解析，不返回 staffSession', async () => {
    const { svc, tokenCalls } = buildTicketSvc({
      ctxStaff: { id: 501, identityId: 1 },
      identityMap: { '501:1': guideScope() },
    });
    const result = await svc.issue();
    const payload: any = jwt.verify(result.ticket, 'secret|' + STAFF_TICKET_KEY_SUFFIX);
    expect(payload.identities).toEqual([{ type: 'guide', extId: 88 }]);
    expect(result.staffSession).toBeUndefined();
    expect(tokenCalls).toEqual([]);
  });

  it('非本人/停用身份 403；非法 identityId 400', async () => {
    const { svc, warns } = buildTicketSvc({
      ctxStaff: { id: 501 },
      identityMap: {},
      allowedIdentityIds: [],
    });
    await expect(svc.issue({ identityId: 999 })).rejects.toMatchObject({
      message: '不能切换到非本人身份',
      statusCode: 403,
    });
    expect(warns.some(w => w.includes('IDENTITY_FORBIDDEN'))).toBe(true);
    await expect(svc.issue({ identityId: 0 })).rejects.toMatchObject({
      message: '身份参数不合法',
      statusCode: 400,
    });
    await expect(svc.issue({ identityId: 'abc' as any })).rejects.toBeInstanceOf(
      CoolCommException
    );
  });
});

function attachQueryBuilder(adminRepo: any) {
  adminRepo.createQueryBuilder = () => {
    let username = '';
    const builder: any = {
      where: (_sql: string, params: any) => {
        username = params?.username;
        return builder;
      },
      andWhere: () => builder,
      getOne: async () => {
        const row = adminRepo._rows.find(
          r => String(r.username) === String(username) && Number(r.isDeleted) === 0
        );
        return row ? { ...row } : null;
      },
    };
    return builder;
  };
}

const buildLoginSvc = (opts: {
  adminRows: any[];
  staffRows: any[];
  identities?: any[];
}) => {
  const adminRepo = createFakeRepo(opts.adminRows);
  attachQueryBuilder(adminRepo);
  const staffRepo = createFakeRepo(opts.staffRows);
  const tokenCalls: any[] = [];
  const svc = new StaffLoginService();
  (svc as any).baseSysUserEntity = adminRepo;
  (svc as any).staffStaffEntity = staffRepo;
  (svc as any).basePersonService = undefined;
  (svc as any).staffQywxService = { bindStaff: async () => undefined };
  (svc as any).logger = { warn: () => undefined, info: () => undefined, error: () => undefined };
  (svc as any).staffIdentityService = {
    listByStaffUserId: async () => opts.identities ?? [],
  };
  (svc as any).token = async (info: any) => {
    tokenCalls.push(info);
    return { token: 'staff-token', refreshToken: 'refresh-token', expire: 100, refreshExpire: 200 };
  };
  return { svc, adminRepo, staffRepo, tokenCalls };
};

describe('员工端登录与强制改密（P1）', () => {
  const oldPass = '123456';
  const hashed = md5(oldPass);
  const admin = (over: any = {}) => ({
    id: 10,
    username: 'zhangsan',
    password: hashed,
    passwordV: 1,
    mustChangePassword: 0,
    phone: '13800000000',
    name: '张三',
    status: 1,
    isDeleted: 0,
    ...over,
  });
  const staff = { id: 3, adminId: 10, status: 1, isDeleted: 0, phone: '13800000000' };

  it('accountLogin：多身份不自动选中，返回 identities/mustChangePassword', async () => {
    const identities = [
      { staffId: 3, adminId: 10, identityId: 1, identityType: 'GUIDE', label: '美导', isCurrent: false },
      { staffId: 3, adminId: 10, identityId: 2, identityType: 'EXPERT', label: '美容师', isCurrent: false },
    ];
    const { svc, tokenCalls } = buildLoginSvc({
      adminRows: [admin({ mustChangePassword: 1 })],
      staffRows: [staff],
      identities,
    });
    const res: any = await svc.accountLogin({ username: 'zhangsan', password: oldPass });
    expect(res.identities).toEqual(identities);
    expect(res.identityId).toBeNull();
    expect(res.mustChangePassword).toBe(true);
    expect(tokenCalls).toEqual([{ id: 3 }]);
  });

  it('accountLogin：单身份自动带入 token', async () => {
    const identities = [
      { staffId: 3, adminId: 10, identityId: 7, identityType: 'STORE', label: '门店店长', isCurrent: false },
    ];
    const { svc, tokenCalls } = buildLoginSvc({
      adminRows: [admin()],
      staffRows: [staff],
      identities,
    });
    const res: any = await svc.accountLogin({ username: 'zhangsan', password: oldPass });
    expect(res.identityId).toBe(7);
    expect(res.mustChangePassword).toBe(false);
    expect(tokenCalls).toEqual([{ id: 3, identityId: 7 }]);
  });

  it('accountLogin：legacy 身份列表为空时保持不传 identityId', async () => {
    const { svc, tokenCalls } = buildLoginSvc({
      adminRows: [admin()],
      staffRows: [staff],
      identities: [],
    });
    const res: any = await svc.accountLogin({ username: 'zhangsan', password: oldPass });
    expect(res.identities).toEqual([]);
    expect(res.identityId).toBeNull();
    expect(tokenCalls).toEqual([{ id: 3 }]);
  });

  it('changePassword：校验旧密码/强度/相同密码，成功后写新密码+passwordV+1+mustChangePassword=0', async () => {
    const { svc, adminRepo } = buildLoginSvc({
      adminRows: [admin({ mustChangePassword: 1 })],
      staffRows: [staff],
    });
    (svc as any).ctx = { staff: { id: 3 } };
    await expect(
      svc.changePassword({ oldPassword: 'wrong', newPassword: 'Abcd1234' })
    ).rejects.toThrow('原密码错误');
    await expect(
      svc.changePassword({ oldPassword: oldPass, newPassword: '12345678' })
    ).rejects.toThrow();
    await expect(
      svc.changePassword({ oldPassword: oldPass, newPassword: oldPass })
    ).rejects.toThrow();
    const res = await svc.changePassword({ oldPassword: oldPass, newPassword: 'Abcd1234' });
    expect(res).toEqual({ mustChangePassword: false });
    const row = adminRepo._rows.find((r: any) => r.id === 10);
    expect(row.password).toBe(md5('Abcd1234'));
    expect(row.passwordV).toBe(2);
    expect(row.mustChangePassword).toBe(0);
  });

  it('changePassword：未登录 401，关联账号不存在报错', async () => {
    const { svc } = buildLoginSvc({
      adminRows: [admin()],
      staffRows: [staff],
    });
    (svc as any).ctx = {};
    await expect(
      svc.changePassword({ oldPassword: oldPass, newPassword: 'Abcd1234' })
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});

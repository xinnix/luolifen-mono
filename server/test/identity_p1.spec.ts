import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import * as md5 from 'md5';
import { CoolCommException } from '@cool-midway/core';
import { BaseIdentityService } from '../src/modules/base/service/identity';
import { BaseSysLoginService } from '../src/modules/base/service/sys/login';
import { BaseSysUserService } from '../src/modules/base/service/sys/user';
import { BaseAuthorityMiddleware } from '../src/modules/base/middleware/authority';
import { createFakeRepo } from './person_test_helpers';

/**
 * 统一身份 P1（后台）单测：
 * - 登录返回 identities / mustChangePassword / legacy 兜底；
 * - 单身份自动选中、多身份待选 token；
 * - select 换票旧票失效、跨人/停用身份拒绝；
 * - per-identity 权限与 legacy union 权限；
 * - 强改密/待选身份业务码与放行白名单；
 * - 改密 passwordV+1 踢旧 token、强度校验；
 * - comm/person 当前身份投影。
 */

const JWT_SECRET = 'test-admin-secret';
const TOKEN_CFG = { expire: 7200, refreshExpire: 3600 * 24 };

const createFakeCache = () => {
  const map = new Map<string, any>();
  return {
    _map: map,
    get: async (k: string) => map.get(k),
    set: async (k: string, v: any) => {
      map.set(k, v);
    },
    del: async (k: string) => {
      map.delete(k);
    },
  };
};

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

const buildEnv = (opts: {
  users?: any[];
  identities?: any[];
  dealers?: any[];
  brands?: any[];
  roles?: any[];
  userRoles?: Record<number, number[]>;
  permsByRole?: Record<number, string[]>;
} = {}) => {
  const cache = createFakeCache();
  const userRepo = createFakeRepo(opts.users ?? []);
  attachQueryBuilder(userRepo);
  const identityRepo = createFakeRepo(opts.identities ?? []);
  const dealerRepo = createFakeRepo(opts.dealers ?? []);
  const brandRepo = createFakeRepo(opts.brands ?? []);
  const roleRepo = createFakeRepo(opts.roles ?? []);
  const menus: string[] = [];
  const baseSysMenuService = {
    getPerms: async (roleIds: number[]) => {
      const out: string[] = [];
      for (const rid of roleIds || []) {
        out.push(...(opts.permsByRole?.[rid] || []));
      }
      menus.push(...out);
      return out;
    },
  };
  const baseSysDepartmentService = {
    getByRoleIds: async () => [],
  };
  const identityService = new BaseIdentityService();
  (identityService as any).userIdentityEntity = identityRepo;
  (identityService as any).baseSysUserEntity = userRepo;
  (identityService as any).baseSysRoleEntity = roleRepo;
  (identityService as any).dealerDealerEntity = dealerRepo;
  (identityService as any).brandBrandEntity = brandRepo;
  (identityService as any).midwayCache = cache;
  (identityService as any).baseSysMenuService = baseSysMenuService;
  (identityService as any).baseSysDepartmentService = baseSysDepartmentService;

  const roleService = {
    getByUser: async (userId: number) => opts.userRoles?.[userId] || [],
  };
  const loginService = new BaseSysLoginService();
  (loginService as any).midwayCache = cache;
  (loginService as any).baseSysUserEntity = userRepo;
  (loginService as any).baseSysRoleService = roleService;
  (loginService as any).baseSysMenuService = baseSysMenuService;
  (loginService as any).baseSysDepartmentService = baseSysDepartmentService;
  (loginService as any).baseIdentityService = identityService;
  (loginService as any).coolConfig = {
    jwt: { sso: false, secret: JWT_SECRET, token: TOKEN_CFG },
  };
  (loginService as any).ctx = { admin: null };

  const login = async (username: string, password: string) => {
    await cache.set('verify:img:c1', 'abcd');
    return loginService.login({
      username,
      password,
      captchaId: 'c1',
      verifyCode: 'abcd',
    } as any);
  };

  return {
    cache,
    userRepo,
    identityRepo,
    dealerRepo,
    brandRepo,
    roleRepo,
    identityService,
    loginService,
    menus,
    login,
  };
};

const buildAuthority = (env: ReturnType<typeof buildEnv>) => {
  const mw = new BaseAuthorityMiddleware();
  (mw as any).prefix = '';
  (mw as any).jwtConfig = {
    jwt: { sso: false, secret: JWT_SECRET, token: TOKEN_CFG },
  };
  (mw as any).midwayCache = env.cache;
  (mw as any).coolUrlTagData = { byKey: () => [] };
  (mw as any).ignoreUrls = [];
  (mw as any).baseIdentityService = env.identityService;
  (mw as any).utils = { matchUrl: () => false };
  return mw.resolve();
};

const callAuthority = async (
  env: ReturnType<typeof buildEnv>,
  url: string,
  token: string
) => {
  const middleware = buildAuthority(env);
  const ctx: any = {
    url,
    status: 404,
    body: undefined,
    headers: { Authorization: token },
    get(name: string) {
      return name === 'Authorization' ? this.headers.Authorization : '';
    },
  };
  let nextCalled = false;
  const next = async () => {
    nextCalled = true;
  };
  let error: any = null;
  try {
    await middleware(ctx, next);
  } catch (e) {
    error = e;
  }
  return { ctx, nextCalled, error };
};

describe('统一身份 P1：后台登录', () => {
  it('legacy 账号（无 identity 行）：保持 union 权限与旧 token 载荷', async () => {
    const env = buildEnv({
      users: [
        {
          id: 1,
          username: 'legacy',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 0,
          passwordV: 1,
          dealerId: 10,
          name: '老账号',
        },
      ],
      userRoles: { 1: [5] },
      permsByRole: { 5: ['dealer:dealer:page'] },
    });
    const res: any = await env.login('legacy', 'oldpass');
    expect(res.legacy).toBe(true);
    expect(res.identities).toEqual([]);
    expect(res.identity).toBeNull();
    expect(res.mustChangePassword).toBe(false);
    const payload: any = jwt.verify(res.token, JWT_SECRET);
    expect(payload.identityScoped).toBeUndefined();
    expect(payload.identityId).toBeUndefined();
    expect(payload.roleIds).toEqual([5]);
    expect(env.cache._map.get('admin:perms:1')).toEqual(['dealer:dealer:page']);
    expect(env.cache._map.get('admin:mustChangePassword:1')).toBe('0');
  });

  it('单身份：自动选中写入 token，并写 per-identity 权限缓存', async () => {
    const env = buildEnv({
      users: [
        {
          id: 20,
          username: 'store_admin',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 1,
          passwordV: 1,
          dealerId: 10,
          phone: '13800138000',
          name: '店长甲',
        },
      ],
      identities: [
        {
          id: 101,
          userId: 20,
          identityType: 'STORE',
          roleId: 7,
          dealerId: 10,
          brandId: 2,
          sourceTable: 'dealer_dealer',
          sourceId: 10,
          label: '门店A·店长',
          status: 1,
          sort: 0,
        },
      ],
      dealers: [{ id: 10, name: '门店A' }],
      brands: [{ id: 2, name: '品牌B' }],
      roles: [{ id: 7, label: '店长', name: 'store_manager' }],
      permsByRole: { 7: ['dealer:dealer:page'] },
    });
    const res: any = await env.login('store_admin', 'oldpass');
    expect(res.legacy).toBe(false);
    expect(res.mustChangePassword).toBe(true);
    expect(res.identities).toEqual([
      {
        id: 101,
        identityType: 'STORE',
        label: '门店A·店长',
        dealerId: 10,
        dealerName: '门店A',
        brandId: 2,
        brandName: '品牌B',
        roleId: 7,
        roleName: '店长',
        isDefault: true,
      },
    ]);
    expect(res.identity.id).toBe(101);
    const payload: any = jwt.verify(res.token, JWT_SECRET);
    expect(payload.identityScoped).toBe(true);
    expect(payload.identityId).toBe(101);
    expect(payload.roleIds).toEqual([7]);
    expect(env.cache._map.get('admin:perms:20:101')).toEqual([
      'dealer:dealer:page',
    ]);
    expect(env.cache._map.get('admin:mustChangePassword:20')).toBe('1');
  });

  it('多身份：token identityId=null 待选，登录返回全部启用身份', async () => {
    const env = buildEnv({
      users: [
        {
          id: 30,
          username: 'multi',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 0,
          passwordV: 1,
          dealerId: 10,
          name: '多身份',
        },
      ],
      identities: [
        {
          id: 201,
          userId: 30,
          identityType: 'DEALER',
          roleId: 6,
          dealerId: 10,
          brandId: 1,
          label: '经销商A·管理员',
          status: 1,
          sort: 0,
        },
        {
          id: 202,
          userId: 30,
          identityType: 'STORE',
          roleId: 7,
          dealerId: 11,
          brandId: 2,
          label: '门店B·店长',
          status: 1,
          sort: 1,
        },
        {
          id: 203,
          userId: 30,
          identityType: 'EXPERT',
          roleId: null,
          dealerId: 11,
          brandId: 0,
          label: '美容师',
          status: 0,
          sort: 2,
        },
      ],
      dealers: [
        { id: 10, name: '经销商A' },
        { id: 11, name: '门店B' },
      ],
      brands: [
        { id: 1, name: '品牌A' },
        { id: 2, name: '品牌B' },
      ],
      roles: [
        { id: 6, label: '经销商管理员' },
        { id: 7, label: '店长' },
      ],
    });
    const res: any = await env.login('multi', 'oldpass');
    expect(res.identities).toHaveLength(2);
    expect(res.identity).toBeNull();
    expect(res.identities[0].isDefault).toBe(true);
    expect(res.identities[1].isDefault).toBe(false);
    const payload: any = jwt.verify(res.token, JWT_SECRET);
    expect(payload.identityScoped).toBe(true);
    expect(payload.identityId).toBeNull();
  });

  it('仅有仅员工端身份（roleId 全空）不能登录后台', async () => {
    const env = buildEnv({
      users: [
        {
          id: 40,
          username: 'staff_only',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          passwordV: 1,
        },
      ],
      identities: [
        {
          id: 301,
          userId: 40,
          identityType: 'GUIDE',
          roleId: null,
          dealerId: 10,
          status: 1,
        },
      ],
    });
    await expect(env.login('staff_only', 'oldpass')).rejects.toThrow(
      '该用户未设置任何角色，无法登录~'
    );
  });

  it('无启用身份（全部停用）拒绝登录', async () => {
    const env = buildEnv({
      users: [
        {
          id: 41,
          username: 'disabled_id',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          passwordV: 1,
        },
      ],
      identities: [
        {
          id: 302,
          userId: 41,
          identityType: 'STORE',
          roleId: 7,
          dealerId: 10,
          status: 0,
        },
      ],
    });
    await expect(env.login('disabled_id', 'oldpass')).rejects.toThrow(
      '该账号没有可用身份'
    );
  });
});

describe('统一身份 P1：select 换票与旧票失效', () => {
  const setup = () => {
    const env = buildEnv({
      users: [
        {
          id: 50,
          username: 'multi2',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 0,
          passwordV: 3,
        },
      ],
      identities: [
        {
          id: 501,
          userId: 50,
          identityType: 'DEALER',
          roleId: 6,
          dealerId: 10,
          status: 1,
          sort: 0,
        },
        {
          id: 502,
          userId: 50,
          identityType: 'STORE',
          roleId: 7,
          dealerId: 11,
          status: 1,
          sort: 1,
        },
        {
          id: 503,
          userId: 51,
          identityType: 'STORE',
          roleId: 7,
          dealerId: 12,
          status: 1,
        },
      ],
      dealers: [{ id: 11, name: '门店B' }],
      roles: [{ id: 7, label: '店长' }],
      permsByRole: { 7: ['dealer:dealer:page'] },
    });
    return env;
  };

  it('select 重新签发带 identityId 的 token 并覆盖 admin:token，旧 token 失效', async () => {
    const env = setup();
    const loginRes: any = await env.login('multi2', 'oldpass');
    const oldToken = loginRes.token;
    (env.loginService as any).ctx = {
      admin: jwt.verify(oldToken, JWT_SECRET),
    };
    const res: any = await env.loginService.selectIdentity(502);
    expect(res.identity.id).toBe(502);
    expect(res.token).toBeTruthy();
    const payload: any = jwt.verify(res.token, JWT_SECRET);
    expect(payload.identityId).toBe(502);
    expect(payload.roleIds).toEqual([7]);
    expect(env.cache._map.get('admin:token:50')).toBe(res.token);
    expect(env.cache._map.get('admin:perms:50:502')).toEqual([
      'dealer:dealer:page',
    ]);

    // 旧 token（identityId=null 待选）访问业务接口 → 401（单 token 失效）
    const oldUse = await callAuthority(
      env,
      '/admin/dealer/dealer/page',
      oldToken
    );
    expect(oldUse.error?.statusCode).toBe(401);

    // 新 token 访问有权限接口放行
    const okUse = await callAuthority(
      env,
      '/admin/dealer/dealer/page',
      res.token
    );
    expect(okUse.error).toBeFalsy();
    expect(okUse.nextCalled).toBe(true);
  });

  it('select 非本人身份 / 停用身份被拒绝', async () => {
    const env = setup();
    const loginRes: any = await env.login('multi2', 'oldpass');
    (env.loginService as any).ctx = {
      admin: jwt.verify(loginRes.token, JWT_SECRET),
    };
    await expect(env.loginService.selectIdentity(503)).rejects.toMatchObject({
      message: '身份不存在或已停用',
      statusCode: 403,
    });
    (env.identityRepo._rows.find((r: any) => r.id === 502) as any).status = 0;
    await expect(env.loginService.selectIdentity(502)).rejects.toMatchObject({
      message: '身份不存在或已停用',
      statusCode: 403,
    });
  });
});

describe('统一身份 P1：authority 白名单与 per-identity 权限', () => {
  const setup = () => {
    const env = buildEnv({
      users: [
        {
          id: 60,
          username: 'u60',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 1,
          passwordV: 1,
        },
      ],
      identities: [
        {
          id: 601,
          userId: 60,
          identityType: 'DEALER',
          roleId: 6,
          dealerId: 10,
          status: 1,
        },
        {
          id: 602,
          userId: 60,
          identityType: 'STORE',
          roleId: 7,
          dealerId: 11,
          status: 1,
        },
      ],
      permsByRole: {
        6: ['dealer:dealer:page'],
        7: ['datapanel:dealer:page'],
      },
    });
    return env;
  };

  it('强改密：业务接口返回 PASSWORD_CHANGE_REQUIRED，白名单放行', async () => {
    const env = setup();
    await env.cache.set('verify:img:c1', 'abcd');
    const res: any = await env.login('u60', 'oldpass');
    // 多身份且 mustChangePassword -> token identityId null
    expect(res.mustChangePassword).toBe(true);

    const blocked = await callAuthority(
      env,
      '/admin/dealer/dealer/page',
      res.token
    );
    expect(blocked.nextCalled).toBe(false);
    expect(blocked.ctx.body).toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });

    for (const url of [
      '/admin/base/comm/person',
      '/admin/base/comm/permmenu',
      '/admin/base/comm/logout',
      '/admin/base/identity/list',
      '/admin/base/identity/select',
      '/admin/base/comm/changePassword',
    ]) {
      const r = await callAuthority(env, url, res.token);
      expect(r.nextCalled).toBe(true);
      expect(r.error).toBeFalsy();
    }
  });

  it('待选身份：业务接口返回 IDENTITY_SELECT_REQUIRED，list/select/person 放行', async () => {
    const env = buildEnv({
      users: [
        {
          id: 61,
          username: 'u61',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 0,
          passwordV: 1,
        },
      ],
      identities: [
        { id: 611, userId: 61, identityType: 'DEALER', roleId: 6, dealerId: 10, status: 1 },
        { id: 612, userId: 61, identityType: 'STORE', roleId: 7, dealerId: 11, status: 1 },
      ],
    });
    const res: any = await env.login('u61', 'oldpass');
    const blocked = await callAuthority(
      env,
      '/admin/dealer/dealer/page',
      res.token
    );
    expect(blocked.ctx.body).toMatchObject({ code: 'IDENTITY_SELECT_REQUIRED' });
    expect(blocked.nextCalled).toBe(false);

    for (const url of [
      '/admin/base/identity/list',
      '/admin/base/identity/select',
      '/admin/base/comm/person',
      '/admin/base/comm/logout',
    ]) {
      const r = await callAuthority(env, url, res.token);
      expect(r.nextCalled).toBe(true);
    }
  });

  it('已选身份按 per-identity 权限判定；身份停用后下次请求 401', async () => {
    const env = setup();
    await env.cache.set('admin:mustChangePassword:60', '0');
    (env.userRepo._rows.find((r: any) => r.id === 60) as any).mustChangePassword = 0;
    // token: 选中身份 601（perms: dealer/dealer/page）
    const loginRes: any = await env.login('u60', 'oldpass');
    (env.loginService as any).ctx = { admin: jwt.verify(loginRes.token, JWT_SECRET) };
    const sel: any = await env.loginService.selectIdentity(601);
    (env.cache._map as Map<string, any>).set('admin:mustChangePassword:60', '0');

    const allow = await callAuthority(env, '/admin/dealer/dealer/page', sel.token);
    expect(allow.error).toBeFalsy();
    expect(allow.nextCalled).toBe(true);

    const deny = await callAuthority(env, '/admin/datapanel/dealer/page', sel.token);
    expect(deny.error?.statusCode).toBe(403);

    // 身份 601 停用 → 下次请求 401
    (env.identityRepo._rows.find((r: any) => r.id === 601) as any).status = 0;
    const afterDisable = await callAuthority(
      env,
      '/admin/dealer/dealer/page',
      sel.token
    );
    expect(afterDisable.error?.statusCode).toBe(401);
  });

  it('legacy token 仍走 admin:perms:${userId} union 权限', async () => {
    const env = buildEnv({
      users: [
        {
          id: 70,
          username: 'legacy70',
          password: md5('oldpass'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 0,
          passwordV: 1,
        },
      ],
      userRoles: { 70: [5] },
      permsByRole: { 5: ['dealer:dealer:page'] },
    });
    const res: any = await env.login('legacy70', 'oldpass');
    const allow = await callAuthority(env, '/admin/dealer/dealer/page', res.token);
    expect(allow.error).toBeFalsy();
    expect(allow.nextCalled).toBe(true);
    const deny = await callAuthority(env, '/admin/datapanel/dealer/page', res.token);
    expect(deny.error?.statusCode).toBe(403);
  });
});

describe('统一身份 P1：改密', () => {
  const setup = () => {
    const env = buildEnv({
      users: [
        {
          id: 80,
          username: 'u80',
          password: md5('OldPass123'),
          status: 1,
          isDeleted: 0,
          mustChangePassword: 1,
          passwordV: 2,
          phone: '13800138000',
        },
      ],
      identities: [
        { id: 801, userId: 80, identityType: 'STORE', roleId: 7, dealerId: 10, status: 1 },
      ],
      roles: [{ id: 7, label: '店长' }],
      permsByRole: { 7: ['dealer:dealer:page'] },
    });
    return env;
  };

  it('改密成功：写新密码 + passwordV+1 + mustChangePassword=0，旧 token 失效、返回新 token', async () => {
    const env = setup();
    const loginRes: any = await env.login('u80', 'OldPass123');
    const oldToken = loginRes.token;
    (env.loginService as any).ctx = { admin: jwt.verify(oldToken, JWT_SECRET) };

    const res: any = await env.loginService.changePassword(
      'OldPass123',
      'NewPass456'
    );
    expect(res.mustChangePassword).toBe(false);
    const row: any = env.userRepo._rows.find((r: any) => r.id === 80);
    expect(row.password).toBe(md5('NewPass456'));
    expect(row.passwordV).toBe(3);
    expect(row.mustChangePassword).toBe(0);
    expect(env.cache._map.get('admin:passwordVersion:80')).toBe(3);
    expect(env.cache._map.get('admin:mustChangePassword:80')).toBe('0');
    const newPayload: any = jwt.verify(res.token, JWT_SECRET);
    expect(newPayload.passwordVersion).toBe(3);
    expect(newPayload.identityId).toBe(801);

    // 旧 token 因 passwordVersion 不一致失效
    const oldUse = await callAuthority(
      env,
      '/admin/dealer/dealer/page',
      oldToken
    );
    expect(oldUse.error?.statusCode).toBe(401);
    // 新 token 可用
    const newUse = await callAuthority(
      env,
      '/admin/dealer/dealer/page',
      res.token
    );
    expect(newUse.error).toBeFalsy();
    expect(newUse.nextCalled).toBe(true);
  });

  it('改密校验：旧密码错误 / 强度不足 / 与原密码相同', async () => {
    const env = setup();
    const loginRes: any = await env.login('u80', 'OldPass123');
    (env.loginService as any).ctx = { admin: jwt.verify(loginRes.token, JWT_SECRET) };
    await expect(
      env.loginService.changePassword('WrongOld1', 'NewPass456')
    ).rejects.toThrow('原密码错误');
    await expect(
      env.loginService.changePassword('OldPass123', 'short1')
    ).rejects.toThrow('新密码长度须为 8-20 位');
    await expect(
      env.loginService.changePassword('OldPass123', 'onlyletters')
    ).rejects.toThrow('新密码须同时包含字母和数字');
    await expect(
      env.loginService.changePassword('OldPass123', 'OldPass123')
    ).rejects.toThrow('新密码不能与原密码相同');
    await expect(
      env.loginService.changePassword('OldPass123', 'NewPass456')
    ).resolves.toMatchObject({ mustChangePassword: false });
  });
});

describe('统一身份 P1：comm/person 当前身份投影', () => {
  it('身份 dealerId/brandId/roleId 覆盖 person 输出并附 identity/identities', async () => {
    const env = buildEnv({
      users: [
        {
          id: 90,
          username: 'u90',
          password: md5('x'),
          status: 1,
          isDeleted: 0,
          dealerId: 1,
          dealerName: '总部',
          brandIds: ['1', '2'],
          name: '张三',
        },
      ],
      identities: [
        { id: 901, userId: 90, identityType: 'STORE', roleId: 7, dealerId: 10, brandId: 2, label: '门店A·店长', status: 1 },
        { id: 902, userId: 90, identityType: 'DEALER', roleId: 6, dealerId: 11, brandId: 1, label: '经销商B', status: 1 },
      ],
      dealers: [
        { id: 10, name: '门店A', isDeleted: 0 },
        { id: 11, name: '经销商B', isDeleted: 0 },
      ],
      brands: [{ id: 2, name: '品牌B' }],
      roles: [
        { id: 7, label: '店长', name: 'store_manager' },
        { id: 6, label: '经销商管理员', name: 'dealer_op' },
      ],
    });
    const userService = new BaseSysUserService();
    (userService as any).baseSysUserEntity = env.userRepo;
    (userService as any).dealerDealerEntity = env.dealerRepo;
    (userService as any).baseSysRoleEntity = env.roleRepo;
    (userService as any).baseIdentityService = env.identityService;
    (userService as any).nativeQuery = async () => [];
    (userService as any).ctx = {
      admin: { userId: 90, identityScoped: true, identityId: 901 },
    };
    const person: any = await userService.person(90);
    expect(person.dealerId).toBe(10);
    expect(person.dealerName).toBe('门店A');
    expect(person.dealer).toMatchObject({ id: 10, name: '门店A' });
    expect(person.brandIds).toEqual(['2']);
    expect(person.roleIdList).toEqual([7]);
    expect(person.roleName).toBe('店长');
    expect(person.identity).toMatchObject({
      id: 901,
      identityType: 'STORE',
      label: '门店A·店长',
    });
    expect(person.identities).toHaveLength(2);
  });

  it('HQ 身份 dealerId=0 投影为总部 dealerId=1', async () => {
    const env = buildEnv({
      users: [
        {
          id: 91,
          username: 'hq',
          password: md5('x'),
          status: 1,
          isDeleted: 0,
          dealerId: 1,
          brandIds: ['1'],
        },
      ],
      identities: [
        { id: 911, userId: 91, identityType: 'HQ', roleId: 1, dealerId: 0, brandId: 0, label: '总部管理员', status: 1 },
      ],
      dealers: [{ id: 1, name: '罗丽芬总部', isDeleted: 0 }],
      roles: [{ id: 1, label: 'admin', name: 'admin' }],
    });
    const userService = new BaseSysUserService();
    (userService as any).baseSysUserEntity = env.userRepo;
    (userService as any).dealerDealerEntity = env.dealerRepo;
    (userService as any).baseSysRoleEntity = env.roleRepo;
    (userService as any).baseIdentityService = env.identityService;
    (userService as any).nativeQuery = async () => [];
    (userService as any).ctx = {
      admin: { userId: 91, identityScoped: true, identityId: 911 },
    };
    const person: any = await userService.person(91);
    expect(person.dealerId).toBe(1);
    expect(person.dealer).toMatchObject({ id: 1, name: '罗丽芬总部' });
    expect(person.brandIds).toEqual(['1']);
    expect(person.roleIdList).toEqual([1]);
  });
});

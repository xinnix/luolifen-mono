import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import { BaseSmsService, smsVerifyMessage } from '../src/modules/base/service/sms';
import { BaseIdentityService } from '../src/modules/base/service/identity';
import { BaseSysLoginService } from '../src/modules/base/service/sys/login';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { createFakeRepo } from './person_test_helpers';

/**
 * 统一身份 P2：通用短信验证码 + 后台/员工端短信登录单测
 * - 场景分 key 隔离、60s 冷却、每日上限、5 分钟有效、5 次错误作废、staging 仅日志；
 * - 后台短信登录：单账号、旧重复账号按 personId 归并、无法归并取 min(id)、
 *   不强制改密、同人跨账号选身份、跨人身份拒绝；
 * - 员工端短信登录：复用账号匹配 + 员工行 + identities 返回结构，不强制改密。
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

const baseSmsConfig = () => ({
  sms: { codeTimeout: 300, resendInterval: 60, dailyLimit: 10, maxAttempts: 5 },
});

const buildSmsService = (pluginService: any = { getInstance: async () => null }) => {
  const cache = createFakeCache();
  const svc = new BaseSmsService();
  (svc as any).midwayCache = cache;
  (svc as any).pluginService = pluginService;
  (svc as any).coolConfig = baseSmsConfig();
  (svc as any).logger = { info: () => undefined, warn: () => undefined };
  return { svc, cache };
};

describe('BaseSmsService 通用短信验证码', () => {
  it('按场景分 key 生成 4 位验证码，60s 冷却，场景间互不串用', async () => {
    const { svc, cache } = buildSmsService();
    const res = await svc.sendCode('login', '13800138000');
    expect(res).toEqual({ phone: '13800138000', delivered: false });
    const code = cache._map.get('sms:login:13800138000');
    expect(String(code)).toMatch(/^\d{4}$/);
    expect(cache._map.get('sms:login:cooldown:13800138000')).toBe(1);

    // 冷却期内重复发送拒绝
    await expect(svc.sendCode('login', '13800138000')).rejects.toThrow(
      '发送过于频繁'
    );
    // 不同场景不共享冷却/验证码
    await svc.sendCode('changepwd', '13800138000');
    const pwdCode = cache._map.get('sms:changepwd:13800138000');
    expect(String(pwdCode)).toMatch(/^\d{4}$/);
    // login 验证码在 changepwd 场景不可用
    if (String(code) !== String(pwdCode)) {
      const misuse = await svc.verifyCode('changepwd', '13800138000', code);
      expect(misuse).toMatchObject({ ok: false, reason: 'mismatch' });
    }
    // 手机号规范化
    await expect(svc.sendCode('login', 'abc')).rejects.toThrow('手机号格式不正确');
  });

  it('每日发送上限', async () => {
    const { svc, cache } = buildSmsService();
    (svc as any).coolConfig = {
      sms: { codeTimeout: 300, resendInterval: 60, dailyLimit: 2, maxAttempts: 5 },
    };
    await svc.sendCode('login', '13800138001');
    cache._map.delete('sms:login:cooldown:13800138001');
    await svc.sendCode('login', '13800138001');
    cache._map.delete('sms:login:cooldown:13800138001');
    await expect(svc.sendCode('login', '13800138001')).rejects.toThrow(
      '今日验证码发送次数已达上限'
    );
  });

  it('校验：成功后一次性作废；错误最多 5 次后作废；过期/非法提示', async () => {
    const { svc, cache } = buildSmsService();
    await svc.sendCode('login', '13800138002');
    const code = String(cache._map.get('sms:login:13800138002'));
    const wrong = code === '0000' ? '1111' : '0000';

    expect(await svc.verifyCode('login', '13800138002', '')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await svc.verifyCode('login', '13900139002', code)).toEqual({
      ok: false,
      reason: 'expired',
    });

    let last: any;
    for (let i = 0; i < 5; i++) {
      last = await svc.verifyCode('login', '13800138002', wrong);
    }
    expect(last).toEqual({ ok: false, reason: 'attempts' });
    expect(smsVerifyMessage(last)).toContain('错误次数过多');
    // 作废后正确验证码也无效
    expect(await svc.verifyCode('login', '13800138002', code)).toEqual({
      ok: false,
      reason: 'expired',
    });

    // 重新发送后正确校验通过并二次失效
    cache._map.delete('sms:login:cooldown:13800138002');
    await svc.sendCode('login', '13800138002');
    const code2 = String(cache._map.get('sms:login:13800138002'));
    expect(await svc.verifyCode('login', '13800138002', code2)).toEqual({ ok: true });
    expect(await svc.verifyCode('login', '13800138002', code2)).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('staging 环境不发真实短信，只写缓存并打日志', async () => {
    const send = jest.fn();
    jest.resetModules();
    const prevAppEnv = process.env.APP_ENV;
    process.env.APP_ENV = 'staging';
    try {
      const mod = require('../src/modules/base/service/sms');
      const svc = new mod.BaseSmsService();
      const cache = createFakeCache();
      (svc as any).midwayCache = cache;
      (svc as any).pluginService = {
        getInstance: async () => ({ send }),
      };
      const logs: string[] = [];
      (svc as any).logger = { info: (m: string) => logs.push(m), warn: () => undefined };
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
      const res = await svc.sendCode('login', '13800138003');
      expect(res.delivered).toBe(false);
      expect(send).not.toHaveBeenCalled();
      expect(logs.join('\n')).toContain('[staging] 已拦截短信');
      expect(String(cache._map.get('sms:login:13800138003'))).toMatch(/^\d{4}$/);
      logSpy.mockRestore();
    } finally {
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      jest.resetModules();
    }
  });
});

function attachUsernameQueryBuilder(adminRepo: any) {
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

const buildAdminEnv = (opts: { users?: any[]; identities?: any[]; dealers?: any[]; brands?: any[]; roles?: any[] } = {}) => {
  const cache = createFakeCache();
  const userRepo = createFakeRepo(opts.users ?? []);
  attachUsernameQueryBuilder(userRepo);
  const identityRepo = createFakeRepo(opts.identities ?? []);
  const dealerRepo = createFakeRepo(opts.dealers ?? []);
  const brandRepo = createFakeRepo(opts.brands ?? []);
  const roleRepo = createFakeRepo(opts.roles ?? []);
  const baseSysMenuService = { getPerms: async () => ['perm'] };
  const baseSysDepartmentService = { getByRoleIds: async () => [] };
  const identityService = new BaseIdentityService();
  (identityService as any).userIdentityEntity = identityRepo;
  (identityService as any).baseSysUserEntity = userRepo;
  (identityService as any).baseSysRoleEntity = roleRepo;
  (identityService as any).dealerDealerEntity = dealerRepo;
  (identityService as any).brandBrandEntity = brandRepo;
  (identityService as any).midwayCache = cache;
  (identityService as any).baseSysMenuService = baseSysMenuService;
  (identityService as any).baseSysDepartmentService = baseSysDepartmentService;

  const smsService = new BaseSmsService();
  (smsService as any).midwayCache = cache;
  (smsService as any).pluginService = { getInstance: async () => null };
  (smsService as any).coolConfig = baseSmsConfig();
  (smsService as any).logger = { info: () => undefined, warn: () => undefined };

  const loginService = new BaseSysLoginService();
  (loginService as any).midwayCache = cache;
  (loginService as any).baseSysUserEntity = userRepo;
  (loginService as any).baseSysRoleService = {
    getByUser: async () => opts.users?.length === 1 ? [3] : [3],
  };
  (loginService as any).baseSysMenuService = baseSysMenuService;
  (loginService as any).baseSysDepartmentService = baseSysDepartmentService;
  (loginService as any).baseIdentityService = identityService;
  (loginService as any).baseSmsService = smsService;
  (loginService as any).coolConfig = {
    jwt: { sso: false, secret: JWT_SECRET, token: TOKEN_CFG },
  };
  (loginService as any).ctx = { admin: null };

  /** 走真实发送流程取缓存里的验证码 */
  const sendAndGetCode = async (phone: string) => {
    await loginService.sendLoginSms(phone, '127.0.0.1');
    return String(cache._map.get(`sms:login:${phone}`));
  };
  return { cache, userRepo, identityRepo, roleRepo, identityService, loginService, sendAndGetCode };
};

describe('后台短信验证码登录（P2）', () => {
  const user = (over: any = {}) => ({
    id: 10,
    username: 'zhangsan',
    name: '张三',
    phone: '13800138000',
    dealerId: 2,
    status: 1,
    isDeleted: 0,
    passwordV: 1,
    mustChangePassword: 1,
    ...over,
  });

  it('发送：已注册手机号走发送流程；未匹配到账号也返回成功且不真发；格式非法报错', async () => {
    const env = buildAdminEnv({
      users: [user()],
      identities: [
        { id: 1, userId: 10, identityType: 'HQ', roleId: 3, dealerId: 0, label: '总部管理员', status: 1, sort: 1 },
      ],
      roles: [{ id: 3, name: 'admin', label: 'admin' }],
    });
    await expect(env.loginService.sendLoginSms('13800138000', '1.1.1.1')).resolves.toEqual({ sent: true });
    expect(env.cache._map.get('sms:login:13800138000')).toBeDefined();

    const unknown = await env.loginService.sendLoginSms('13900139000', '1.1.1.2');
    expect(unknown).toEqual({ sent: true });
    // 未知手机号也写入验证码（限流一致），但走 deliver=false 不真发
    expect(env.cache._map.get('sms:login:13900139000')).toBeDefined();

    await expect(env.loginService.sendLoginSms('123', '1.1.1.3')).rejects.toThrow('手机号格式不正确');
  });

  it('单账号多身份：校验通过返回 identities 待选、不强制改密；选身份签发带 identityId 的 token', async () => {
    const env = buildAdminEnv({
      users: [user({ mustChangePassword: 1 })],
      identities: [
        { id: 1, userId: 10, identityType: 'DEALER', roleId: 3, dealerId: 2, label: '经销商管理员', status: 1, sort: 1 },
        { id: 2, userId: 10, identityType: 'STORE', roleId: 4, dealerId: 3, label: '门店店长', status: 1, sort: 2 },
      ],
      dealers: [{ id: 2, name: '华东' }, { id: 3, name: '门店A' }],
      roles: [{ id: 3, name: 'dealer_role', label: '经销商管理员' }, { id: 4, name: 'store_role', label: '门店店长' }],
    });
    const code = await env.sendAndGetCode('13800138000');
    const res: any = await env.loginService.smsLogin('13800138000', code);
    expect(res.identities).toHaveLength(2);
    expect(res.identities.map((i: any) => i.label)).toEqual(['经销商管理员', '门店店长']);
    expect(res.identity).toBeNull();
    expect(res.mustChangePassword).toBe(false);
    expect(res.token).toBeTruthy();
    // 强改密缓存标记被清除（不拦）
    expect(env.cache._map.get('admin:mustChangePassword:10')).toBe('0');
    const payload: any = jwt.verify(res.token, JWT_SECRET);
    expect(payload.identityScoped).toBe(true);
    expect(payload.identityId).toBeNull();

    // 选身份
    (env.loginService as any).ctx = { admin: { userId: 10 } };
    const selected: any = await env.loginService.selectIdentity(2);
    expect(selected.identity.id).toBe(2);
    expect(jwt.verify(selected.token, JWT_SECRET)['identityId']).toBe(2);
  });

  it('单账号单身份自动选中并写入 token', async () => {
    const env = buildAdminEnv({
      users: [user()],
      identities: [
        { id: 1, userId: 10, identityType: 'HQ', roleId: 3, dealerId: 0, label: '总部管理员', status: 1, sort: 1 },
      ],
      roles: [{ id: 3, name: 'admin', label: 'admin' }],
    });
    const code = await env.sendAndGetCode('13800138000');
    const res: any = await env.loginService.smsLogin('13800138000', code);
    expect(res.identities).toHaveLength(1);
    expect(res.identity.id).toBe(1);
    expect(res.mustChangePassword).toBe(false);
    expect(jwt.verify(res.token, JWT_SECRET)['identityId']).toBe(1);
  });

  it('旧重复账号同一 personId：身份并集待选，选身份可切到另一账号 token', async () => {
    const env = buildAdminEnv({
      users: [
        user({ id: 10, username: 'old10', personId: 100, mustChangePassword: 1 }),
        user({ id: 11, username: 'old11', personId: 100 }),
      ],
      identities: [
        { id: 1, userId: 10, identityType: 'DEALER', roleId: 3, dealerId: 2, label: '经销商管理员', status: 1, sort: 1 },
        { id: 2, userId: 11, identityType: 'STORE', roleId: 4, dealerId: 3, label: '门店店长', status: 1, sort: 2 },
      ],
      dealers: [{ id: 2, name: '华东' }, { id: 3, name: '门店A' }],
      roles: [{ id: 3, name: 'dealer_role', label: '经销商管理员' }, { id: 4, name: 'store_role', label: '门店店长' }],
    });
    const code = await env.sendAndGetCode('13800138000');
    const res: any = await env.loginService.smsLogin('13800138000', code);
    expect(res.identities.map((i: any) => i.id)).toEqual([1, 2]);
    expect(res.identity).toBeNull();
    expect(res.mustChangePassword).toBe(false);
    expect(env.cache._map.has('admin:token:10')).toBe(true);
    // 默认 token 归属 min(id) 账号
    expect(jwt.verify(res.token, JWT_SECRET)['userId']).toBe(10);

    // 选身份 2（属于同 personId 的账号 11）→ token 切到账号 11
    (env.loginService as any).ctx = { admin: { userId: 10 } };
    const selected: any = await env.loginService.selectIdentity(2);
    const payload: any = jwt.verify(selected.token, JWT_SECRET);
    expect(payload.userId).toBe(11);
    expect(payload.identityId).toBe(2);
    expect(env.cache._map.has('admin:token:11')).toBe(true);
    expect(env.cache._map.has('admin:token:10')).toBe(false);

    // 跨人身份仍拒绝（账号 11 与账号 10 personId 相同，构造账号 12 不同 personId 用旧 token 校验）
    env.userRepo._rows.push(user({ id: 12, username: 'other12', personId: 200, status: 1 }));
    env.identityRepo._rows.push({
      id: 3, userId: 12, identityType: 'STORE', roleId: 4, dealerId: 3, label: '门店店长', status: 1, sort: 1,
    });
    await expect(env.loginService.selectIdentity(3)).rejects.toThrow('身份不存在或已停用');
  });

  it('多旧账号 personId 不同/缺失：无法归并取 min(id) 账号', async () => {
    const env = buildAdminEnv({
      users: [
        user({ id: 10, username: 'old10', personId: null }),
        user({ id: 11, username: 'old11', personId: 100 }),
      ],
      identities: [
        { id: 1, userId: 10, identityType: 'DEALER', roleId: 3, dealerId: 2, label: '经销商管理员', status: 1, sort: 1 },
        { id: 2, userId: 11, identityType: 'STORE', roleId: 4, dealerId: 3, label: '门店店长', status: 1, sort: 2 },
      ],
      dealers: [{ id: 2, name: '华东' }, { id: 3, name: '门店A' }],
      roles: [{ id: 3, name: 'dealer_role', label: '经销商管理员' }, { id: 4, name: 'store_role', label: '门店店长' }],
    });
    const code = await env.sendAndGetCode('13800138000');
    const res: any = await env.loginService.smsLogin('13800138000', code);
    expect(res.identities.map((i: any) => i.id)).toEqual([1]);
    expect(jwt.verify(res.token, JWT_SECRET)['userId']).toBe(10);
    expect(res.mustChangePassword).toBe(false);
  });

  it('legacy 账号（无身份行）短信登录走原有角色兜底；无账号/验证码错误报错', async () => {
    const env = buildAdminEnv({
      users: [user({ mustChangePassword: 1 })],
      identities: [],
      roles: [{ id: 3, name: 'admin', label: 'admin' }],
    });
    const code = await env.sendAndGetCode('13800138000');
    await expect(env.loginService.smsLogin('13800138000', '0000' === code ? '1111' : '0000')).rejects.toThrow('验证码不正确');
    // 验证码错误一次后仍可用正确码
    const res: any = await env.loginService.smsLogin('13800138000', code);
    expect(res.legacy).toBe(true);
    expect(res.identities).toEqual([]);
    expect(res.mustChangePassword).toBe(false);
    expect(res.token).toBeTruthy();

    // 未知手机号：先发送拿码再登录 → 账号不存在
    const unknownCode = await env.sendAndGetCode('13900139000');
    await expect(env.loginService.smsLogin('13900139000', unknownCode)).rejects.toThrow('账号不存在或已停用');
  });

  it('手机号落库格式不统一（带空格/连字符/+86）时仍能按规范化手机号匹配登录', async () => {
    const env = buildAdminEnv({
      users: [user({ phone: '+86 138-0013-8000' })],
      identities: [],
      roles: [{ id: 3, name: 'admin', label: 'admin' }],
    });
    await env.loginService.sendLoginSms('13800138000', '3.3.3.1');
    const code = String(env.cache._map.get('sms:login:13800138000'));
    const res: any = await env.loginService.smsLogin('138 0013 8000', code);
    expect(res.token).toBeTruthy();
    expect(jwt.verify(res.token, JWT_SECRET)['userId']).toBe(10);
  });
});

describe('员工端短信验证码登录（P2）', () => {
  const buildStaffEnv = (opts: { adminRows: any[]; staffRows: any[]; identities?: any[] }) => {
    const adminRepo = createFakeRepo(opts.adminRows);
    attachUsernameQueryBuilder(adminRepo);
    const staffRepo = createFakeRepo(opts.staffRows);
    const cache = createFakeCache();
    const smsService = new BaseSmsService();
    (smsService as any).midwayCache = cache;
    (smsService as any).pluginService = { getInstance: async () => null };
    (smsService as any).coolConfig = baseSmsConfig();
    (smsService as any).logger = { info: () => undefined, warn: () => undefined };
    const tokenCalls: any[] = [];
    const svc = new StaffLoginService();
    (svc as any).baseSysUserEntity = adminRepo;
    (svc as any).staffStaffEntity = staffRepo;
    (svc as any).basePersonService = undefined;
    (svc as any).staffQywxService = { bindStaff: async () => undefined };
    (svc as any).baseSmsService = smsService;
    (svc as any).staffIdentityService = {
      listByStaffUserId: async () => opts.identities ?? [],
    };
    (svc as any).logger = { warn: () => undefined, info: () => undefined, error: () => undefined };
    (svc as any).token = async (info: any) => {
      tokenCalls.push(info);
      return { token: 'staff-token', refreshToken: 'refresh-token', expire: 100, refreshExpire: 200 };
    };
    return { svc, adminRepo, staffRepo, cache, tokenCalls };
  };

  it('发送验证码 + 短信登录：返回 identities 结构、单身份自动选中、不强制改密', async () => {
    const identities = [
      { staffId: 3, adminId: 10, identityId: 1, identityType: 'GUIDE', label: '美导', isCurrent: false },
    ];
    const { svc, cache, tokenCalls } = buildStaffEnv({
      adminRows: [
        {
          id: 10, username: 'zhangsan', phone: '13800000000', name: '张三',
          status: 1, isDeleted: 0, mustChangePassword: 1, passwordV: 1,
        },
      ],
      staffRows: [{ id: 3, adminId: 10, status: 1, isDeleted: 0, phone: '13800000000' }],
      identities,
    });
    expect(await svc.sendLoginSms('13800000000', '2.2.2.2')).toEqual({ sent: true });
    const code = String(cache._map.get('sms:staffLogin:13800000000'));
    expect(code).toMatch(/^\d{4}$/);
    // 后台场景验证码不能用于员工端（key 隔离）
    expect(cache._map.get('sms:login:13800000000')).toBeUndefined();

    const res: any = await svc.smsLogin({ phone: '13800000000', code });
    expect(res.identities).toEqual(identities);
    expect(res.identityId).toBe(1);
    expect(res.mustChangePassword).toBe(false);
    expect(res.staffId).toBe(3);
    expect(res.adminId).toBe(10);
    expect(tokenCalls).toEqual([{ id: 3, identityId: 1 }]);
  });

  it('多身份待选、错误验证码、无账号静默发送', async () => {
    const identities = [
      { staffId: 3, adminId: 10, identityId: 1, identityType: 'GUIDE', label: '美导', isCurrent: false },
      { staffId: 3, adminId: 10, identityId: 2, identityType: 'EXPERT', label: '美容师', isCurrent: false },
    ];
    const { svc, cache, tokenCalls } = buildStaffEnv({
      adminRows: [
        {
          id: 10, username: 'zhangsan', phone: '13800000000', name: '张三',
          status: 1, isDeleted: 0, mustChangePassword: 1, passwordV: 1,
        },
      ],
      staffRows: [{ id: 3, adminId: 10, status: 1, isDeleted: 0, phone: '13800000000' }],
      identities,
    });
    await svc.sendLoginSms('13800000000', '2.2.2.2');
    const code = String(cache._map.get('sms:staffLogin:13800000000'));
    await expect(
      svc.smsLogin({ phone: '13800000000', code: code === '0000' ? '1111' : '0000' })
    ).rejects.toThrow('验证码不正确');

    // 无账号手机号：发送成功但不真发（验证码仍写缓存以保持限流一致）；登录报账号不存在
    expect(await svc.sendLoginSms('13900139000', '2.2.2.3')).toEqual({ sent: true });
    const unknownCode = String(cache._map.get('sms:staffLogin:13900139000'));
    await expect(
      svc.smsLogin({ phone: '13900139000', code: unknownCode })
    ).rejects.toThrow('账号不存在或已停用');

    // 第一份验证码未被错误尝试作废前仍可用（1 次错误 < 5 次上限）
    const res: any = await svc.smsLogin({ phone: '13800000000', code });
    expect(res.identities).toEqual(identities);
    expect(res.identityId).toBeNull();
    expect(res.mustChangePassword).toBe(false);
    expect(tokenCalls).toEqual([{ id: 3 }]);
  });
});

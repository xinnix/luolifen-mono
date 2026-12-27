import 'reflect-metadata';
import * as md5 from 'md5';
import { CoolCommException } from '@cool-midway/core';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { createFakeRepo } from './person_test_helpers';

/**
 * 员工端账号密码登录守护（B06 手机号 + 后六位登不上）：
 * - 用户名精确匹配保持原口径；
 * - 用户名查不到且输入是合法手机号时，回退按 base_sys_user.phone 匹配并校验密码；
 * - 同手机号多账号时取密码命中的启用账号；
 * - 密码错误 / 禁用账号 / 非手机号输入不命中，统一报「账户或密码不正确」或禁用文案。
 */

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

const buildLoginService = (opts: { adminRows?: any[]; staffRows?: any[] } = {}) => {
  const adminRepo = createFakeRepo(opts.adminRows ?? []);
  attachQueryBuilder(adminRepo);
  const staffRepo = createFakeRepo(opts.staffRows ?? []);
  const svc = new StaffLoginService();
  (svc as any).baseSysUserEntity = adminRepo;
  (svc as any).staffStaffEntity = staffRepo;
  (svc as any).basePersonService = undefined;
  (svc as any).staffQywxService = { bindStaff: async () => undefined };
  (svc as any).logger = { warn: () => undefined };
  (svc as any).token = async () => ({
    token: 'staff-token',
    refreshToken: 'refresh-token',
    expire: 100,
    refreshExpire: 200,
  });
  return { svc, adminRepo, staffRepo };
};

describe('员工端账号密码登录（accountLogin）', () => {
  const password = '123456';
  const hashed = md5(password);

  it('用户名精确匹配登录（保持原口径）', async () => {
    const { svc, staffRepo } = buildLoginService({
      adminRows: [
        {
          id: 10,
          username: 'admin',
          password: hashed,
          phone: '13800000000',
          name: '管理员',
          status: 1,
          isDeleted: 0,
        },
      ],
      staffRows: [{ id: 3, adminId: 10, status: 1, isDeleted: 0, phone: '' }],
    });
    const res: any = await svc.accountLogin({ username: 'admin', password });
    expect(res.token).toBe('staff-token');
    expect(res.adminId).toBe(10);
    expect(staffRepo._rows[0].adminId).toBe(10);
  });

  it('账号输手机号时回退按手机号匹配并校验密码', async () => {
    const { svc, staffRepo } = buildLoginService({
      adminRows: [
        {
          id: 11,
          username: 'expert_ABC',
          password: hashed,
          phone: '13900139000',
          name: '美容师甲',
          dealerName: '拾光美肌',
          status: 1,
          isDeleted: 0,
        },
      ],
      staffRows: [{ id: 5, adminId: 11, status: 1, isDeleted: 0, phone: '13900139000' }],
    });
    const res: any = await svc.accountLogin({
      username: '13900139000',
      password,
    });
    expect(res.token).toBe('staff-token');
    expect(res.adminId).toBe(11);
    expect(res.phone).toBe('13900139000');
    expect(res.staffId).toBe(5);
  });

  it('同手机号多账号时取密码命中的启用账号', async () => {
    const { svc } = buildLoginService({
      adminRows: [
        {
          id: 21,
          username: 'store_a',
          password: md5('other'),
          phone: '13700137000',
          status: 1,
          isDeleted: 0,
        },
        {
          id: 22,
          username: 'store_b',
          password: md5('000000'),
          phone: '13700137000',
          status: 0,
          isDeleted: 0,
        },
        {
          id: 23,
          username: 'store_c',
          password: md5('654321'),
          phone: '13700137000',
          status: 1,
          isDeleted: 0,
        },
      ],
      staffRows: [
        { id: 31, adminId: 23, status: 1, isDeleted: 0, phone: '13700137000' },
      ],
    });
    const res: any = await svc.accountLogin({
      username: '13700137000',
      password: '654321',
    });
    expect(res.adminId).toBe(23);
  });

  it('手机号回退但密码错误时报账户或密码不正确', async () => {
    const { svc } = buildLoginService({
      adminRows: [
        {
          id: 12,
          username: 'expert_DEF',
          password: hashed,
          phone: '13600136000',
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    await expect(
      svc.accountLogin({ username: '13600136000', password: 'wrong-pass' })
    ).rejects.toThrow('账户或密码不正确');
  });

  it('手机号回退命中禁用账号时不签发（保持账号或密码不正确口径）', async () => {
    const { svc } = buildLoginService({
      adminRows: [
        {
          id: 13,
          username: 'expert_GHI',
          password: hashed,
          phone: '13500135000',
          status: 0,
          isDeleted: 0,
        },
      ],
    });
    await expect(
      svc.accountLogin({ username: '13500135000', password })
    ).rejects.toThrow('账户或密码不正确');
  });

  it('非手机号且用户名不命中时不触发手机号回退', async () => {
    const { svc, adminRepo } = buildLoginService({
      adminRows: [
        {
          id: 14,
          username: 'expert_JKL',
          password: hashed,
          phone: '13400134000',
          status: 1,
          isDeleted: 0,
        },
      ],
    });
    await expect(
      svc.accountLogin({ username: 'nonexistent', password })
    ).rejects.toBeInstanceOf(CoolCommException);
    expect(adminRepo._calls.find.filter((c: any) => c.where?.phone).length).toBe(0);
  });
});

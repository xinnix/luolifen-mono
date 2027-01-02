import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import { CoolCommException } from '@cool-midway/core';
import { StaffIdentityService, identityRoleLabel } from '../src/modules/staff/service/identity';
import { StaffTicketService } from '../src/modules/staff/service/ticket';
import { STAFF_TICKET_KEY_SUFFIX } from '../src/modules/mall/open_mall_contract';
import { createFakeRepo } from './person_test_helpers';

/**
 * 一人多员工身份（staff_staff 多行）：
 * 1. 身份列表按 personId / adminId / 身份键聚合，isCurrent 正确，过滤停用不可解析行；
 * 2. 员工票 /issue 传同人 staffId 可按目标身份签票并附带目标员工会话；
 * 3. 跨人 staffId 被 403 拒绝；不传 staffId 行为与旧逻辑一致。
 */

const baseScope = (over: any = {}) => ({
  scopeType: 'SELF_EXPERT',
  adminId: 8737,
  staffUserId: 105,
  dealerId: 10,
  dealerName: '桥水雁塔区门店',
  isStore: true,
  dealerPath: [1, 10],
  brandIds: [1],
  roles: ['美容师'],
  guideId: undefined,
  expertId: 55,
  name: '辛教授',
  phone: '13800000000',
  ...over,
});

const buildIdentityService = (opts: {
  staffRows: any[];
  adminRows: any[];
  resolveMap?: Record<number, any>;
}) => {
  const svc = new StaffIdentityService();
  (svc as any).staffEntity = createFakeRepo(opts.staffRows);
  (svc as any).sysUserEntity = createFakeRepo(opts.adminRows);
  (svc as any).staffScopeService = {
    resolveByStaffUserId: async (id: number) => {
      if (opts.resolveMap) return opts.resolveMap[id] ?? null;
      const row = opts.staffRows.find(r => Number(r.id) === Number(id));
      if (!row) return null;
      return baseScope({ staffUserId: id, adminId: row.adminId });
    },
  };
  return svc;
};

describe('StaffIdentityService 身份列表', () => {
  it('同一 personId 多身份返回，按 staffId 升序且 isCurrent 正确', async () => {
    const svc = buildIdentityService({
      staffRows: [
        { id: 105, adminId: 8737, personId: 9, status: 1, isDeleted: 0, name: '辛教授' },
        { id: 106, adminId: 8738, personId: 9, status: 1, isDeleted: 0, name: '辛教授' },
      ],
      adminRows: [
        { id: 8737, status: 1, isDeleted: 0 },
        { id: 8738, status: 1, isDeleted: 0 },
      ],
      resolveMap: {
        105: baseScope({ scopeType: 'SELF_EXPERT', adminId: 8737, staffUserId: 105 }),
        106: baseScope({
          scopeType: 'STORE',
          adminId: 8738,
          staffUserId: 106,
          dealerName: '另一门店',
          name: '辛教授',
          expertId: undefined,
        }),
      },
    });
    const list = await svc.listByStaffUserId(105);
    expect(list).toEqual([
      {
        staffId: 105,
        adminId: 8737,
        name: '辛教授',
        roleLabel: '美容师',
        scopeType: 'SELF_EXPERT',
        orgName: '桥水雁塔区门店',
        isCurrent: true,
        identityId: null,
        identityType: null,
        label: '美容师',
      },
      {
        staffId: 106,
        adminId: 8738,
        name: '辛教授',
        roleLabel: '门店店长',
        scopeType: 'STORE',
        orgName: '另一门店',
        isCurrent: false,
        identityId: null,
        identityType: null,
        label: '门店店长',
      },
    ]);
  });

  it('同一 adminId 与同一企微身份键也能聚合同人身份', async () => {
    const svc = buildIdentityService({
      staffRows: [
        { id: 201, adminId: 1001, qywxUserId: 'wx-office', status: 1, isDeleted: 0 },
        { id: 202, adminId: 1001, status: 1, isDeleted: 0 },
        { id: 203, adminId: 1002, qywxUserId: 'wx-office', status: 1, isDeleted: 0 },
        { id: 204, adminId: 1003, status: 1, isDeleted: 0 },
      ],
      adminRows: [
        { id: 1001, status: 1, isDeleted: 0 },
        { id: 1002, status: 1, isDeleted: 0 },
        { id: 1003, status: 1, isDeleted: 0 },
      ],
      resolveMap: {
        201: baseScope({ adminId: 1001, scopeType: 'SELF_EXPERT' }),
        202: baseScope({ adminId: 1001, scopeType: 'SELF_GUID', expertId: undefined, guideId: 1 }),
        203: baseScope({ adminId: 1002, scopeType: 'DEALER', expertId: undefined }),
        204: baseScope({ adminId: 1003, scopeType: 'HQ', expertId: undefined }),
      },
    });
    const list = await svc.listByStaffUserId(201);
    expect(list.map(i => i.staffId)).toEqual([201, 202, 203]);
    expect(list.find(i => i.staffId === 202)?.roleLabel).toBe('美导');
    expect(list.find(i => i.staffId === 203)?.roleLabel).toBe('经销商负责人');
  });

  it('过滤停用/已删除员工行、停用管理员及范围解析失败的行', async () => {
    const svc = buildIdentityService({
      staffRows: [
        { id: 301, adminId: 2001, personId: 7, status: 1, isDeleted: 0 },
        { id: 302, adminId: 2001, personId: 7, status: 0, isDeleted: 0 },
        { id: 303, adminId: 2001, personId: 7, status: 1, isDeleted: 1 },
        { id: 304, adminId: 2002, personId: 7, status: 1, isDeleted: 0 },
        { id: 305, adminId: 2003, personId: 7, status: 1, isDeleted: 0 },
      ],
      adminRows: [
        { id: 2001, status: 1, isDeleted: 0 },
        { id: 2002, status: 0, isDeleted: 0 },
        { id: 2003, status: 1, isDeleted: 0 },
      ],
      resolveMap: {
        301: baseScope({ adminId: 2001 }),
        302: baseScope({ adminId: 2001 }),
        303: baseScope({ adminId: 2001 }),
        304: baseScope({ adminId: 2002 }),
        305: null,
      },
    });
    const list = await svc.listByStaffUserId(301);
    expect(list.map(i => i.staffId)).toEqual([301]);
    expect(list[0].isCurrent).toBe(true);
  });

  it('未知 scopeType 角色标签回落「员工」', () => {
    expect(identityRoleLabel('UNKNOWN')).toBe('员工');
    expect(identityRoleLabel('HQ')).toBe('总部管理员');
  });
});

const buildTicketService = (opts: {
  currentStaffId?: number;
  allowedTargetIds?: number[];
  scopeMap?: Record<number, any>;
}) => {
  const currentStaffId = opts.currentStaffId ?? 105;
  const scopeMap = opts.scopeMap || {
    105: baseScope({ scopeType: 'SELF_EXPERT', adminId: 8737, staffUserId: 105 }),
    106: baseScope({
      scopeType: 'STORE',
      adminId: 8738,
      staffUserId: 106,
      name: '辛教授',
      expertId: undefined,
      roles: ['店长'],
    }),
    999: baseScope({ scopeType: 'DEALER', adminId: 9999, staffUserId: 999 }),
  };
  const warns: string[] = [];
  const svc = new StaffTicketService();
  (svc as any).ctx = { staff: { id: currentStaffId } };
  (svc as any).logger = {
    warn: (msg: string) => warns.push(String(msg)),
    info: () => undefined,
    error: () => undefined,
  };
  (svc as any).staffScopeService = {
    resolveByStaffUserId: async (id: number) => scopeMap[Number(id)] ?? null,
  };
  (svc as any).staffIdentityService = {
    canSwitchTo: async (cur: number, target: number) =>
      (opts.allowedTargetIds || []).includes(target) && cur === currentStaffId,
  };
  (svc as any).staffLoginService = {
    token: async ({ id }: { id: number }) => ({
      expire: 86400,
      token: `staff-token-${id}`,
      refreshExpire: 2592000,
      refreshToken: `staff-refresh-${id}`,
    }),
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
  (svc as any).staffStaffEntity = {
    findOneBy: async () => null,
  };
  (svc as any).issuerCache = null;
  return { svc, warns };
};

describe('StaffTicketService /issue 身份切换', () => {
  it('不传 staffId 行为与旧逻辑一致（不返回 staffSession，载荷为当前员工）', async () => {
    const { svc } = buildTicketService({ allowedTargetIds: [] });
    const result = await svc.issue();
    expect(result.staffSession).toBeUndefined();
    expect(result.ticket).toBeTruthy();
    expect(result.mallBaseUrl).toBe('https://mall.example.com');
    const payload: any = jwt.verify(
      result.ticket,
      'secret|' + STAFF_TICKET_KEY_SUFFIX
    );
    expect(payload.staff.extId).toBe(105);
    expect(payload.scope).toBe('SELF');
  });

  it('传同人 staffId 按目标身份签票并附带目标员工会话', async () => {
    const { svc } = buildTicketService({ allowedTargetIds: [106] });
    const result = await svc.issue(106);
    const payload: any = jwt.verify(
      result.ticket,
      'secret|' + STAFF_TICKET_KEY_SUFFIX
    );
    expect(payload.staff.extId).toBe(106);
    expect(payload.staff.name).toBe('辛教授');
    expect(payload.scope).toBe('STORE');
    expect(result.staffSession).toEqual({
      token: 'staff-token-106',
      expire: 86400,
      refreshToken: 'staff-refresh-106',
      refreshExpire: 2592000,
    });
  });

  it('传当前员工自己的 staffId 时等同于普通签发', async () => {
    const { svc } = buildTicketService({ allowedTargetIds: [] });
    const result = await svc.issue(105);
    expect(result.staffSession).toBeUndefined();
    const payload: any = jwt.verify(
      result.ticket,
      'secret|' + STAFF_TICKET_KEY_SUFFIX
    );
    expect(payload.staff.extId).toBe(105);
  });

  it('跨人 staffId 被 403 拒绝并给出中文提示', async () => {
    const { svc, warns } = buildTicketService({ allowedTargetIds: [106] });
    await expect(svc.issue(999)).rejects.toMatchObject({
      message: '不能切换到非本人身份',
      statusCode: 403,
    });
    expect(warns.some(w => w.includes('IDENTITY_FORBIDDEN'))).toBe(true);
  });

  it('非法 staffId 抛参数错误', async () => {
    const { svc } = buildTicketService({ allowedTargetIds: [106] });
    await expect(svc.issue(0 as any)).rejects.toBeInstanceOf(CoolCommException);
    await expect(svc.issue('abc' as any)).rejects.toMatchObject({
      message: '身份参数不合法',
    });
  });
});

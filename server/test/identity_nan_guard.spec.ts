import 'reflect-metadata';
import { CoolCommException } from '@cool-midway/core';
import { UserExpertService } from '../src/modules/user/service/expert';
import { UserGuideService } from '../src/modules/user/service/guide';
import { StaffScopeService } from '../src/modules/staff/service/scope';
import { StaffIdentityService } from '../src/modules/staff/service/identity';
import { StaffLoginService } from '../src/modules/staff/service/login';
import { createFakeRepo } from './person_test_helpers';

/**
 * NaN / 非法 id 防御回归单测：
 * admin 美容师/美导指认按钮曾把 cl-table 的 { scope } 当 row 传 id=undefined，
 * 控制器 Number(undefined) → NaN → TypeORM `WHERE id = NaN` 抛 QueryFailedError。
 * 修复后：非法 id 必须在进入仓库查询前被拦截（业务错误 / 跳过 / 返回空），不得把 NaN 传给 findOne/findOneBy。
 */

const hasNaNParam = (calls: any[]): boolean =>
  calls.some(call =>
    Object.values(call || {}).some((v: any) => {
      if (typeof v === 'number') return Number.isNaN(v);
      if (v && typeof v === 'object' && '_value' in v) {
        return Number.isNaN(Number((v as any)._value));
      }
      return false;
    })
  );

const buildExpertService = () => {
  const svc = new UserExpertService();
  const expertRepo = createFakeRepo([
    {
      id: 1,
      name: '张美容师',
      phone: '13800000001',
      status: 1,
      adminUserId: 0,
      dealerId: 100,
      storeId: 100,
    },
  ]);
  const adminRepo = createFakeRepo([
    { id: 7, name: '张管理', phone: '13800000001', isDeleted: 0 },
  ]);
  const dealerRepo = createFakeRepo([
    { id: 100, name: '美诺', dealerCode: 'D-A', parentId: 101, isStore: 1 },
  ]);
  Object.assign(svc as any, {
    userExpertEntity: expertRepo,
    baseSysUserEntity: adminRepo,
    dealerDealerEntity: dealerRepo,
    expertStoreHistoryEntity: createFakeRepo([]),
    userInfoEntity: createFakeRepo([]),
    userGuideEntity: createFakeRepo([]),
    staffScopeService: { clearCache: () => undefined },
    ctx: { admin: { userId: 1 } },
  });
  return { svc, expertRepo, adminRepo, dealerRepo };
};

const buildGuideService = () => {
  const svc = new UserGuideService();
  const guideRepo = createFakeRepo([
    { id: 5, name: '李美导', phone: '13900000002', status: 1, adminUserId: 0 },
  ]);
  const adminRepo = createFakeRepo([
    { id: 8, name: '李管理', phone: '13900000002', isDeleted: 0 },
  ]);
  Object.assign(svc as any, {
    userGuideEntity: guideRepo,
    baseSysUserEntity: adminRepo,
    staffScopeService: { clearCache: () => undefined },
  });
  return { svc, guideRepo, adminRepo };
};

describe('user_expert / user_guide 非法 id 防御', () => {
  it('expert.bindCandidates(NaN/undefined/非数字) 抛业务错误且不查库', async () => {
    const { svc, expertRepo } = buildExpertService();
    for (const bad of [NaN, undefined, null, '', 'abc', 0, -1, 1.5]) {
      await expect(svc.bindCandidates(bad as any)).rejects.toThrow(
        CoolCommException
      );
    }
    expect(expertRepo._calls.findOneBy).toHaveLength(0);
    expect(hasNaNParam(expertRepo._calls.findOneBy)).toBe(false);
  });

  it('expert.bindAdminUser 非法 id/adminUserId 均不查库', async () => {
    const { svc, expertRepo, adminRepo } = buildExpertService();
    await expect(svc.bindAdminUser(NaN as any, 7)).rejects.toThrow(
      '美容师ID不正确'
    );
    await expect(svc.bindAdminUser(1, NaN as any)).rejects.toThrow(
      '管理员账号ID不正确'
    );
    await expect(svc.bindAdminUser(undefined as any, 7)).rejects.toThrow(
      CoolCommException
    );
    expect(expertRepo._calls.findOneBy).toHaveLength(0);
    expect(adminRepo._calls.findOneBy).toHaveLength(0);
  });

  it('expert.unbindAdminUser(NaN) 抛业务错误且不查库', async () => {
    const { svc, expertRepo } = buildExpertService();
    await expect(svc.unbindAdminUser(NaN as any)).rejects.toThrow(
      '美容师ID不正确'
    );
    expect(expertRepo._calls.findOneBy).toHaveLength(0);
  });

  it('expert.update 非数字 id 报错不查库，合法 id 正常查询', async () => {
    const { svc, expertRepo } = buildExpertService();
    await expect(
      svc.update({ id: 'abc', name: '张美容师' })
    ).rejects.toThrow('美容师ID不正确');
    await expect(
      svc.update({ id: NaN, name: '张美容师' })
    ).rejects.toThrow('美容师ID不正确');
    expect(expertRepo._calls.findOneBy).toHaveLength(0);
    // 合法 id 仍可进入查询（此处只验证不发生 NaN 查询）
    const { svc: svc2 } = buildExpertService();
    // super.update 在假仓库下可能抛错，只断言查询入参不含 NaN
    await svc2.update({ id: 1, status: 0 }).catch(() => undefined);
    expect(hasNaNParam((svc2 as any).userExpertEntity._calls.findOneBy)).toBe(
      false
    );
  });

  it('expert.migrate 非法 id / toDealerId 报业务错误且不查库', async () => {
    const { svc, expertRepo } = buildExpertService();
    await expect(
      svc.migrate({ id: 'abc', toDealerId: 200 })
    ).rejects.toThrow('美容师ID不正确');
    await expect(
      svc.migrate({ id: NaN, toDealerId: 200 })
    ).rejects.toThrow('美容师ID不正确');
    await expect(
      svc.migrate({ id: 1, toDealerId: 'abc' })
    ).rejects.toThrow('目标门店ID不正确');
    await expect(svc.migrate({})).rejects.toThrow('缺少必要参数');
    expect(expertRepo._calls.findOne).toHaveLength(0);
    expect(expertRepo._calls.findOneBy).toHaveLength(0);
  });

  it('guide.bindCandidates / bindAdminUser / unbindAdminUser 非法 id 不查库', async () => {
    const { svc, guideRepo, adminRepo } = buildGuideService();
    await expect(svc.bindCandidates(NaN as any)).rejects.toThrow(
      '美导ID不正确'
    );
    await expect(svc.bindCandidates(undefined as any)).rejects.toThrow(
      CoolCommException
    );
    await expect(svc.bindAdminUser('abc' as any, 8)).rejects.toThrow(
      '美导ID不正确'
    );
    await expect(svc.bindAdminUser(5, NaN as any)).rejects.toThrow(
      '管理员账号ID不正确'
    );
    await expect(svc.unbindAdminUser(NaN as any)).rejects.toThrow(
      '美导ID不正确'
    );
    expect(guideRepo._calls.findOneBy).toHaveLength(0);
    expect(adminRepo._calls.findOneBy).toHaveLength(0);
  });
});

describe('staff 身份链路非法 id 防御', () => {
  it('StaffScopeService.resolveByStaffUserId / resolveByIdentity 非法 id 直接返回 null 且不查库', async () => {
    const svc = new StaffScopeService();
    const staffRepo = createFakeRepo([{ id: 1, adminId: 1, status: 1 }]);
    Object.assign(svc as any, { staffEntity: staffRepo });
    expect(await svc.resolveByStaffUserId(NaN)).toBeNull();
    expect(await svc.resolveByStaffUserId(undefined as any)).toBeNull();
    expect(await svc.resolveByStaffUserId(0)).toBeNull();
    expect(await svc.resolveByIdentity(1, NaN)).toBeNull();
    expect(await svc.resolveByIdentity(NaN, 1)).toBeNull();
    expect(await svc.resolveByIdentity(1, 0)).toBeNull();
    expect(staffRepo._calls.findOneBy).toHaveLength(0);
  });

  it('StaffIdentityService.listByStaffUserId 非法 id 返回空列表且不查库', async () => {
    const svc = new StaffIdentityService();
    const staffRepo = createFakeRepo([{ id: 1, adminId: 1, status: 1 }]);
    Object.assign(svc as any, { staffEntity: staffRepo });
    expect(await svc.listByStaffUserId(NaN)).toEqual([]);
    expect(await svc.listByStaffUserId(undefined as any)).toEqual([]);
    expect(await svc.listByStaffUserId(0)).toEqual([]);
    expect(staffRepo._calls.findOneBy).toHaveLength(0);
  });

  it('StaffLoginService.lookupExpertClue / lookupGuideClue 非法 id 不查 user_expert/user_guide', async () => {
    const svc = new StaffLoginService();
    const expertRepo = createFakeRepo([
      { id: 1, personId: 10, isDeleted: 0 },
    ]);
    const guideRepo = createFakeRepo([{ id: 2, personId: 10, isDeleted: 0 }]);
    Object.assign(svc as any, {
      userExpertEntity: expertRepo,
      userGuideEntity: guideRepo,
    });
    expect(await (svc as any).lookupExpertClue(NaN)).toBeNull();
    expect(await (svc as any).lookupExpertClue(undefined)).toBeNull();
    expect(await (svc as any).lookupGuideClue(NaN)).toBeNull();
    expect(await (svc as any).lookupGuideClue(0)).toBeNull();
    expect(expertRepo._calls.findOneBy).toHaveLength(0);
    expect(guideRepo._calls.findOneBy).toHaveLength(0);
  });
});

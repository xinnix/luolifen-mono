import 'reflect-metadata';
import * as md5 from 'md5';
import {
  PersonIdentityService,
  normalizeIdentityPhone,
  buildIdentityLabel,
} from '../src/modules/base/service/person_identity';
import { createFakeRepo } from './person_test_helpers';

/**
 * 统一人员账号与多身份服务单测（不连库）：
 * 手机号规范化、人员主档唯一解析/新建/冲突不合并、统一账号复用回填与新建、
 * 身份行 upsert 幂等与改派停旧、ensurePersonAndAccount 编排与 dryRun。
 */

const buildService = (
  opts: {
    persons?: any[];
    personIdentities?: any[];
    userIdentities?: any[];
    admins?: any[];
    roles?: any[];
    dealers?: any[];
    brands?: any[];
  } = {}
) => {
  const svc = new PersonIdentityService();
  const personRepo = createFakeRepo(opts.persons ?? []);
  const personIdentityRepo = createFakeRepo(opts.personIdentities ?? []);
  const userIdentityRepo = createFakeRepo(opts.userIdentities ?? []);
  const adminRepo = createFakeRepo(opts.admins ?? []);
  const roleRepo = createFakeRepo(opts.roles ?? []);
  const dealerRepo = createFakeRepo(opts.dealers ?? []);
  const brandRepo = createFakeRepo(opts.brands ?? []);
  (svc as any).personEntity = personRepo;
  (svc as any).personIdentityEntity = personIdentityRepo;
  (svc as any).userIdentityEntity = userIdentityRepo;
  (svc as any).baseSysUserEntity = adminRepo;
  (svc as any).baseSysRoleEntity = roleRepo;
  (svc as any).dealerDealerEntity = dealerRepo;
  (svc as any).brandBrandEntity = brandRepo;
  (svc as any).logger = {
    warn: () => undefined,
    info: () => undefined,
    error: () => undefined,
  };
  return {
    svc,
    personRepo,
    personIdentityRepo,
    userIdentityRepo,
    adminRepo,
    roleRepo,
    dealerRepo,
    brandRepo,
  };
};

describe('统一身份纯函数', () => {
  it('normalizeIdentityPhone 去空白/连字符/+86 并校验 11 位手机号', () => {
    expect(normalizeIdentityPhone(' +86 138-0013-8000 ')).toBe('13800138000');
    expect(normalizeIdentityPhone('008613800138000')).toBe('13800138000');
    expect(normalizeIdentityPhone('138 0013 8000')).toBe('13800138000');
    expect(normalizeIdentityPhone('12345')).toBeNull();
    expect(normalizeIdentityPhone(null)).toBeNull();
  });

  it('buildIdentityLabel 跳过空片段用 · 连接', () => {
    expect(buildIdentityLabel('桥水陕西总代', '经销商管理员')).toBe(
      '桥水陕西总代·经销商管理员'
    );
    expect(buildIdentityLabel('', null, '美容师')).toBe('美容师');
  });
});

describe('PersonIdentityService.ensurePersonByPhone', () => {
  it('唯一命中有效 person 时复用（不新建人员/身份键）', async () => {
    const { svc, personRepo, personIdentityRepo } = buildService({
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
          sourceId: 3,
          isShared: 0,
        },
      ],
    });
    const res = await svc.ensurePersonByPhone('138-0013-8000', ' 张三 ');
    expect(res.conflict).toBe(false);
    expect(res.personId).toBe(11);
    expect(res.created).toBe(false);
    expect(personRepo._rows).toHaveLength(1);
    expect(personIdentityRepo._rows).toHaveLength(1);
  });

  it('无命中时新建 base_person + 写 phone 身份键', async () => {
    const { svc, personRepo, personIdentityRepo } = buildService();
    const res = await svc.ensurePersonByPhone('13800138000', '李四', {
      sourceTable: 'user_expert',
      sourceId: 9,
    });
    expect(res.conflict).toBe(false);
    expect(res.created).toBe(true);
    expect(res.personId).toBeGreaterThan(0);
    expect(personRepo._rows).toHaveLength(1);
    expect(personRepo._rows[0]).toMatchObject({
      name: '李四',
      phone: '13800138000',
      phoneKind: 'personal',
      status: 1,
    });
    expect(personIdentityRepo._rows).toHaveLength(1);
    expect(personIdentityRepo._rows[0]).toMatchObject({
      personId: res.personId,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'user_expert',
      sourceId: 9,
      isPrimary: 1,
      verified: 1,
    });
  });

  it('dryRun 不写库，返回虚拟新人员', async () => {
    const { svc, personRepo, personIdentityRepo } = buildService();
    const res = await svc.ensurePersonByPhone('13800138000', '李四', {
      sourceTable: 'user_expert',
      sourceId: 9,
      dryRun: true,
    });
    expect(res.conflict).toBe(false);
    expect(res.created).toBe(true);
    expect(res.personId).toBeNull();
    expect(personRepo._rows).toHaveLength(0);
    expect(personIdentityRepo._rows).toHaveLength(0);
  });

  it('同号命中多个 person → conflict(multi_person)，不自动合并', async () => {
    const { svc, personRepo } = buildService({
      persons: [
        { id: 11, name: '张三', phone: '13800138000', status: 1 },
        { id: 12, name: '张三', phone: '13800138000', status: 1 },
      ],
      personIdentities: [
        {
          id: 1,
          personId: 11,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
        },
        {
          id: 2,
          personId: 12,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 2,
        },
      ],
    });
    const res = await svc.ensurePersonByPhone('13800138000', '张三');
    expect(res.conflict).toBe(true);
    expect(res.reason).toBe('multi_person');
    expect((res.candidates || []).map((c: any) => c.id)).toEqual([11, 12]);
    expect(personRepo._rows).toHaveLength(2);
  });

  it('同号异名 → conflict(name_mismatch)，不自动合并', async () => {
    const { svc, personRepo } = buildService({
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
    const res = await svc.ensurePersonByPhone('13800138000', '李四');
    expect(res.conflict).toBe(true);
    expect(res.reason).toBe('name_mismatch');
    expect(res.candidates).toEqual([expect.objectContaining({ id: 11 })]);
    expect(personRepo._rows).toHaveLength(1);
  });

  it('公用号 / 离职 / 已合并 person → conflict', async () => {
    const shared = buildService({
      persons: [{ id: 11, name: '张三', phone: '13800138000', status: 1 }],
      personIdentities: [
        {
          id: 1,
          personId: 11,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'base_sys_user',
          sourceId: 1,
          isShared: 1,
        },
      ],
    });
    await expect(
      shared.svc.ensurePersonByPhone('13800138000', '张三')
    ).resolves.toMatchObject({ conflict: true, reason: 'shared_phone' });

    const inactive = buildService({
      persons: [{ id: 11, name: '张三', phone: '13800138000', status: 0 }],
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
    await expect(
      inactive.svc.ensurePersonByPhone('13800138000', '张三')
    ).resolves.toMatchObject({ conflict: true, reason: 'inactive_person' });
  });

  it('非法手机号 → conflict(invalid_phone)', async () => {
    const { svc } = buildService();
    await expect(svc.ensurePersonByPhone('123', '张三')).resolves.toMatchObject({
      conflict: true,
      reason: 'invalid_phone',
    });
  });
});

describe('PersonIdentityService.ensureAccountForPerson', () => {
  it('按 personId 命中时 status=1 优先（即使 id 更大）', async () => {
    const { svc } = buildService({
      admins: [
        { id: 5, username: 'a5', phone: '13800138000', status: 0, isDeleted: 0, personId: 11 },
        { id: 6, username: 'a6', phone: '13800138000', status: 1, isDeleted: 0, personId: 11 },
      ],
    });
    const res = await svc.ensureAccountForPerson({ id: 11, name: '张三', phone: '13800138000' });
    expect(res).toMatchObject({ userId: 6, created: false, personId: 11 });
  });

  it('按手机号命中未绑定账号 → 复用并仅空回填 personId', async () => {
    const { svc, adminRepo } = buildService({
      admins: [
        { id: 30, username: '13800138000', phone: '13800138000', status: 1, isDeleted: 0, personId: null },
      ],
    });
    const res = await svc.ensureAccountForPerson({ id: 11, name: '张三', phone: '13800138000' });
    expect(res).toMatchObject({ userId: 30, created: false, personId: 11 });
    expect(adminRepo._rows[0].personId).toBe(11);
    expect(adminRepo._rows).toHaveLength(1);
  });

  it('按手机号命中已绑定其他 person 的账号 → conflict(phone_bound_other_person)，不合并', async () => {
    const { svc, adminRepo } = buildService({
      admins: [
        { id: 30, username: '13800138000', phone: '13800138000', status: 1, isDeleted: 0, personId: 99 },
      ],
    });
    const res = await svc.ensureAccountForPerson({ id: 11, name: '张三', phone: '13800138000' });
    expect(res.conflict).toBe(true);
    expect(res.reason).toBe('phone_bound_other_person');
    expect((res.candidates || []).map((c: any) => c.id)).toEqual([30]);
    expect(adminRepo._rows[0].personId).toBe(99);
  });

  it('无账号 → 新建统一账号：手机号用户名、后 6 位 md5、mustChangePassword=1、主身份 dealerId/brandIds', async () => {
    const { svc, adminRepo } = buildService({
      dealers: [{ id: 7, name: '桥水陕西总代', brandIds: '3,4' }],
    });
    const res = await svc.ensureAccountForPerson(
      { id: 11, name: '张三', phone: '13800138000' },
      {
        identity: {
          identityType: 'DEALER',
          dealerId: 7,
          brandId: 3,
          brandIds: '3,4',
          sourceTable: 'dealer_dealer',
          sourceId: 7,
        },
        isImport: 1,
      }
    );
    expect(res.created).toBe(true);
    expect(res.personId).toBe(11);
    expect(adminRepo._rows).toHaveLength(1);
    const row = adminRepo._rows[0];
    expect(row).toMatchObject({
      id: res.userId,
      username: '13800138000',
      password: md5('138000'),
      passwordV: 1,
      mustChangePassword: 1,
      phone: '13800138000',
      status: 1,
      isDeleted: 0,
      personId: 11,
      dealerId: 7,
      dealerName: '桥水陕西总代',
      brandIds: ['3', '4'],
    });
    // 权限走身份行：不写旧 roleIdList/base_sys_user_role
    expect(row.roleIdList).toBeUndefined();
  });

  it('手机号用户名被占用 → 按品牌前缀生成用户名（门店小写前缀）', async () => {
    const { svc, adminRepo } = buildService({
      admins: [
        { id: 1, username: '13800138000', phone: '13900139000', status: 1, isDeleted: 0 },
      ],
      brands: [{ id: 3, codePrefix: 'ABC' }],
    });
    const res = await svc.ensureAccountForPerson(
      { id: 11, name: '店长', phone: '13800138000' },
      {
        identity: {
          identityType: 'STORE',
          dealerId: 8,
          brandId: 3,
          sourceTable: 'dealer_dealer',
          sourceId: 8,
        },
      }
    );
    expect(res.created).toBe(true);
    const row = adminRepo._rows.find(r => r.id === res.userId);
    expect(row.username).toBe('abc13800138000');
  });

  it('手机号用户名占用且无品牌前缀 → 业务前缀兜底', async () => {
    const { svc, adminRepo } = buildService({
      admins: [
        { id: 1, username: '13800138000', phone: '13900139000', status: 1, isDeleted: 0 },
      ],
    });
    const res = await svc.ensureAccountForPerson(
      { id: 11, name: '美容师', phone: '13800138000' },
      {
        identity: {
          identityType: 'EXPERT',
          dealerId: 8,
          sourceTable: 'user_expert',
          sourceId: 8,
        },
      }
    );
    const row = adminRepo._rows.find(r => r.id === res.userId);
    expect(row.username).toBe('expert_13800138000');
  });

  it('显式 adminUsername 已被占用 → conflict(username_taken)', async () => {
    const { svc } = buildService({
      admins: [
        { id: 1, username: 'boss', phone: '13900139000', status: 1, isDeleted: 0 },
      ],
    });
    const res = await svc.ensureAccountForPerson(
      { id: 11, name: '张三', phone: '13800138000' },
      { username: 'Boss' }
    );
    expect(res.conflict).toBe(true);
    expect(res.reason).toBe('username_taken');
  });

  it('dryRun 不写库', async () => {
    const { svc, adminRepo } = buildService();
    const res = await svc.ensureAccountForPerson(
      { id: 11, name: '张三', phone: '13800138000' },
      { dryRun: true }
    );
    expect(res.created).toBe(true);
    expect(res.userId).toBeNull();
    expect(adminRepo._rows).toHaveLength(0);
  });
});

describe('PersonIdentityService.upsertIdentity', () => {
  it('创建身份行并幂等重跑（不重复、不新增）', async () => {
    const { svc, userIdentityRepo } = buildService();
    const input = {
      identityType: 'STORE',
      roleId: 4,
      dealerId: 100,
      brandId: 2,
      sourceTable: 'dealer_dealer',
      sourceId: 50,
      label: '厦门XX店·店长',
    };
    const r1 = await svc.upsertIdentity(10, input);
    expect(r1.created).toBe(true);
    expect(r1.identityId).toBeGreaterThan(0);
    expect(userIdentityRepo._rows).toHaveLength(1);
    expect(userIdentityRepo._rows[0]).toMatchObject({
      userId: 10,
      identityType: 'STORE',
      roleId: 4,
      dealerId: 100,
      brandId: 2,
      sourceTable: 'dealer_dealer',
      sourceId: 50,
      label: '厦门XX店·店长',
      status: 1,
    });

    const r2 = await svc.upsertIdentity(10, input);
    expect(r2.identityId).toBe(r1.identityId);
    expect(r2.created).toBe(false);
    expect(r2.updated).toBe(false);
    expect(r2.disabledIds).toEqual([]);
    expect(userIdentityRepo._rows).toHaveLength(1);
  });

  it('同键更新字段（label/roleId/启用状态）', async () => {
    const { svc, userIdentityRepo } = buildService();
    const base = {
      identityType: 'DEALER',
      dealerId: 20,
      brandId: 0,
      sourceTable: 'dealer_dealer',
      sourceId: 2,
    };
    const r1 = await svc.upsertIdentity(10, { ...base, roleId: 1, label: '旧名' });
    const r2 = await svc.upsertIdentity(10, {
      ...base,
      roleId: 2,
      label: '新名',
      status: 1,
    });
    expect(r2.identityId).toBe(r1.identityId);
    expect(r2.updated).toBe(true);
    expect(userIdentityRepo._rows).toHaveLength(1);
    expect(userIdentityRepo._rows[0]).toMatchObject({
      roleId: 2,
      label: '新名',
      status: 1,
    });
  });

  it('来源行归属改派（dealerId 变化）→ 停用旧行再建新行，可重复执行', async () => {
    const { svc, userIdentityRepo } = buildService();
    const r1 = await svc.upsertIdentity(10, {
      identityType: 'DEALER',
      dealerId: 100,
      sourceTable: 'dealer_dealer',
      sourceId: 50,
      label: 'A·经销商管理员',
    });
    const r2 = await svc.upsertIdentity(10, {
      identityType: 'DEALER',
      dealerId: 200,
      sourceTable: 'dealer_dealer',
      sourceId: 50,
      label: 'B·经销商管理员',
    });
    expect(r2.created).toBe(true);
    expect(r2.disabledIds).toEqual([r1.identityId]);
    expect(userIdentityRepo._rows).toHaveLength(2);
    const oldRow = userIdentityRepo._rows.find(r => r.id === r1.identityId);
    const newRow = userIdentityRepo._rows.find(r => r.id === r2.identityId);
    expect(oldRow.status).toBe(0);
    expect(newRow).toMatchObject({ dealerId: 200, status: 1 });

    // 重复执行幂等：命中新行，不再停用/新建
    const r3 = await svc.upsertIdentity(10, {
      identityType: 'DEALER',
      dealerId: 200,
      sourceTable: 'dealer_dealer',
      sourceId: 50,
      label: 'B·经销商管理员',
    });
    expect(r3.identityId).toBe(r2.identityId);
    expect(r3.disabledIds).toEqual([]);
    expect(userIdentityRepo._rows).toHaveLength(2);
  });

  it('来源行改派给其他账号 → 停用旧账号身份行', async () => {
    const { svc, userIdentityRepo } = buildService();
    const input = {
      identityType: 'STORE',
      dealerId: 60,
      sourceTable: 'dealer_dealer',
      sourceId: 60,
    };
    const r1 = await svc.upsertIdentity(10, input);
    const r2 = await svc.upsertIdentity(11, input);
    expect(r2.disabledIds).toEqual([r1.identityId]);
    expect(userIdentityRepo._rows.find(r => r.id === r1.identityId).status).toBe(0);
    expect(userIdentityRepo._rows.find(r => r.id === r2.identityId)).toMatchObject({
      userId: 11,
      status: 1,
    });
  });

  it('dryRun 预览：返回将停用的旧行但不写库', async () => {
    const { svc, userIdentityRepo } = buildService();
    const r1 = await svc.upsertIdentity(10, {
      identityType: 'STORE',
      dealerId: 60,
      sourceTable: 'dealer_dealer',
      sourceId: 60,
    });
    const before = userIdentityRepo._rows.length;
    const preview = await svc.upsertIdentity(
      10,
      {
        identityType: 'STORE',
        dealerId: 61,
        sourceTable: 'dealer_dealer',
        sourceId: 60,
      },
      { dryRun: true }
    );
    expect(preview.created).toBe(true);
    expect(preview.identityId).toBeNull();
    expect(preview.disabledIds).toEqual([r1.identityId]);
    expect(userIdentityRepo._rows.length).toBe(before);
    expect(userIdentityRepo._rows[0].status).toBe(1);
  });

  it('非法身份类型返回 conflict(invalid_identity)', async () => {
    const { svc } = buildService();
    const res = await svc.upsertIdentity(10, {
      identityType: 'UNKNOWN',
      sourceTable: 'x',
      sourceId: 1,
    });
    expect(res.conflict).toBe(true);
    expect(res.reason).toBe('invalid_identity');
  });
});

describe('PersonIdentityService.ensurePersonAndAccount 编排', () => {
  it('首次：建人员 + 建统一账号 + 建身份行；二次幂等复用同一 person/user/identity', async () => {
    const { svc, personRepo, adminRepo, userIdentityRepo } = buildService();
    const input = {
      phone: '13800138000',
      name: '张三',
      identity: {
        identityType: 'DEALER' as const,
        roleId: 3,
        dealerId: 5,
        brandId: 1,
        sourceTable: 'dealer_dealer',
        sourceId: 500,
        label: '桥水陕西总代·经销商管理员',
      },
    };
    const r1 = await svc.ensurePersonAndAccount(input);
    expect(r1.conflict).toBe(false);
    expect(r1.personId).toBeGreaterThan(0);
    expect(r1.userId).toBeGreaterThan(0);
    expect(r1.identityId).toBeGreaterThan(0);
    expect(r1.created).toEqual({ person: true, account: true, identity: true });
    expect(r1.mergedTo).toBeNull();
    expect(personRepo._rows).toHaveLength(1);
    expect(adminRepo._rows).toHaveLength(1);
    expect(userIdentityRepo._rows).toHaveLength(1);

    const r2 = await svc.ensurePersonAndAccount(input);
    expect(r2.conflict).toBe(false);
    expect(r2.personId).toBe(r1.personId);
    expect(r2.userId).toBe(r1.userId);
    expect(r2.identityId).toBe(r1.identityId);
    expect(r2.created).toEqual({ person: false, account: false, identity: false });
    expect(personRepo._rows).toHaveLength(1);
    expect(adminRepo._rows).toHaveLength(1);
    expect(userIdentityRepo._rows).toHaveLength(1);
  });

  it('同一手机号跨身份（美容师兼美导）：共用同一人员主档与登录账号，生成两条身份行', async () => {
    const { svc, personRepo, adminRepo, userIdentityRepo } = buildService();
    const rExpert = await svc.ensurePersonAndAccount({
      phone: '13800138000',
      name: '王五',
      identity: {
        identityType: 'EXPERT',
        dealerId: 10,
        sourceTable: 'user_expert',
        sourceId: 1,
        label: '美容师',
      },
    });
    const rGuide = await svc.ensurePersonAndAccount({
      phone: '13800138000',
      name: '王五',
      identity: {
        identityType: 'GUIDE',
        dealerId: 1,
        brandId: 2,
        sourceTable: 'user_guide',
        sourceId: 2,
        label: '美导',
      },
    });
    expect(rExpert.conflict).toBe(false);
    expect(rGuide.conflict).toBe(false);
    expect(rGuide.personId).toBe(rExpert.personId);
    expect(rGuide.userId).toBe(rExpert.userId);
    expect(rGuide.created).toMatchObject({ person: false, account: false, identity: true });
    expect(personRepo._rows).toHaveLength(1);
    expect(adminRepo._rows).toHaveLength(1);
    expect(userIdentityRepo._rows).toHaveLength(2);
    expect(userIdentityRepo._rows.map(r => r.identityType).sort()).toEqual([
      'EXPERT',
      'GUIDE',
    ]);
  });

  it('人员冲突（同号异名）→ 返回 conflict 与 mergedTo，不建账号不写身份', async () => {
    const { svc, adminRepo, userIdentityRepo } = buildService({
      persons: [{ id: 11, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 }],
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
    const res = await svc.ensurePersonAndAccount({
      phone: '13800138000',
      name: '李四',
      identity: {
        identityType: 'EXPERT',
        dealerId: 10,
        sourceTable: 'user_expert',
        sourceId: 1,
      },
    });
    expect(res.conflict).toBe(true);
    expect(res.reason).toBe('name_mismatch');
    expect(res.mergedTo).toBe(11);
    expect(res.userId).toBeNull();
    expect(res.identityId).toBeNull();
    expect(adminRepo._rows).toHaveLength(0);
    expect(userIdentityRepo._rows).toHaveLength(0);
  });

  it('账号冲突（手机号账号已属其他 person）→ conflict 且 mergedTo 指向其 personId', async () => {
    const { svc, personRepo, adminRepo, userIdentityRepo } = buildService({
      persons: [],
      admins: [
        { id: 30, username: '13800138000', phone: '13800138000', status: 1, isDeleted: 0, personId: 88 },
      ],
    });
    const res = await svc.ensurePersonAndAccount({
      phone: '13800138000',
      name: '张三',
      identity: {
        identityType: 'GUIDE',
        dealerId: 1,
        sourceTable: 'user_guide',
        sourceId: 9,
      },
    });
    expect(res.conflict).toBe(true);
    expect(res.reason).toBe('phone_bound_other_person');
    expect(res.mergedTo).toBe(88);
    // 仅新建了人员主档，未建账号/身份（冲突行不合并）
    expect(personRepo._rows).toHaveLength(1);
    expect(adminRepo._rows).toHaveLength(1);
    expect(userIdentityRepo._rows).toHaveLength(0);
  });

  it('dryRun 三步全预览：不写任何表，返回空 id', async () => {
    const { svc, personRepo, adminRepo, userIdentityRepo } = buildService();
    const res = await svc.ensurePersonAndAccount({
      phone: '13800138000',
      name: '张三',
      dryRun: true,
      identity: {
        identityType: 'STORE',
        dealerId: 5,
        sourceTable: 'dealer_dealer',
        sourceId: 5,
      },
    });
    expect(res.conflict).toBe(false);
    expect(res.personId).toBeNull();
    expect(res.userId).toBeNull();
    expect(res.identityId).toBeNull();
    expect(res.created).toEqual({ person: true, account: true, identity: true });
    expect(personRepo._rows).toHaveLength(0);
    expect(adminRepo._rows).toHaveLength(0);
    expect(userIdentityRepo._rows).toHaveLength(0);
  });

  it('assignIdentity 别名与 listByUser 排序', async () => {
    const { svc } = buildService();
    const a = await svc.assignIdentity(9, {
      identityType: 'EXPERT',
      sourceTable: 'user_expert',
      sourceId: 2,
      sort: 20,
    });
    const b = await svc.assignIdentity(9, {
      identityType: 'HQ',
      sourceTable: 'base_sys_user_role',
      sourceId: 1,
      sort: 1,
    });
    const list = await svc.listByUser(9);
    expect(list.map(i => i.id)).toEqual([b.identityId, a.identityId]);
    expect(await svc.listByUser(0)).toEqual([]);
  });
});

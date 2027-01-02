import 'reflect-metadata';
import { BasePersonService } from '../src/modules/base/service/person';
import { StaffStaffService } from '../src/modules/staff/service/info';
import { StaffProvisionService } from '../src/modules/staff/service/provision';
import { OUTBOX_EVENT_TYPES } from '../src/modules/mall/open_mall_contract';
import { createFakeRepo } from './person_test_helpers';

/**
 * 人员主档服务（批 3）与绑定路径写入统一单测（不连库）：
 * 手机号规范化/唯一解析、bindIdentity 唯一性冲突、ensureStaffPerson /
 * ensurePersonForBaseUser 幂等挂接、setPersonStatus 联动停用与事件、
 * bindPhone / provisionByPhone 写身份键。
 */

const buildPersonService = (
  opts: {
    persons?: any[];
    identities?: any[];
    admins?: any[];
    staffs?: any[];
    dealers?: any[];
    experts?: any[];
    guides?: any[];
    wecomMemberDisableService?: any;
  } = {}
) => {
  const svc = new BasePersonService();
  const personRepo = createFakeRepo(opts.persons ?? []);
  const identityRepo = createFakeRepo(opts.identities ?? []);
  const adminRepo = createFakeRepo(opts.admins ?? []);
  const staffRepo = createFakeRepo(opts.staffs ?? []);
  const dealerRepo = createFakeRepo(opts.dealers ?? []);
  const expertRepo = createFakeRepo(opts.experts ?? []);
  const guideRepo = createFakeRepo(opts.guides ?? []);
  const emits: any[] = [];
  const cacheDels: string[] = [];
  const warns: string[] = [];
  (svc as any).personEntity = personRepo;
  (svc as any).identityEntity = identityRepo;
  (svc as any).baseSysUserEntity = adminRepo;
  (svc as any).staffStaffEntity = staffRepo;
  (svc as any).dealerDealerEntity = dealerRepo;
  (svc as any).userExpertEntity = expertRepo;
  (svc as any).userGuideEntity = guideRepo;
  if (opts.wecomMemberDisableService) {
    (svc as any).wecomMemberDisableService = opts.wecomMemberDisableService;
  }
  (svc as any).mallOutboxService = {
    emit: async (p: any) => {
      emits.push(p);
    },
  };
  (svc as any).midwayCache = {
    del: async (k: string) => {
      cacheDels.push(k);
    },
  };
  (svc as any).logger = {
    warn: (...args: any[]) => warns.push(args.map(String).join(' ')),
    info: () => undefined,
    error: () => undefined,
  };
  return {
    svc,
    personRepo,
    identityRepo,
    adminRepo,
    staffRepo,
    dealerRepo,
    expertRepo,
    guideRepo,
    emits,
    cacheDels,
    warns,
  };
};

describe('BasePersonService 手机号解析', () => {
  it('normalizePhone 复用规范化口径（trim/空格/连字符/+86/0086 + 校验）', () => {
    const { svc } = buildPersonService();
    expect(svc.normalizePhone(' +86 138-0013-8000 ')).toBe('13800138000');
    expect(svc.normalizePhone('008613800138000')).toBe('13800138000');
    expect(svc.normalizePhone('12345')).toBeNull();
    expect(svc.normalizePhone('')).toBeNull();
    expect(svc.normalizePhone(null)).toBeNull();
  });

  it('resolvePersonByPhone：唯一在职未合并且非 shared 才命中', async () => {
    const persons = [
      { id: 11, name: '张三', phone: '13800138000', phoneKind: 'personal', status: 1 },
      { id: 12, name: '李四', phone: '13900139000', phoneKind: 'personal', status: 0 },
      { id: 13, name: '王五', phone: '13700137000', phoneKind: 'personal', status: 2, mergedIntoId: 11 },
      { id: 14, name: '赵六', phone: '13600136000', phoneKind: 'shared', status: 1 },
      { id: 15, name: '钱七', phone: '13500135000', phoneKind: 'personal', status: 1 },
      { id: 16, name: '孙八', phone: '13500135000', phoneKind: 'personal', status: 1 },
    ];
    const identities = [
      { id: 1, personId: 11, identityType: 'phone', identityValue: '13800138000', sourceTable: 'base_sys_user', sourceId: 1, isShared: 0 },
      { id: 2, personId: 12, identityType: 'phone', identityValue: '13900139000', sourceTable: 'base_sys_user', sourceId: 2, isShared: 0 },
      { id: 3, personId: 13, identityType: 'phone', identityValue: '13700137000', sourceTable: 'base_sys_user', sourceId: 3, isShared: 0 },
      { id: 4, personId: 14, identityType: 'phone', identityValue: '13600136000', sourceTable: 'base_sys_user', sourceId: 4, isShared: 0 },
      { id: 5, personId: 15, identityType: 'phone', identityValue: '13500135000', sourceTable: 'base_sys_user', sourceId: 5, isShared: 0 },
      { id: 6, personId: 16, identityType: 'phone', identityValue: '13500135000', sourceTable: 'staff_staff', sourceId: 6, isShared: 0 },
      { id: 7, personId: 11, identityType: 'phone', identityValue: '13100131000', sourceTable: 'staff_staff', sourceId: 7, isShared: 1 },
    ];
    const { svc } = buildPersonService({ persons, identities });
    await expect(svc.resolvePersonByPhone('13800138000')).resolves.toMatchObject({
      reason: 'ok',
      person: { id: 11 },
    });
    // 非法手机号
    await expect(svc.resolvePersonByPhone('abc')).resolves.toMatchObject({ reason: 'invalid' });
    // 未命中
    await expect(svc.resolvePersonByPhone('13300133000')).resolves.toMatchObject({ reason: 'not_found' });
    // 离职 status=0
    await expect(svc.resolvePersonByPhone('13900139000')).resolves.toMatchObject({ reason: 'inactive' });
    // 已合并
    await expect(svc.resolvePersonByPhone('13700137000')).resolves.toMatchObject({ reason: 'inactive' });
    // phoneKind=shared
    await expect(svc.resolvePersonByPhone('13600136000')).resolves.toMatchObject({ reason: 'shared' });
    // 命中多个 person
    await expect(svc.resolvePersonByPhone('13500135000')).resolves.toMatchObject({
      reason: 'multi',
      personIds: [15, 16],
    });
    // 身份行 isShared=1
    await expect(svc.resolvePersonByPhone('13100131000')).resolves.toMatchObject({ reason: 'shared' });
  });
});

describe('BasePersonService.bindIdentity 唯一性校验', () => {
  it('写入新身份键（记录 verified / 来源 / isPrimary）', async () => {
    const { svc, identityRepo } = buildPersonService({ persons: [{ id: 20, status: 1 }] });
    const res = await svc.bindIdentity({
      personId: 20,
      identityType: 'phone',
      identityValue: '+86 138-0013-8000',
      sourceTable: 'staff_staff',
      sourceId: 9,
      isPrimary: 1,
      verified: 1,
    });
    expect(res.ok).toBe(true);
    expect(identityRepo._rows).toHaveLength(1);
    expect(identityRepo._rows[0]).toMatchObject({
      personId: 20,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'staff_staff',
      sourceId: 9,
      isPrimary: 1,
      isShared: 0,
      verified: 1,
    });
  });

  it('幂等：同来源同身份键重复写不新增、不报错', async () => {
    const { svc, identityRepo } = buildPersonService({ persons: [{ id: 20, status: 1 }] });
    const input = {
      personId: 20,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'staff_staff',
      sourceId: 9,
      verified: 1,
    };
    await svc.bindIdentity(input);
    const again = await svc.bindIdentity(input);
    expect(again.ok).toBe(true);
    expect(identityRepo._rows).toHaveLength(1);
  });

  it('同 type+value 已被其他 person 绑定 → 冲突返回、不写不覆盖', async () => {
    const { svc, identityRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }, { id: 21, status: 1 }],
      identities: [
        { id: 1, personId: 20, identityType: 'wecom_userid', identityValue: 'wx_zhang', sourceTable: 'staff_staff', sourceId: 1, isShared: 0, verified: 1 },
      ],
    });
    const res = await svc.bindIdentity({
      personId: 21,
      identityType: 'wecom_userid',
      identityValue: 'wx_zhang',
      sourceTable: 'staff_staff',
      sourceId: 2,
      verified: 1,
    });
    expect(res).toMatchObject({ ok: false, reason: 'CONFLICT', conflictPersonIds: [20] });
    expect(identityRepo._rows).toHaveLength(1);
    expect(identityRepo._rows[0].personId).toBe(20);
  });

  it('同一来源键已被其他 person 绑定 → 冲突返回、不覆盖', async () => {
    const { svc, identityRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }, { id: 21, status: 1 }],
      identities: [
        { id: 1, personId: 20, identityType: 'phone', identityValue: '13800138000', sourceTable: 'staff_staff', sourceId: 9, isShared: 0, verified: 1 },
      ],
    });
    const res = await svc.bindIdentity({
      personId: 21,
      identityType: 'phone',
      identityValue: '13800138000',
      sourceTable: 'staff_staff',
      sourceId: 9,
      verified: 1,
    });
    expect(res).toMatchObject({ ok: false, reason: 'CONFLICT', conflictPersonIds: [20] });
    expect(identityRepo._rows).toHaveLength(1);
  });

  it('非法手机号 / 占位 unionid / 缺来源 → INVALID，不写', async () => {
    const { svc, identityRepo } = buildPersonService({ persons: [{ id: 20, status: 1 }] });
    await expect(
      svc.bindIdentity({
        personId: 20,
        identityType: 'phone',
        identityValue: '12345',
        sourceTable: 'staff_staff',
        sourceId: 9,
      })
    ).resolves.toMatchObject({ ok: false, reason: 'INVALID' });
    await expect(
      svc.bindIdentity({
        personId: 20,
        identityType: 'unionid',
        identityValue: 'admin-1',
        sourceTable: 'staff_staff',
        sourceId: 9,
      })
    ).resolves.toMatchObject({ ok: false, reason: 'INVALID' });
    await expect(
      svc.bindIdentity({
        personId: 20,
        identityType: 'phone',
        identityValue: '13800138000',
        sourceTable: '',
        sourceId: 9,
      })
    ).resolves.toMatchObject({ ok: false, reason: 'INVALID' });
    expect(identityRepo._rows).toHaveLength(0);
  });

  it('getIdentityPersonIds 返回全部绑定 personId', async () => {
    const { svc } = buildPersonService({
      identities: [
        { id: 1, personId: 20, identityType: 'wecom_userid', identityValue: 'wx_1', sourceTable: 'staff_staff', sourceId: 1 },
        { id: 2, personId: 21, identityType: 'wecom_userid', identityValue: 'wx_1', sourceTable: 'base_sys_user', sourceId: 2 },
      ],
    });
    await expect(svc.getIdentityPersonIds('wecom_userid', 'wx_1')).resolves.toEqual([20, 21]);
    await expect(svc.getIdentityPersonIds('wecom_userid', '')).resolves.toEqual([]);
  });
});

describe('BasePersonService.ensureStaffPerson 幂等挂接', () => {
  it('已有 personId 直接返回，不新建不写库', async () => {
    const { svc, personRepo, staffRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      staffs: [{ id: 9, personId: 20, phone: '13800138000', status: 1, isDeleted: 0 }],
    });
    await expect(svc.ensureStaffPerson(staffRepo._rows[0])).resolves.toBe(20);
    expect(personRepo._rows).toHaveLength(1);
    expect(personRepo._calls.save).toHaveLength(0);
  });

  it('adminId → base_sys_user.personId 直挂', async () => {
    const { svc, personRepo, adminRepo, staffRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [{ id: 5, personId: 20 }],
      staffs: [{ id: 9, adminId: 5, phone: '', status: 1 }],
    });
    await expect(svc.ensureStaffPerson(staffRepo._rows[0])).resolves.toBe(20);
    expect(staffRepo._rows[0].personId).toBe(20);
    expect(personRepo._calls.save).toHaveLength(0);
    expect(adminRepo._rows[0].personId).toBe(20);
  });

  it('phone 唯一命中已有 person → 挂接并写 phone identity', async () => {
    const { svc, staffRepo, identityRepo } = buildPersonService({
      persons: [{ id: 20, status: 1, phone: '13800138000' }],
      identities: [
        { id: 1, personId: 20, identityType: 'phone', identityValue: '13800138000', sourceTable: 'base_sys_user', sourceId: 1, isShared: 0 },
      ],
      staffs: [{ id: 9, phone: '13800138000', status: 1 }],
    });
    await expect(svc.ensureStaffPerson(staffRepo._rows[0])).resolves.toBe(20);
    expect(staffRepo._rows[0].personId).toBe(20);
    expect(identityRepo._rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          personId: 20,
          identityType: 'phone',
          identityValue: '13800138000',
          sourceTable: 'staff_staff',
          sourceId: 9,
          verified: 1,
        }),
      ])
    );
  });

  it('phone 无命中 → 新建 person 并绑定；幂等重跑不重复建', async () => {
    const { svc, personRepo, staffRepo } = buildPersonService({
      staffs: [{ id: 9, phone: '13800138000', nickname: '新人', status: 1 }],
    });
    const first = await svc.ensureStaffPerson(staffRepo._rows[0]);
    expect(first).toBeTruthy();
    expect(personRepo._rows).toHaveLength(1);
    expect(personRepo._rows[0]).toMatchObject({
      name: '新人',
      phone: '13800138000',
      phoneKind: 'personal',
      status: 1,
    });
    const again = await svc.ensureStaffPerson(staffRepo._rows[0]);
    expect(again).toBe(first);
    expect(personRepo._rows).toHaveLength(1);
  });

  it('phone 为公用号/多命中 → 不猜不建，返回 null', async () => {
    for (const isShared of [0, 1]) {
      const { svc, personRepo, staffRepo } = buildPersonService({
        persons: [
          { id: 20, status: 1, phone: '13800138000' },
          { id: 21, status: 1, phone: '13800138000' },
        ],
        identities: isShared
          ? [
              { id: 1, personId: 20, identityType: 'phone', identityValue: '13800138000', sourceTable: 'base_sys_user', sourceId: 1, isShared: 1 },
            ]
          : [
              { id: 1, personId: 20, identityType: 'phone', identityValue: '13800138000', sourceTable: 'base_sys_user', sourceId: 1, isShared: 0 },
              { id: 2, personId: 21, identityType: 'phone', identityValue: '13800138000', sourceTable: 'base_sys_user', sourceId: 2, isShared: 0 },
            ],
        staffs: [{ id: 9, phone: '13800138000', status: 1 }],
      });
      await expect(svc.ensureStaffPerson(staffRepo._rows[0])).resolves.toBeNull();
      expect(personRepo._rows).toHaveLength(2);
      expect(staffRepo._rows[0].personId).toBeUndefined();
    }
  });

  it('真实 unionid 唯一命中已有 person → 挂接并写 unionid identity；占位 unionid 不匹配', async () => {
    const { svc, personRepo, staffRepo, identityRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      identities: [
        { id: 1, personId: 20, identityType: 'unionid', identityValue: 'o_real_1', sourceTable: 'base_sys_user', sourceId: 1, isShared: 0 },
      ],
      staffs: [{ id: 9, phone: '', unionid: 'o_real_1', status: 1 }],
    });
    await expect(svc.ensureStaffPerson(staffRepo._rows[0])).resolves.toBe(20);
    expect(staffRepo._rows[0].personId).toBe(20);
    expect(identityRepo._rows.some(r => r.identityType === 'unionid' && r.sourceId === 9)).toBe(true);
    expect(personRepo._rows).toHaveLength(1);

    // 占位 unionid（qywx-）不参与匹配，无 phone 时新建 person
    const second = buildPersonService({
      staffs: [{ id: 10, phone: '', unionid: 'qywx-abc', status: 1 }],
    });
    const pid = await second.svc.ensureStaffPerson(second.staffRepo._rows[0]);
    expect(pid).toBeTruthy();
    expect(second.personRepo._rows[0].phoneKind).toBe('unknown');
    expect(
      second.identityRepo._rows.some(r => r.identityType === 'unionid')
    ).toBe(false);
  });
});

describe('BasePersonService.ensurePersonForBaseUser', () => {
  it('新建 base_sys_user 时建 person 并写 phone identity，回填 admin.personId', async () => {
    const { svc, personRepo, adminRepo, identityRepo } = buildPersonService({
      admins: [{ id: 5, name: '张三', phone: '13800138000', personId: null }],
    });
    const pid = await svc.ensurePersonForBaseUser(adminRepo._rows[0], '13800138000');
    expect(pid).toBe(personRepo._rows[0].id);
    expect(personRepo._rows[0]).toMatchObject({
      name: '张三',
      phone: '13800138000',
      phoneKind: 'personal',
      status: 1,
    });
    expect(adminRepo._rows[0].personId).toBe(pid);
    expect(identityRepo._rows).toEqual([
      expect.objectContaining({
        personId: pid,
        identityType: 'phone',
        identityValue: '13800138000',
        sourceTable: 'base_sys_user',
        sourceId: 5,
        isPrimary: 1,
        verified: 1,
      }),
    ]);
  });

  it('手机号唯一命中已有 person → 直接挂接不新建', async () => {
    const { svc, personRepo, adminRepo } = buildPersonService({
      persons: [{ id: 20, status: 1, phone: '13800138000' }],
      identities: [
        { id: 1, personId: 20, identityType: 'phone', identityValue: '13800138000', sourceTable: 'base_sys_user', sourceId: 1, isShared: 0 },
      ],
      admins: [{ id: 5, name: '张三', phone: '13800138000', personId: null }],
    });
    await expect(
      svc.ensurePersonForBaseUser(adminRepo._rows[0], '13800138000')
    ).resolves.toBe(20);
    expect(personRepo._rows).toHaveLength(1);
    expect(adminRepo._rows[0].personId).toBe(20);
  });

  it('公用号不自动合并，返回 null 且不写 personId', async () => {
    const { svc, personRepo, adminRepo } = buildPersonService({
      identities: [
        { id: 1, personId: 20, identityType: 'phone', identityValue: '13800138000', sourceTable: 'base_sys_user', sourceId: 1, isShared: 1 },
      ],
      persons: [{ id: 20, status: 1 }],
      admins: [{ id: 5, name: '门店', phone: '13800138000', personId: null }],
    });
    await expect(
      svc.ensurePersonForBaseUser(adminRepo._rows[0], '13800138000')
    ).resolves.toBeNull();
    expect(personRepo._rows).toHaveLength(1);
    expect(adminRepo._rows[0].personId).toBeNull();
  });
});

describe('BasePersonService.setPersonStatus 联动', () => {
  it('非法状态 / 不存在 person 抛业务异常', async () => {
    const { svc } = buildPersonService({ persons: [{ id: 20, status: 1 }] });
    await expect(svc.setPersonStatus(20, 9)).rejects.toThrow('人员状态不合法');
    await expect(svc.setPersonStatus(999, 0)).rejects.toThrow('人员主档不存在');
  });

  it('置在职(1)只更新 person 状态，不停用不派发事件', async () => {
    const { svc, personRepo, adminRepo, staffRepo, emits } = buildPersonService({
      persons: [{ id: 20, status: 0 }],
      admins: [{ id: 5, personId: 20, status: 1 }],
      staffs: [{ id: 9, personId: 20, adminId: 5, status: 1 }],
    });
    const res = await svc.setPersonStatus(20, 1);
    expect(res).toMatchObject({ personId: 20, status: 1, adminIds: [], staffIds: [] });
    expect(personRepo._rows[0].status).toBe(1);
    expect(adminRepo._rows[0].status).toBe(1);
    expect(staffRepo._rows[0].status).toBe(1);
    expect(emits).toHaveLength(0);
  });

  it('置离职/停用(0)：联动停用该 person 下 staff_staff、base_sys_user 并发送 staff.deactivated', async () => {
    const { svc, personRepo, adminRepo, staffRepo, cacheDels, emits } =
      buildPersonService({
        persons: [{ id: 20, status: 1 }],
        admins: [
          { id: 5, personId: 20, status: 1, dealerId: 7, phone: '13800138000' },
          { id: 6, personId: 99, status: 1 },
        ],
        dealers: [{ id: 7, brandIds: ['1', '2'] }],
        staffs: [
          { id: 9, personId: 20, adminId: 5, status: 1, phone: '' },
          { id: 10, personId: null, adminId: 5, status: 1, phone: '13900139000' },
          { id: 11, personId: null, adminId: 6, status: 1, phone: '13700137000' },
          { id: 12, personId: 20, adminId: 5, status: 0, phone: '13600136000' },
        ],
      });
    const res = await svc.setPersonStatus(20, 0);
    expect(personRepo._rows.find((p: any) => p.id === 20).status).toBe(0);
    expect(res.adminIds).toEqual([5]);
    expect(res.staffIds.sort((a, b) => a - b)).toEqual([9, 10, 12]);
    // 该 person 下 staff 与 adminId=5 名下 staff 全部停用；其他管理员名下不受影响
    expect(staffRepo._rows.filter((s: any) => [9, 10, 12].includes(s.id)).every((s: any) => s.status === 0)).toBe(true);
    expect(staffRepo._rows.find((s: any) => s.id === 11).status).toBe(1);
    expect(adminRepo._rows.find((a: any) => a.id === 5).status).toBe(0);
    expect(adminRepo._rows.find((a: any) => a.id === 6).status).toBe(1);
    // 清理管理端 token 缓存
    expect(cacheDels).toEqual(['admin:token:5']);
    // staff.deactivated 事件按 staffExtId + brandId(staff 侧 dealer 品牌首位) + phone
    expect(res.emittedStaffIds.sort((a, b) => a - b)).toEqual([9, 10, 12]);
    expect(emits).toHaveLength(3);
    const e9 = emits.find(e => e.relatedId === 9);
    expect(e9).toMatchObject({
      type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
      brandId: 1,
      relatedType: 'staff_staff',
      relatedId: 9,
      payload: { brandId: 1, staffExtId: 9, phone: '13800138000' },
    });
    const e10 = emits.find(e => e.relatedId === 10);
    // 旧字段不变；新可选身份键：personExtId=主档 id，无关联美容师/企微时为空数组
    expect(e10.payload).toEqual({
      brandId: 1,
      staffExtId: 10,
      phone: '13900139000',
      personExtId: 20,
      expertExtIds: [],
      wecomUserids: [],
    });
    expect(e9.dedupeKey).toContain('staff-deactivated-9-');
  });

  it('置离职(0)：payload 补 personExtId / expertExtIds(两条来源,去重升序,排除已删除) / wecomUserids(staff+admin 去重)', async () => {
    const { svc, emits } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [
        {
          id: 5,
          personId: 20,
          status: 1,
          dealerId: 7,
          phone: '13800138000',
          qywxUserId: 'wx_admin_5',
        },
      ],
      dealers: [{ id: 7, brandIds: ['1'] }],
      staffs: [
        {
          id: 9,
          personId: 20,
          adminId: 5,
          status: 1,
          phone: '13800138000',
          qywxUserId: 'wx_staff_9',
        },
        {
          id: 10,
          personId: null,
          adminId: 5,
          status: 1,
          phone: '13900139000',
          qywxUserId: 'wx_admin_5', // 与管理员重复
        },
      ],
      experts: [
        // 来源一：personId 命中（两条，乱序 id 验证升序）
        { id: 42, personId: 20, adminUserId: null, isDeleted: 0 },
        { id: 31, personId: 20, adminUserId: null, isDeleted: null },
        // 来源二：adminUserId 命中
        { id: 50, personId: null, adminUserId: 5, isDeleted: 0 },
        // 已删除：排除
        { id: 60, personId: 20, adminUserId: null, isDeleted: 1 },
        { id: 61, personId: null, adminUserId: 5, isDeleted: 1 },
        // 无关人员：排除
        { id: 70, personId: 99, adminUserId: 66, isDeleted: 0 },
      ],
    });
    const res = await svc.setPersonStatus(20, 0);
    expect(res.emittedStaffIds.sort((a, b) => a - b)).toEqual([9, 10]);
    expect(emits).toHaveLength(2);
    for (const e of emits) {
      expect(e.type).toBe(OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED);
      expect(e.payload).toMatchObject({
        brandId: 1,
        personExtId: 20,
        expertExtIds: [31, 42, 50],
        wecomUserids: ['wx_staff_9', 'wx_admin_5'],
      });
    }
    // 旧字段保持不变
    expect(emits.find(e => e.relatedId === 9).payload).toMatchObject({
      brandId: 1,
      staffExtId: 9,
      phone: '13800138000',
    });
    expect(emits.find(e => e.relatedId === 10).payload).toMatchObject({
      brandId: 1,
      staffExtId: 10,
      phone: '13900139000',
    });
  });

  it('置离职(0)：无关联美容师/企微成员时新身份键安全为空数组', async () => {
    const { svc, emits } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [{ id: 5, personId: 20, status: 1 }],
      staffs: [{ id: 9, personId: 20, adminId: 5, status: 1, phone: '' }],
      experts: [
        { id: 42, personId: 99, adminUserId: 66, isDeleted: 0 },
      ],
    });
    await svc.setPersonStatus(20, 0);
    expect(emits).toHaveLength(1);
    expect(emits[0].payload).toEqual({
      brandId: 0,
      staffExtId: 9,
      phone: '',
      personExtId: 20,
      expertExtIds: [],
      wecomUserids: [],
    });
  });

  it('事件发送失败不阻断停用', async () => {
    const { svc, personRepo, staffRepo, adminRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [{ id: 5, personId: 20, status: 1 }],
      staffs: [{ id: 9, personId: 20, adminId: 5, status: 1, phone: '' }],
    });
    (svc as any).mallOutboxService = {
      emit: async () => {
        throw new Error('outbox down');
      },
    };
    const res = await svc.setPersonStatus(20, 0);
    expect(res.status).toBe(0);
    expect(personRepo._rows[0].status).toBe(0);
    expect(adminRepo._rows[0].status).toBe(0);
    expect(staffRepo._rows[0].status).toBe(0);
    expect(res.emittedStaffIds).toEqual([]);
  });

  it('置离职(0)：无 staff_staff 行也发一条 staff.deactivated（省略 staffExtId，带身份键）', async () => {
    const { svc, emits } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [
        {
          id: 5,
          personId: 20,
          status: 1,
          dealerId: 7,
          phone: '13800138000',
          qywxUserId: 'wx_admin_5',
        },
      ],
      dealers: [{ id: 7, brandIds: ['2', '3'] }],
      staffs: [],
      experts: [
        { id: 42, personId: 20, adminUserId: null, isDeleted: 0 },
        { id: 50, personId: null, adminUserId: 5, isDeleted: 0 },
        { id: 60, personId: 20, adminUserId: null, isDeleted: 1 },
      ],
    });
    const res = await svc.setPersonStatus(20, 0);
    expect(res.emittedStaffIds).toEqual([]);
    expect(emits).toHaveLength(1);
    expect(emits[0]).toMatchObject({
      type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
      brandId: 2,
      relatedType: 'base_person',
      relatedId: 20,
    });
    expect(emits[0].dedupeKey).toMatch(/^staff-deactivated-person-20-\d+$/);
    expect(emits[0].payload).toEqual({
      brandId: 2,
      phone: '13800138000',
      personExtId: 20,
      expertExtIds: [42, 50],
      wecomUserids: ['wx_admin_5'],
    });
    expect(emits[0].payload).not.toHaveProperty('staffExtId');
  });

  it('置离职(0)：空身份人员（无 admin/staff/expert/guide）也发一条事件且不报错', async () => {
    const { svc, emits } = buildPersonService({
      persons: [{ id: 30, status: 1 }],
    });
    const res = await svc.setPersonStatus(30, 0);
    expect(res.status).toBe(0);
    expect(res.adminIds).toEqual([]);
    expect(res.staffIds).toEqual([]);
    expect(emits).toHaveLength(1);
    expect(emits[0]).toMatchObject({
      type: OUTBOX_EVENT_TYPES.STAFF_DEACTIVATED,
      brandId: 0,
      relatedType: 'base_person',
      relatedId: 30,
    });
    expect(emits[0].payload).toEqual({
      brandId: 0,
      phone: '',
      personExtId: 30,
      expertExtIds: [],
      wecomUserids: [],
    });
    expect(emits[0].payload).not.toHaveProperty('staffExtId');
  });

  it('置离职(0)：停用企微成员 enable=0 并汇总成功/失败，失败不阻断离职', async () => {
    const calls: any[] = [];
    const wecomMock = {
      disableMembers: jest.fn(async (userids: string[]) => {
        calls.push(userids);
        return {
          disabled: ['wx_staff_9'],
          failures: [
            { userid: 'wx_admin_5', reason: 'errcode=60111 errmsg=userid not found', errcode: 60111 },
          ],
        };
      }),
    };
    const { svc, personRepo, adminRepo, staffRepo, emits } =
      buildPersonService({
        persons: [{ id: 20, status: 1 }],
        admins: [
          {
            id: 5,
            personId: 20,
            status: 1,
            dealerId: 7,
            phone: '13800138000',
            qywxUserId: 'wx_admin_5',
          },
        ],
        dealers: [{ id: 7, brandIds: ['1'] }],
        staffs: [
          {
            id: 9,
            personId: 20,
            adminId: 5,
            status: 1,
            phone: '13800138000',
            qywxUserId: 'wx_staff_9',
          },
        ],
        wecomMemberDisableService: wecomMock,
      });
    const res = await svc.setPersonStatus(20, 0);
    expect(calls).toEqual([['wx_staff_9', 'wx_admin_5']]);
    expect(res.wecomDisabledUserids).toEqual(['wx_staff_9']);
    expect(res.wecomDisableFailures).toEqual([
      { userid: 'wx_admin_5', reason: 'errcode=60111 errmsg=userid not found', errcode: 60111 },
    ]);
    // 本地离职仍完成
    expect(personRepo._rows[0].status).toBe(0);
    expect(adminRepo._rows[0].status).toBe(0);
    expect(staffRepo._rows[0].status).toBe(0);
    expect(emits).toHaveLength(1);
  });

  it('置离职(0)：企微停用抛异常不阻断本地离职，失败汇总到返回字段', async () => {
    const wecomMock = {
      disableMembers: jest.fn(async () => {
        throw new Error('wecom down');
      }),
    };
    const { svc, personRepo, adminRepo, staffRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [
        {
          id: 5,
          personId: 20,
          status: 1,
          phone: '13800138000',
          qywxUserId: 'wx_admin_5',
        },
      ],
      staffs: [
        {
          id: 9,
          personId: 20,
          adminId: 5,
          status: 1,
          phone: '13800138000',
          qywxUserId: 'wx_staff_9',
        },
      ],
      wecomMemberDisableService: wecomMock,
    });
    const res = await svc.setPersonStatus(20, 0);
    expect(res.status).toBe(0);
    expect(res.wecomDisabledUserids).toEqual([]);
    expect(res.wecomDisableFailures).toHaveLength(2);
    expect(res.wecomDisableFailures.map((x: any) => x.userid).sort()).toEqual([
      'wx_admin_5',
      'wx_staff_9',
    ]);
    expect(personRepo._rows[0].status).toBe(0);
    expect(adminRepo._rows[0].status).toBe(0);
    expect(staffRepo._rows[0].status).toBe(0);
  });

  it('置离职(0)：user_expert/user_guide status=0 且刷新 updateTime（personId 与 adminUserId 两条路径，排除已删除）', async () => {
    const { svc, expertRepo, guideRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [
        { id: 5, personId: 20, status: 1, dealerId: 7, phone: '13800138000' },
      ],
      dealers: [{ id: 7, brandIds: ['1'] }],
      staffs: [{ id: 9, personId: 20, adminId: 5, status: 1, phone: '' }],
      experts: [
        { id: 31, personId: 20, adminUserId: null, status: 1, isDeleted: null, updateTime: '2026-01-01 00:00:00' },
        { id: 42, personId: null, adminUserId: 5, status: 1, isDeleted: 0, updateTime: '2026-01-01 00:00:00' },
        { id: 60, personId: 20, adminUserId: null, status: 1, isDeleted: 1, updateTime: '2026-01-01 00:00:00' },
        { id: 70, personId: 99, adminUserId: 66, status: 1, isDeleted: 0, updateTime: '2026-01-01 00:00:00' },
      ],
      guides: [
        { id: 11, personId: 20, adminUserId: null, status: 1, isDeleted: 0, updateTime: '2026-01-01 00:00:00' },
        { id: 12, personId: null, adminUserId: 5, status: 1, isDeleted: null, updateTime: '2026-01-01 00:00:00' },
        { id: 13, personId: 20, adminUserId: null, status: 1, isDeleted: 1, updateTime: '2026-01-01 00:00:00' },
        { id: 14, personId: 88, adminUserId: 77, status: 1, isDeleted: 0, updateTime: '2026-01-01 00:00:00' },
      ],
    });
    await svc.setPersonStatus(20, 0);
    const e31 = expertRepo._rows.find((r: any) => r.id === 31);
    const e42 = expertRepo._rows.find((r: any) => r.id === 42);
    expect(e31.status).toBe(0);
    expect(e42.status).toBe(0);
    expect(e31.updateTime).toBeInstanceOf(Date);
    expect(e42.updateTime).toBeInstanceOf(Date);
    expect(e31.updateTime.toISOString()).not.toBe(
      new Date('2026-01-01 00:00:00').toISOString()
    );
    // 已删除与无关行不变
    expect(expertRepo._rows.find((r: any) => r.id === 60).status).toBe(1);
    expect(expertRepo._rows.find((r: any) => r.id === 70).status).toBe(1);
    const g11 = guideRepo._rows.find((r: any) => r.id === 11);
    const g12 = guideRepo._rows.find((r: any) => r.id === 12);
    expect(g11.status).toBe(0);
    expect(g12.status).toBe(0);
    expect(g11.updateTime).toBeInstanceOf(Date);
    expect(g12.updateTime).toBeInstanceOf(Date);
    expect(guideRepo._rows.find((r: any) => r.id === 13).status).toBe(1);
    expect(guideRepo._rows.find((r: any) => r.id === 14).status).toBe(1);
    // 再次离职幂等：状态仍为 0，不报错
    const res2 = await svc.setPersonStatus(20, 0);
    expect(res2.status).toBe(0);
    expect(expertRepo._rows.find((r: any) => r.id === 31).status).toBe(0);
    expect(guideRepo._rows.find((r: any) => r.id === 11).status).toBe(0);
  });
});

describe('绑定路径写人员主档身份键', () => {
  it('StaffStaffService.bindPhone 更新手机号并写 PHONE identity', async () => {
    const svc = new StaffStaffService();
    const staffRepo = createFakeRepo([
      { id: 3, phone: '', personId: null, isDeleted: 0, status: 1, unionid: '' },
    ]);
    const ensured: any[] = [];
    const binds: any[] = [];
    (svc as any).staffStaffEntity = staffRepo;
    (svc as any).staffWxService = {
      getPhoneNumber: async () => ({ phoneNumber: '13800138000' }),
    };
    (svc as any).basePersonService = {
      ensureStaffPerson: async (staff: any) => {
        ensured.push(staff);
        return 20;
      },
      bindIdentity: async (input: any) => {
        binds.push(input);
        return { ok: true };
      },
    };
    const res = await svc.bindPhone(3, 'phone-code');
    expect(res).toEqual({ phoneNumber: '13800138000' });
    expect(staffRepo._rows[0].phone).toBe('13800138000');
    expect(ensured).toEqual([
      expect.objectContaining({ id: 3, phone: '13800138000' }),
    ]);
    expect(binds).toEqual([
      {
        personId: 20,
        identityType: 'phone',
        identityValue: '13800138000',
        sourceTable: 'staff_staff',
        sourceId: 3,
        isPrimary: 1,
        verified: 1,
      },
    ]);
  });

  it('bindPhone 写身份键冲突/异常不阻断手机号绑定', async () => {
    const svc = new StaffStaffService();
    const staffRepo = createFakeRepo([
      { id: 3, phone: '', personId: 20, isDeleted: 0, status: 1 },
    ]);
    (svc as any).staffStaffEntity = staffRepo;
    (svc as any).staffWxService = {
      getPhoneNumber: async () => ({ phoneNumber: '13800138000' }),
    };
    (svc as any).basePersonService = {
      ensureStaffPerson: async () => 20,
      bindIdentity: async () => ({
        ok: false,
        reason: 'CONFLICT',
        conflictPersonIds: [99],
      }),
    };
    await expect(svc.bindPhone(3, 'code')).resolves.toEqual({
      phoneNumber: '13800138000',
    });
    expect(staffRepo._rows[0].phone).toBe('13800138000');

    // ensureStaffPerson 抛错也不阻断
    (svc as any).basePersonService.ensureStaffPerson = async () => {
      throw new Error('db glitch');
    };
    staffRepo._rows[0].personId = null;
    await expect(svc.bindPhone(3, 'code')).resolves.toEqual({
      phoneNumber: '13800138000',
    });
  });

  const buildProvisionService = () => {
    const svc = new StaffProvisionService();
    const adminRepo = createFakeRepo([]);
    const guideRepo = createFakeRepo([
      {
        id: 1,
        guideCode: 'G001',
        name: '美导一',
        phone: '13800138000',
        status: 1,
        isDeleted: 0,
        dealerId: 2,
        dealerName: '一号店',
        adminUserId: null,
      },
    ]);
    const expertRepo = createFakeRepo([]);
    const roleRepo = createFakeRepo([]);
    const userRoleRepo = createFakeRepo([]);
    (svc as any).baseSysUserEntity = adminRepo;
    (svc as any).baseGuideEntity = guideRepo;
    (svc as any).guideEntity = guideRepo;
    (svc as any).expertEntity = expertRepo;
    (svc as any).baseSysRoleEntity = roleRepo;
    (svc as any).baseSysUserRoleEntity = userRoleRepo;
    (svc as any).staffScopeService = {};
    return { svc, adminRepo, guideRepo };
  };

  it('StaffProvisionService.provisionByPhone 新建管理员时建/挂 person 并写 phone identity', async () => {
    const { svc, adminRepo } = buildProvisionService();
    const ensured: any[] = [];
    (svc as any).basePersonService = {
      ensurePersonForBaseUser: async (admin: any, phone: string) => {
        ensured.push({ admin, phone });
        await adminRepo.update({ id: admin.id }, { personId: 20 });
        return 20;
      },
    };
    const res = await svc.provisionByPhone('13800138000');
    expect(res).toMatchObject({ created: true, source: 'guide' });
    expect(ensured).toHaveLength(1);
    expect(ensured[0].phone).toBe('13800138000');
    expect(ensured[0].admin).toMatchObject({
      username: 'guide_G001',
      phone: '13800138000',
    });
    expect(adminRepo._rows[0].personId).toBe(20);
  });

  it('provisionByPhone 挂接 person 失败不阻断供给旧流程', async () => {
    const { svc, adminRepo } = buildProvisionService();
    (svc as any).basePersonService = {
      ensurePersonForBaseUser: async () => {
        throw new Error('person down');
      },
    };
    const res = await svc.provisionByPhone('13800138000');
    expect(res).toMatchObject({ created: true, source: 'guide' });
    expect(adminRepo._rows).toHaveLength(1);
  });

  it('provisionByPhone 已有同手机号账号：不重复建号，但回填档案 adminUserId/personId 并写 GUIDE 身份', async () => {
    const { svc, adminRepo, guideRepo } = buildProvisionService();
    adminRepo._rows.push({
      id: 50,
      username: 'exist',
      phone: '13800138000',
      isDeleted: 0,
      status: 1,
    });
    const ensured: any[] = [];
    (svc as any).basePersonService = {
      ensurePersonForBaseUser: async (admin: any, phone: string) => {
        ensured.push({ admin, phone });
        await adminRepo.update({ id: admin.id }, { personId: 20 });
        return 20;
      },
    };
    const identityCalls: any[] = [];
    (svc as any).personIdentityService = {
      upsertIdentity: async (userId: number, input: any) => {
        identityCalls.push({ userId, input });
        return { identityId: 301 };
      },
    };
    await expect(svc.provisionByPhone('13800138000')).resolves.toMatchObject({
      adminId: 50,
      created: false,
    });
    // 早退 bug 修复：命中已有账号也须回填 person（挂接人员主档）与档案字段
    expect(ensured).toHaveLength(1);
    expect(ensured[0].admin).toMatchObject({ id: 50 });
    expect(adminRepo._rows).toHaveLength(1);
    expect(guideRepo._rows[0].adminUserId).toBe(50);
    expect(guideRepo._rows[0].personId).toBe(20);
    // 写/补 GUIDE 业务身份行
    expect(identityCalls).toHaveLength(1);
    expect(identityCalls[0].userId).toBe(50);
    expect(identityCalls[0].input).toMatchObject({
      identityType: 'GUIDE',
      sourceTable: 'user_guide',
      sourceId: 1,
      dealerId: 2,
      label: '美导',
    });
  });

  it('provisionByPhone 已有账号且档案已人工指认：不覆盖 adminUserId（仅空写）', async () => {
    const { svc, adminRepo, guideRepo } = buildProvisionService();
    adminRepo._rows.push({
      id: 50,
      username: 'exist',
      phone: '13800138000',
      isDeleted: 0,
      status: 1,
    });
    guideRepo._rows[0].adminUserId = 77;
    (svc as any).basePersonService = {
      ensurePersonForBaseUser: async (admin: any) => {
        await adminRepo.update({ id: admin.id }, { personId: 20 });
        return 20;
      },
    };
    (svc as any).personIdentityService = {
      upsertIdentity: async () => ({ identityId: 301 }),
    };
    await svc.provisionByPhone('13800138000');
    expect(guideRepo._rows[0].adminUserId).toBe(77);
    expect(guideRepo._rows[0].personId).toBe(20);
  });

  it('provisionByPhone 已有账号且无启用档案：保持直接返回、不建号不挂人', async () => {
    const { svc, adminRepo, guideRepo } = buildProvisionService();
    guideRepo._rows[0].status = 0; // 档案禁用
    adminRepo._rows.push({
      id: 50,
      username: 'exist',
      phone: '13800138000',
      isDeleted: 0,
      status: 1,
    });
    let ensured = 0;
    (svc as any).basePersonService = {
      ensurePersonForBaseUser: async () => {
        ensured++;
        return 20;
      },
    };
    await expect(svc.provisionByPhone('13800138000')).resolves.toMatchObject({
      adminId: 50,
      created: false,
    });
    expect(ensured).toBe(0);
    expect(adminRepo._rows).toHaveLength(1);
  });

  it('provisionByPhone 新建账号：mustChangePassword=1 且写 EXPERT 身份并回填档案 personId/adminUserId', async () => {
    const { svc, adminRepo, guideRepo } = buildProvisionService();
    guideRepo._rows.length = 0; // 无美导
    const expertRepo = (svc as any).expertEntity;
    expertRepo._rows.push({
      id: 9,
      salerCode: 'E009',
      name: '美容师一',
      phone: '13800138000',
      status: 1,
      isDeleted: 0,
      dealerId: 3,
      dealerName: '二号店',
      adminUserId: null,
      personId: null,
    });
    (svc as any).basePersonService = {
      ensurePersonForBaseUser: async (admin: any) => {
        await adminRepo.update({ id: admin.id }, { personId: 21 });
        return 21;
      },
    };
    const identityCalls: any[] = [];
    (svc as any).personIdentityService = {
      upsertIdentity: async (userId: number, input: any) => {
        identityCalls.push({ userId, input });
        return { identityId: 302 };
      },
    };
    const res = await svc.provisionByPhone('+86 138-0013-8000');
    expect(res).toMatchObject({ created: true, source: 'expert' });
    const admin = adminRepo._rows.find(r => r.id === res.adminId);
    expect(admin.mustChangePassword).toBe(1);
    expect(admin.personId).toBe(21);
    const expert = expertRepo._rows.find(r => r.id === 9);
    expect(expert.adminUserId).toBe(res.adminId);
    expect(expert.personId).toBe(21);
    expect(identityCalls).toHaveLength(1);
    expect(identityCalls[0].input).toMatchObject({
      identityType: 'EXPERT',
      sourceTable: 'user_expert',
      sourceId: 9,
      dealerId: 3,
      label: '美容师',
    });
  });
});

describe('BasePersonService.setPersonStatus 联动美容师档案', () => {
  it('置离职(0)时同步把 personId / adminUserId 命中的 user_expert.status 置 0（排除已删除）', async () => {
    const { svc, expertRepo } = buildPersonService({
      persons: [{ id: 20, status: 1 }],
      admins: [{ id: 5, personId: 20, status: 1, dealerId: 7 }],
      staffs: [{ id: 9, personId: 20, adminId: 5, status: 1 }],
      experts: [
        { id: 1, personId: 20, status: 1, isDeleted: 0 },
        { id: 2, personId: null, adminUserId: 5, status: 1, isDeleted: 1 },
        { id: 3, personId: 99, adminUserId: 88, status: 1, isDeleted: 0 },
      ],
    });
    await svc.setPersonStatus(20, 0);
    expect(expertRepo._rows.find(r => r.id === 1).status).toBe(0);
    // 已删除行不参与停用
    expect(expertRepo._rows.find(r => r.id === 2).status).toBe(1);
    // 无关联的美容师不被影响
    expect(expertRepo._rows.find(r => r.id === 3).status).toBe(1);
  });

  it('置在职(1)不反向启用 user_expert', async () => {
    const { svc, expertRepo } = buildPersonService({
      persons: [{ id: 20, status: 0 }],
      admins: [{ id: 5, personId: 20, status: 0 }],
      experts: [{ id: 1, personId: 20, status: 0, isDeleted: 0 }],
    });
    await svc.setPersonStatus(20, 1);
    expect(expertRepo._rows[0].status).toBe(0);
  });
});

import 'reflect-metadata';
import { BaseSysUserEntity } from '../src/modules/base/entity/sys/user';
import { StaffStaffEntity } from '../src/modules/staff/entity/staff';
import { WecomOrgBackfillService, planOrgBackfill } from '../src/modules/wecomorg/service/backfill';
import { buildWecomOrgModelFromData } from '../src/modules/wecomorg/service/model';

/**
 * 企微 userid 回写 mono 服务单测（内存假仓库 + 假事务，不连库）：
 * 空值更新、相同值幂等、不同值冲突不覆盖、无员工行补占位行（字段与
 * claimWecomIdentityInner 占位行一致）、重复执行零变更、不改其它字段、
 * 预览只读、确认参数与 BACKFILL 日志记录。
 */

function isFindOp(v: any): boolean {
  return Boolean(
    v && typeof v === 'object' && typeof v.type === 'string' && 'value' in v
  );
}

function createMemoryRepo(initial: any[] = [], idStart = 1) {
  const rows = initial.map(r => ({ ...r }));
  let nextId = Math.max(idStart - 1, ...rows.map(r => Number(r.id) || 0)) + 1;

  const matchOne = (row: any, where: any): boolean => {
    if (!where) return true;
    return Object.keys(where).every(k => {
      const cond = where[k];
      if (isFindOp(cond)) {
        if (cond.type === 'in') {
          const list = (cond.value || []).map((x: any) => String(x));
          return list.includes(String(row[k]));
        }
        if (cond.type === 'isNull') return row[k] == null;
        return true;
      }
      return String(row[k] ?? '') === String(cond ?? '');
    });
  };
  const matches = (row: any, where: any): boolean => {
    if (!where) return true;
    if (Array.isArray(where)) return where.some(w => matchOne(row, w));
    return matchOne(row, where);
  };
  const sortRows = (list: any[], order: any) => {
    if (!order) return list;
    const entries = Object.entries(order);
    return [...list].sort((a, b) => {
      for (const [k, dir] of entries) {
        const av = a[k];
        const bv = b[k];
        if (av === bv) continue;
        const cmp = av > bv ? 1 : -1;
        return String(dir).toUpperCase() === 'DESC' ? -cmp : cmp;
      }
      return 0;
    });
  };

  const repo: any = {
    _rows: rows,
    find: jest.fn(async (opts: any = {}) => {
      let list = rows.filter(r => matches(r, opts.where));
      list = sortRows(list, opts.order);
      if (opts.skip || opts.take) {
        list = list.slice(opts.skip || 0, (opts.skip || 0) + (opts.take ?? list.length));
      }
      return list.map(r => ({ ...r }));
    }),
    findOneBy: jest.fn(async (where: any) => {
      const hit = rows.find(r => matches(r, where));
      return hit ? { ...hit } : null;
    }),
    update: jest.fn(async (criteria: any, patch: any) => {
      let affected = 0;
      for (let i = 0; i < rows.length; i++) {
        if (matches(rows[i], criteria)) {
          rows[i] = { ...rows[i], ...patch };
          affected++;
        }
      }
      return { affected };
    }),
    save: jest.fn(async (data: any) => {
      if (data && data.id != null) {
        const idx = rows.findIndex(r => Number(r.id) === Number(data.id));
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...data };
          return { ...rows[idx] };
        }
      }
      const created = { ...data, id: data.id ?? nextId++ };
      rows.push(created);
      return { ...created };
    }),
  };
  return repo;
}

const sampleData = () => ({
  dealers: [
    { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ' },
    { id: 2, name: '经销商', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2' },
  ],
  admins: [
    { id: 10, name: '张三', phone: '13800138000', dealerId: 2, status: 1, isDeleted: 0 },
    { id: 11, name: '张三', phone: '13800138000', dealerId: 2, status: 1, isDeleted: 0 },
    { id: 12, name: '孙七', phone: '13400134000', dealerId: 2, status: 1, isDeleted: 0 },
    { id: 20, name: '王五', phone: '13900139000', dealerId: 2, status: 1, isDeleted: 0 },
  ],
  adminRoles: [],
  experts: [
    {
      id: 30,
      name: '李四',
      phone: '13700137000',
      dealerId: 2,
      storeId: 2,
      status: 1,
      isDeleted: 0,
    },
  ],
  guides: [
    { id: 40, name: '赵六', phone: '13600136000', dealerId: 2, status: 1, isDeleted: 0 },
  ],
  staffs: [],
});

const adminRows = () => [
  {
    id: 10,
    name: '张三',
    username: 'zhangsan',
    phone: '13800138000',
    dealerId: 2,
    status: 1,
    isDeleted: 0,
    qywxUserId: '',
    personId: 500,
    remark: '原备注10',
  },
  {
    id: 11,
    name: '张三',
    username: 'zhangsan2',
    phone: '13800138000',
    dealerId: 2,
    status: 1,
    isDeleted: 0,
    qywxUserId: 'u10',
    personId: 500,
    remark: '原备注11',
  },
  {
    id: 12,
    name: '孙七',
    username: 'sunqi',
    phone: '13400134000',
    dealerId: 2,
    status: 1,
    isDeleted: 0,
    qywxUserId: null,
    personId: 600,
    remark: '原备注12',
  },
  {
    id: 20,
    name: '王五',
    username: 'wangwu',
    phone: '13900139000',
    dealerId: 2,
    status: 1,
    isDeleted: 0,
    qywxUserId: 'legacy_x',
    personId: null,
    remark: '原备注20',
  },
];

const staffRows = () => [
  {
    id: 1,
    openid: 'op1',
    unionid: 'un1',
    avatar: 'a.png',
    gender: 1,
    nickname: '原昵称',
    status: 1,
    phone: '13800138000',
    adminId: 10,
    isDeleted: 0,
    qywxUserId: '',
    personId: null,
  },
  {
    id: 2,
    openid: 'op2',
    unionid: 'un2',
    avatar: '',
    gender: 0,
    nickname: '张三',
    status: 1,
    phone: '13800138000',
    adminId: 11,
    isDeleted: 0,
    qywxUserId: 'u10',
    personId: null,
  },
  {
    id: 3,
    openid: 'op3',
    unionid: 'un3',
    avatar: '',
    gender: 0,
    nickname: '王五',
    status: 1,
    phone: '13900139000',
    adminId: 20,
    isDeleted: 0,
    qywxUserId: 'legacy_staff',
    personId: null,
  },
  // 已删除行应被忽略，不匹配 e30 也不阻止新建占位行
  {
    id: 4,
    openid: 'op4',
    unionid: 'un4',
    avatar: '',
    gender: 0,
    nickname: '已删',
    status: 1,
    phone: '13700137000',
    adminId: null,
    isDeleted: 1,
    qywxUserId: '',
    personId: null,
  },
];

function buildService(overrides: {
  admins?: any[];
  staffs?: any[];
  logs?: any[];
  data?: any;
} = {}) {
  const model = buildWecomOrgModelFromData(overrides.data ?? sampleData());
  const adminRepo = createMemoryRepo(overrides.admins ?? adminRows());
  const staffRepo = createMemoryRepo(overrides.staffs ?? staffRows(), 100);
  const logRepo = createMemoryRepo(overrides.logs ?? []);
  const svc = new WecomOrgBackfillService();
  (svc as any).adminEntity = adminRepo;
  (svc as any).staffEntity = staffRepo;
  (svc as any).logEntity = logRepo;
  (svc as any).modelService = { loadModel: async () => model };
  (svc as any).dataSource = {
    transaction: async (cb: any) => {
      const manager = {
        getRepository: (entity: any) =>
          entity === BaseSysUserEntity ? adminRepo : staffRepo,
      };
      return await cb(manager);
    },
  };
  (svc as any).ctx = { admin: { userId: 7, username: 'admin' } };
  (svc as any).logger = {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  };
  return { svc, adminRepo, staffRepo, logRepo, model };
}

describe('企微 userid 回写：预览计划', () => {
  it('预览只读计算统计与冲突，不改库、不写日志', async () => {
    const { svc, adminRepo, staffRepo, logRepo } = buildService();
    const beforeAdmins = JSON.parse(JSON.stringify(adminRepo._rows));
    const beforeStaff = JSON.parse(JSON.stringify(staffRepo._rows));

    const res: any = await svc.preview();

    expect(res.applied).toBe(false);
    expect(res.stats).toEqual({
      members: 5,
      adminUpdate: 2,
      adminUnchanged: 1,
      adminConflict: 1,
      staffUpdate: 1,
      staffUnchanged: 1,
      staffConflict: 1,
      staffCreate: 3,
      conflicts: 2,
      failures: 0,
    });
    expect(res.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'base_sys_user',
          target: 'base_sys_user#20',
          userid: 'u20',
          current: 'legacy_x',
        }),
        expect.objectContaining({
          scope: 'staff_staff',
          target: 'staff_staff#3',
          userid: 'u20',
          current: 'legacy_staff',
        }),
      ])
    );
    // 新建占位成员清单（无 admin 的 e30/g40，以及有 admin 但无员工行的 u12）
    expect(res.samples.staffCreates.map((x: any) => x.userid).sort()).toEqual([
      'e30',
      'g40',
      'u12',
    ]);
    expect(res.samples.adminUpdates.map((x: any) => x.adminId).sort()).toEqual([
      10, 12,
    ]);
    expect(res.samples.staffUpdates.map((x: any) => x.staffId)).toEqual([1]);

    // 未改任何行、未写日志
    expect(adminRepo._rows).toEqual(beforeAdmins);
    expect(staffRepo._rows).toEqual(beforeStaff);
    expect(logRepo._rows).toHaveLength(0);
    expect(adminRepo.update).not.toHaveBeenCalled();
    expect(staffRepo.update).not.toHaveBeenCalled();
    expect(staffRepo.save).not.toHaveBeenCalled();
  });
});

describe('企微 userid 回写：执行与幂等', () => {
  it('必须携带 confirm: true 才执行回写', async () => {
    const { svc, adminRepo } = buildService();
    await expect(svc.backfill({})).rejects.toThrow(/confirm: true/);
    await expect(svc.backfill({ confirm: 'yes' })).rejects.toThrow(
      /confirm: true/
    );
    expect(adminRepo.update).not.toHaveBeenCalled();
  });

  it('空值更新、相同值幂等、不同值冲突不覆盖、无员工行补占位行、不改其它字段', async () => {
    const { svc, adminRepo, staffRepo, logRepo } = buildService();
    const adminBefore = JSON.parse(JSON.stringify(adminRepo._rows));
    const staffBefore = JSON.parse(JSON.stringify(staffRepo._rows));

    const res: any = await svc.backfill({ confirm: true });

    expect(res.applied).toBe(true);
    expect(res.status).toBe('SUCCESS');
    expect(res.stats).toEqual({
      members: 5,
      adminUpdate: 2,
      adminUnchanged: 1,
      adminConflict: 1,
      staffUpdate: 1,
      staffUnchanged: 1,
      staffConflict: 1,
      staffCreate: 3,
      conflicts: 2,
      failures: 0,
    });

    // 1) base_sys_user：空值写、相同值不动、冲突值保留
    const adminById: Map<number, any> = new Map(
      adminRepo._rows.map((r: any) => [r.id, r])
    );
    expect(adminById.get(10).qywxUserId).toBe('u10');
    expect(adminById.get(11).qywxUserId).toBe('u10');
    expect(adminById.get(12).qywxUserId).toBe('u12');
    expect(adminById.get(20).qywxUserId).toBe('legacy_x');
    // 仅 qywxUserId 变化，其它字段原值不动
    for (const before of adminBefore) {
      const after: any = adminById.get(before.id);
      const { qywxUserId: _a, ...restAfter } = after;
      const { qywxUserId: _b, ...restBefore } = before;
      expect(restAfter).toEqual(restBefore);
    }

    // 2) staff_staff：已有关联行仅更新 qywxUserId，其它字段不动
    const staffById: Map<number, any> = new Map(
      staffRepo._rows.map((r: any) => [r.id, r])
    );
    expect(staffById.get(1).qywxUserId).toBe('u10');
    expect(staffById.get(2).qywxUserId).toBe('u10');
    expect(staffById.get(3).qywxUserId).toBe('legacy_staff');
    for (const before of staffBefore) {
      const after: any = staffById.get(before.id);
      const { qywxUserId: _a, ...restAfter } = after;
      const { qywxUserId: _b, ...restBefore } = before;
      expect(restAfter).toEqual(restBefore);
    }
    expect(staffById.get(1).nickname).toBe('原昵称');
    expect(staffById.get(1).avatar).toBe('a.png');
    expect(staffById.get(1).unionid).toBe('un1');

    // 3) 占位员工端行：字段与 claimWecomIdentityInner 占位行完全一致
    const created = staffRepo._rows.filter((r: any) => Number(r.id) >= 100);
    expect(created).toHaveLength(3);
    const byUnionid: Map<string, any> = new Map(
      created.map((r: any) => [r.unionid, r])
    );
    expect(byUnionid.get('qywx-e30')).toEqual(
      expect.objectContaining({
        openid: '',
        unionid: 'qywx-e30',
        nickname: '李四',
        avatar: '',
        gender: 0,
        phone: '13700137000',
        adminId: null,
        personId: null,
        qywxUserId: 'e30',
        status: 1,
        isDeleted: 0,
      })
    );
    expect(byUnionid.get('qywx-g40')).toEqual(
      expect.objectContaining({
        openid: '',
        unionid: 'qywx-g40',
        nickname: '赵六',
        avatar: '',
        gender: 0,
        phone: '13600136000',
        adminId: null,
        personId: null,
        qywxUserId: 'g40',
        status: 1,
        isDeleted: 0,
      })
    );
    expect(byUnionid.get('qywx-u12')).toEqual(
      expect.objectContaining({
        openid: '',
        unionid: 'qywx-u12',
        nickname: '孙七',
        avatar: '',
        gender: 0,
        phone: '13400134000',
        adminId: 12,
        personId: 600,
        qywxUserId: 'u12',
        status: 1,
        isDeleted: 0,
      })
    );
    // 占位行字段集合与 claimWecomIdentityInner 新建占位行一致
    expect(Object.keys(byUnionid.get('qywx-u12')).sort()).toEqual(
      [
        'adminId',
        'avatar',
        'gender',
        'id',
        'isDeleted',
        'nickname',
        'openid',
        'personId',
        'phone',
        'qywxUserId',
        'status',
        'unionid',
      ].sort()
    );

    // 4) 写 BACKFILL 日志
    expect(logRepo._rows).toHaveLength(1);
    expect(logRepo._rows[0]).toEqual(
      expect.objectContaining({
        type: 'BACKFILL',
        status: 'SUCCESS',
        operatorId: 7,
        operatorName: 'admin',
      })
    );
    expect(logRepo._rows[0].summary.stats.adminUpdate).toBe(2);
    expect(logRepo._rows[0].summary.conflicts).toHaveLength(2);
    expect(logRepo._rows[0].errors).toEqual([]);
    expect(res.logId).toBe(Number(logRepo._rows[0].id));
  });

  it('重复执行第二次零变更（仅剩冲突项），不再新建或覆盖', async () => {
    const { svc, adminRepo, staffRepo } = buildService();
    const first: any = await svc.backfill({ confirm: true });
    expect(first.stats.adminUpdate).toBe(2);
    expect(first.stats.staffUpdate).toBe(1);
    expect(first.stats.staffCreate).toBe(3);

    const adminSnapshot = JSON.parse(JSON.stringify(adminRepo._rows));
    const staffSnapshot = JSON.parse(JSON.stringify(staffRepo._rows));
    adminRepo.update.mockClear();
    staffRepo.update.mockClear();
    staffRepo.save.mockClear();

    const second: any = await svc.backfill({ confirm: true });
    expect(second.status).toBe('SUCCESS');
    expect(second.stats.adminUpdate).toBe(0);
    expect(second.stats.adminUnchanged).toBe(3);
    expect(second.stats.staffUpdate).toBe(0);
    expect(second.stats.staffUnchanged).toBe(5);
    expect(second.stats.staffCreate).toBe(0);
    expect(second.stats.adminConflict).toBe(1);
    expect(second.stats.staffConflict).toBe(1);
    expect(second.stats.conflicts).toBe(2);
    expect(second.stats.failures).toBe(0);

    // 数据库内容与第一次执行后完全一致
    expect(adminRepo._rows).toEqual(adminSnapshot);
    expect(staffRepo._rows).toEqual(staffSnapshot);
    expect(adminRepo.update).not.toHaveBeenCalled();
    expect(staffRepo.update).not.toHaveBeenCalled();
    expect(staffRepo.save).not.toHaveBeenCalled();
  });

  it('员工行同时匹配多个成员（手机号与 adminId 分属不同成员）→ 冲突跳过，不误写', async () => {
    const staffs = [
      ...staffRows(),
      {
        id: 5,
        openid: 'op5',
        unionid: 'un5',
        avatar: '',
        gender: 0,
        nickname: '交叉',
        status: 1,
        // 手机号属于张三(u10)，adminId=20 属于王五(u20)
        phone: '13800138000',
        adminId: 20,
        isDeleted: 0,
        qywxUserId: '',
        personId: null,
      },
    ];
    const { svc, staffRepo } = buildService({ staffs });
    const res: any = await svc.preview();
    expect(res.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'staff_staff',
          target: 'staff_staff#5',
          userid: 'u10/u20',
          reason: expect.stringContaining('同时匹配多个成员'),
        }),
      ])
    );
    expect(res.samples.staffUpdates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ staffId: 1, userid: 'u10' }),
      ])
    );
    expect(res.samples.staffUpdates.map((x: any) => x.staffId)).not.toContain(
      5
    );
    expect(staffRepo._rows.find((r: any) => r.id === 5).qywxUserId).toBe('');
  });

  it('已删除员工行不参与匹配，也不阻止为成员新建占位行', async () => {
    const { svc } = buildService();
    const res: any = await svc.preview();
    // e30 有一条 isDeleted=1 的同手机号员工行，仍应新建占位行
    expect(res.samples.staffCreates.map((x: any) => x.userid)).toContain(
      'e30'
    );
    expect(res.conflicts).toEqual(
      expect.not.arrayContaining([
        expect.objectContaining({ target: 'staff_staff#4' }),
      ])
    );
  });
});

describe('成员写企微成功后自动回填（createMemberBackfiller）', () => {
  function buildBackfiller(overrides: {
    admins?: any[];
    staffs?: any[];
    bindResult?: (input: any) => any;
  } = {}) {
    const model = buildWecomOrgModelFromData(sampleData());
    const adminRepo = createMemoryRepo(overrides.admins ?? adminRows());
    const staffRepo = createMemoryRepo(overrides.staffs ?? staffRows(), 100);
    const bindCalls: any[] = [];
    const warns: string[] = [];
    const svc = new WecomOrgBackfillService();
    (svc as any).adminEntity = adminRepo;
    (svc as any).staffEntity = staffRepo;
    (svc as any).basePersonService = {
      bindIdentity: jest.fn(async (input: any) => {
        bindCalls.push(input);
        return overrides.bindResult
          ? overrides.bindResult(input)
          : { ok: true };
      }),
    };
    (svc as any).logger = {
      info: () => undefined,
      warn: (msg: string) => warns.push(String(msg)),
      error: () => undefined,
    };
    const backfiller = (svc as any).createMemberBackfiller(model);
    return { model, adminRepo, staffRepo, bindCalls, warns, backfiller };
  }

  it('回填 admin/staff qywxUserId 并写 base_person_identity(wecom_userid)，幂等可重复执行', async () => {
    const { model, adminRepo, staffRepo, bindCalls, backfiller } =
      buildBackfiller();
    const memberU10 = model.members.find((m: any) => m.userid === 'u10');
    const first = await backfiller(memberU10, 'created');
    expect(first.conflicts).toEqual([]);
    expect(first.failures).toEqual([]);
    expect(adminRepo._rows.find((r: any) => r.id === 10).qywxUserId).toBe('u10');
    expect(adminRepo._rows.find((r: any) => r.id === 11).qywxUserId).toBe('u10');
    expect(staffRepo._rows.find((r: any) => r.id === 1).qywxUserId).toBe('u10');
    expect(staffRepo._rows.find((r: any) => r.id === 2).qywxUserId).toBe('u10');
    // 冲突行（不同值）不覆盖
    expect(adminRepo._rows.find((r: any) => r.id === 20).qywxUserId).toBe(
      'legacy_x'
    );
    expect(bindCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          personId: 500,
          identityType: 'wecom_userid',
          identityValue: 'u10',
          sourceTable: 'base_sys_user',
          sourceId: 10,
        }),
        expect.objectContaining({
          personId: 500,
          identityType: 'wecom_userid',
          identityValue: 'u10',
          sourceTable: 'staff_staff',
          sourceId: 1,
        }),
      ])
    );

    // 幂等：第二次不产生 update，只做幂等身份键绑定
    adminRepo.update.mockClear();
    staffRepo.update.mockClear();
    const second = await backfiller(memberU10, 'updated');
    expect(second.adminUpdated).toBe(0);
    expect(second.staffUpdated).toBe(0);
    expect(adminRepo.update).not.toHaveBeenCalled();
    expect(staffRepo.update).not.toHaveBeenCalled();
  });

  it('qywxUserId 已有不同值：冲突跳过不覆盖并写 warn 日志', async () => {
    const { model, adminRepo, staffRepo, warns, backfiller } =
      buildBackfiller();
    const memberU20 = model.members.find((m: any) => m.userid === 'u20');
    const res = await backfiller(memberU20, 'updated');
    expect(adminRepo._rows.find((r: any) => r.id === 20).qywxUserId).toBe(
      'legacy_x'
    );
    expect(res.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'base_sys_user',
          target: 'base_sys_user#20',
          userid: 'u20',
          current: 'legacy_x',
        }),
      ])
    );
    expect(warns.some(w => w.includes('自动回填冲突跳过'))).toBe(true);
  });

  it('base_person_identity 冲突：跳过并记冲突，不覆盖', async () => {
    const { model, warns, backfiller } = buildBackfiller({
      bindResult: () => ({
        ok: false,
        reason: 'CONFLICT',
        conflictPersonIds: [999],
      }),
    });
    const memberU12 = model.members.find((m: any) => m.userid === 'u12');
    const res = await backfiller(memberU12, 'created');
    expect(res.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'base_person_identity',
          userid: 'u12',
          current: '999',
        }),
      ])
    );
    expect(warns.some(w => w.includes('自动回填冲突跳过'))).toBe(true);
  });

  it('成员关联多个人员主档：跳过写身份键并记冲突', async () => {
    const admins = adminRows().map(r =>
      r.id === 11 ? { ...r, personId: 501 } : { ...r }
    );
    const { model, bindCalls, backfiller } = buildBackfiller({ admins });
    const memberU10 = model.members.find((m: any) => m.userid === 'u10');
    const res = await backfiller(memberU10, 'updated');
    expect(bindCalls).toEqual([]);
    expect(res.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'base_person_identity',
          userid: 'u10',
          current: '500,501',
        }),
      ])
    );
  });
});


describe('统一身份 P2：多旧账号回写主干优先', () => {
  it('同一成员多个 base_sys_user：主干（min id）排在首位先写必成功，其他旧账号空/相同写、不同冲突', () => {
    const members: any[] = [
      {
        name: '张三',
        phone: '13800138000',
        userid: 'u10',
        deptIds: [2],
        primaryDeptId: 2,
        titles: ['经销商管理员'],
        title: '经销商管理员',
        adminIds: [15, 10, 12],
        expertIds: [],
        guideIds: [],
        staffIds: [],
        identityDetailParts: [],
        deptNames: [],
        deptPaths: [],
        preorder: 0,
      },
    ];
    const adminRows = [
      { id: 10, qywxUserId: '', personId: 100 },
      { id: 12, qywxUserId: 'old-other', personId: 100 },
      { id: 15, qywxUserId: '', personId: null },
    ];
    const plan = planOrgBackfill({ members }, adminRows, []);
    // 主干 min(id)=10 排第一，空值写；15 空值写；12 冲突不覆盖
    expect(plan.adminUpdates.map(u => u.adminId)).toEqual([10, 15]);
    expect(plan.adminUpdates.every(u => u.userid === 'u10')).toBe(true);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts[0]).toMatchObject({
      scope: 'base_sys_user',
      target: 'base_sys_user#12',
      current: 'old-other',
    });
    // 仅新建一条占位员工行（不因多旧账号重复建行），adminId 取主账号 min id
    expect(plan.staffCreates).toHaveLength(1);
    expect(plan.staffCreates[0].adminId).toBe(10);
    expect(plan.staffCreates[0].data.personId).toBe(100);
    expect(plan.staffCreates[0].data.qywxUserId).toBe('u10');
  });

  it('主账号（min id）缺失或已有不同值冲突时，跳过同成员其余旧账号回写', () => {
    const member: any = {
      name: '张三',
      phone: '13800138000',
      userid: 'u10',
      deptIds: [2],
      primaryDeptId: 2,
      titles: [],
      title: '',
      adminIds: [15, 10],
      expertIds: [],
      guideIds: [],
      staffIds: [],
      identityDetailParts: [],
      deptNames: [],
      deptPaths: [],
      preorder: 0,
    };
    // 主账号 10 已有不同值 → 记冲突，15 空值也不写
    const conflictPlan = planOrgBackfill(
      { members: [member] },
      [
        { id: 10, qywxUserId: 'legacy_u10', personId: 100 },
        { id: 15, qywxUserId: '', personId: 100 },
      ],
      []
    );
    expect(conflictPlan.adminUpdates).toEqual([]);
    expect(conflictPlan.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'base_sys_user',
          target: 'base_sys_user#10',
        }),
      ])
    );
    // 主账号 10 行缺失 → 记 ROW_MISSING，15 空值也不写
    const missingPlan = planOrgBackfill(
      { members: [member] },
      [{ id: 15, qywxUserId: '', personId: 100 }],
      []
    );
    expect(missingPlan.adminUpdates).toEqual([]);
    expect(missingPlan.failures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'base_sys_user',
          target: 'base_sys_user#10',
          errcode: 'ROW_MISSING',
        }),
      ])
    );
  });

  it('全量回写同步写入 base_person_identity(wecom_userid)（personId 唯一可确定时）', async () => {
    const { svc } = buildService();
    const calls: any[] = [];
    (svc as any).basePersonService = {
      bindIdentity: jest.fn(async (input: any) => {
        calls.push(input);
        return { ok: true };
      }),
    };
    const res: any = await svc.backfill({ confirm: true });
    expect(res.status).toBe('SUCCESS');
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          personId: 500,
          identityType: 'wecom_userid',
          identityValue: 'u10',
          sourceTable: 'base_sys_user',
          sourceId: 10,
        }),
        expect.objectContaining({
          personId: 500,
          identityType: 'wecom_userid',
          identityValue: 'u10',
          sourceTable: 'staff_staff',
          sourceId: 1,
        }),
        expect.objectContaining({
          personId: 600,
          identityType: 'wecom_userid',
          identityValue: 'u12',
          sourceTable: 'base_sys_user',
          sourceId: 12,
        }),
      ])
    );
  });
});

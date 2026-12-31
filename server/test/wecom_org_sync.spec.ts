import 'reflect-metadata';
import { buildWecomOrgModelFromData } from '../src/modules/wecomorg/service/model';
import {
  buildCleanupNameSet,
  buildModelMemberSets,
  computeDeptDepths,
  deptCleanupReason,
  diffUserFields,
  memberCleanupReason,
  runOrgCleanup,
  runOrgSync,
  sameDepartmentAssignment,
} from '../src/modules/wecomorg/service/sync_engine';
import { WecomOrgApiError } from '../src/modules/wecomorg/service/client';

/**
 * 同步/清理引擎单测（内存版企微通讯录假客户端）：
 * 新建/复用/更新/无变化/手机号冲突跳过/失败记录/预览不写入；
 * 清理候选识别、保护项不删、分批 <=100、从深到浅删除、非空跳过。
 */

class FakeWecomClient {
  depts: any[];
  users: any[];
  nextDeptId: number;
  deleteCalls: number[] = [];
  batchDeleteCalls: string[][] = [];
  updateCalls: any[] = [];
  createUserCalls: any[] = [];
  createDeptCalls: any[] = [];
  updateDeptCalls: any[] = [];
  failCreateDeptNames = new Set<string>();
  failCreateUserIds = new Set<string>();

  constructor(depts: any[] = [], users: any[] = [], nextDeptId = 101) {
    this.depts = depts.map(d => ({ ...d }));
    this.users = users.map(u => ({
      ...u,
      department: [...(u.department || [])],
    }));
    this.nextDeptId = nextDeptId;
  }

  async listDepartments() {
    return this.depts.map(d => ({ ...d }));
  }

  async listUsers() {
    return this.users.map(u => ({ ...u, department: [...u.department] }));
  }

  async createDepartment({ name, parentid, order }: any) {
    this.createDeptCalls.push({ name, parentid, order });
    if (this.failCreateDeptNames.has(name)) {
      throw new WecomOrgApiError('create dept failed', {
        errcode: 60011,
        errmsg: 'no privilege',
        api: '/cgi-bin/department/create',
      });
    }
    const id = this.nextDeptId++;
    this.depts.push({ id, name, parentid });
    return { errcode: 0, id };
  }

  async updateDepartment(payload: any) {
    this.updateDeptCalls.push(payload);
    const hit = this.depts.find(d => Number(d.id) === Number(payload.id));
    if (hit) {
      if (payload.name !== undefined) hit.name = payload.name;
      if (payload.parentid !== undefined) hit.parentid = payload.parentid;
    }
    return { errcode: 0 };
  }

  async deleteDepartment(id: number) {
    this.deleteCalls.push(id);
    this.depts = this.depts.filter(d => Number(d.id) !== Number(id));
    return { errcode: 0 };
  }

  async createUser(payload: any) {
    this.createUserCalls.push(payload);
    if (this.failCreateUserIds.has(payload.userid)) {
      throw new WecomOrgApiError('create user failed', {
        errcode: 60111,
        errmsg: 'userid exists',
      });
    }
    this.users.push({
      ...payload,
      main_department: payload.department[0],
    });
    return { errcode: 0 };
  }

  async updateUser(payload: any) {
    this.updateCalls.push(payload);
    const idx = this.users.findIndex(u => u.userid === payload.userid);
    if (idx >= 0) {
      this.users[idx] = {
        ...this.users[idx],
        ...payload,
        main_department: payload.department[0],
      };
    }
    return { errcode: 0 };
  }

  async batchDeleteUsers(userids: string[]) {
    this.batchDeleteCalls.push([...userids]);
    this.users = this.users.filter(u => !userids.includes(u.userid));
    return { errcode: 0 };
  }
}

const baseData = () => ({
  dealers: [
    { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ' },
    { id: 2, name: '经销商', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2' },
    { id: 3, name: '门店一', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S3' },
  ],
  admins: [
    { id: 10, name: '张三', phone: '13800138000', dealerId: 2, status: 1, isDeleted: 0 },
  ],
  adminRoles: [{ userId: 10, roleId: 1, roleName: '运营' }],
  experts: [
    { id: 103, name: '赵六', phone: '13500135000', storeId: 3, dealerId: 2, adminUserId: null, status: 1, isDeleted: 0 },
    { id: 104, name: '王五', phone: '13900139000', storeId: 3, dealerId: 2, adminUserId: null, status: 1, isDeleted: 0 },
  ],
  guides: [
    { id: 201, name: '钱七', phone: '13300133000', dealerId: 2, adminUserId: null, status: 1, isDeleted: 0 },
  ],
  staffs: [],
});

describe('差异计算辅助函数', () => {
  it('部门分配比较与成员字段差异（仅 name/mobile/position）', () => {
    expect(
      sameDepartmentAssignment([3, 2], { department: [2, 3], main_department: 3 })
    ).toBe(true);
    expect(
      sameDepartmentAssignment([3, 2], { department: [2, 3], main_department: 2 })
    ).toBe(false);
    expect(sameDepartmentAssignment([2], { department: [2, 3] })).toBe(false);
    expect(
      diffUserFields(
        { name: '张三', phone: '13800138000', title: '运营' },
        { name: '张三', mobile: '13800138000', position: '旧职务' }
      )
    ).toEqual(['position']);
    expect(
      diffUserFields(
        { name: '张三', phone: '13800138000', title: '运营' },
        { name: '张三', mobile: '13800138000', position: '运营' }
      )
    ).toEqual([]);
  });
});

describe('runOrgSync 同步差异与执行', () => {
  const existingDepts = [
    { id: 1, name: '根', parentid: 0 },
    { id: 10, name: '总部', parentid: 1 },
  ];
  const existingUsers = [
    {
      userid: 'u10',
      name: '张三',
      mobile: '13800138000',
      position: '运营',
      department: [10],
      main_department: 10,
    },
    {
      userid: 'e103',
      name: '赵六',
      mobile: '13500135000',
      position: '美容师',
      department: [102],
      main_department: 102,
    },
    {
      userid: 'owner1',
      name: '王五',
      mobile: '13900139000',
      position: '老板',
      department: [1],
      main_department: 1,
    },
  ];

  it('预览（apply=false）：不写入企微，返回将新建/复用/更新/跳过与冲突清单', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: false,
      sampleLimit: 100,
    });
    expect(result.dryRun).toBe(true);
    expect(result.deptStats).toEqual({
      created: 0,
      wouldCreate: 2,
      reused: 1,
      failed: 0,
    });
    expect(result.memberStats).toEqual({
      created: 0,
      wouldCreate: 1, // g201 钱七
      updated: 0,
      wouldUpdate: 2, // u10、e103 的部门在预览中为计划新建 → 视为差异
      skipped: 1, // e104 手机号冲突
      unchanged: 0,
      conflicts: 1,
      failed: 0,
    });
    expect(client.createDeptCalls).toEqual([]);
    expect(client.createUserCalls).toEqual([]);
    expect(client.updateCalls).toEqual([]);
    expect(result.report.conflicts).toEqual([
      {
        userid: 'e104',
        name: '王五',
        mobile: '13900139000',
        existing: 'owner1',
      },
    ]);
    expect(result.plan.deptReuse[0]).toContain('复用 id=10');
    expect(result.plan.deptCreate.some(x => x.includes('parent=新部门'))).toBe(true);
    expect(result.plan.memberUpdate[0]).toContain('差异字段=department');
    expect(result.plan.memberCreate[0]).toContain('g201');
  });

  it('执行（apply=true）：复用已有部门、按先序新建子部门、仅更新有差异成员、冲突跳过', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    const progress: any[] = [];
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
      onProgress: p => {
        progress.push(p.phase);
      },
    });
    expect(result.deptStats).toEqual({
      created: 2,
      wouldCreate: 0,
      reused: 1,
      failed: 0,
    });
    expect(client.createDeptCalls).toEqual([
      { name: '经销商', parentid: 10, order: 2 },
      { name: '门店一', parentid: 101, order: 3 },
    ]);
    // u10 仅 department 变化 → update；e103 无变化 → 不更新
    expect(client.updateCalls).toHaveLength(1);
    expect(client.updateCalls[0]).toEqual({
      userid: 'u10',
      name: '张三',
      mobile: '13800138000',
      department: [101],
      position: '运营',
    });
    // g201 新建；e104 手机号冲突跳过；e103 已存在且一致
    expect(client.createUserCalls).toEqual([
      {
        userid: 'g201',
        name: '钱七',
        mobile: '13300133000',
        department: [101],
        position: '美导',
      },
    ]);
    expect(result.memberStats).toEqual({
      created: 1,
      wouldCreate: 0,
      updated: 1,
      wouldUpdate: 0,
      skipped: 2,
      unchanged: 1,
      conflicts: 1,
      failed: 0,
    });
    expect(result.report.failures).toEqual([]);
    expect(progress).toContain('departments');
    expect(progress).toContain('members');
    expect(progress[progress.length - 1]).toBe('done');
  });

  it('部门创建失败：子部门 PARENT_MISSING、成员 DEPT_MISSING 记入 failures', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    client.failCreateDeptNames.add('经销商');
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
    });
    expect(result.deptStats.failed).toBe(2); // 经销商 + 门店一（parent missing）
    const scopes = result.report.failures.map(f => `${f.scope}:${f.errcode}`);
    expect(scopes).toContain('department/create:60011');
    expect(scopes).toContain('department/create:PARENT_MISSING');
    // u10 归属部门 2 映射失败 → update 失败 DEPT_MISSING；g201 同
    expect(
      result.report.failures.filter(f => f.errcode === 'DEPT_MISSING').length
    ).toBeGreaterThanOrEqual(1);
    expect(result.memberStats.failed).toBeGreaterThanOrEqual(1);
  });

  it('成员创建接口失败记录失败并继续后续成员', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    client.failCreateUserIds.add('g201');
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
    });
    expect(result.memberStats.created).toBe(0);
    expect(result.memberStats.failed).toBe(1);
    expect(result.report.failures[0]).toMatchObject({
      scope: 'user/create',
      target: 'g201 钱七',
      errcode: 60111,
    });
  });
});

function makeDeptMapAdapter(initial: Record<number, number> = {}) {
  const map = new Map<number, number>(
    Object.entries(initial).map(([k, v]) => [Number(k), Number(v)])
  );
  const adapter: any = {
    map,
    upsertCalls: [] as Array<[number, number]>,
    removeCalls: [] as number[][],
    async load() {
      return new Map(map);
    },
    async upsert(dealerId: number, wecomDeptId: number) {
      adapter.upsertCalls.push([dealerId, wecomDeptId]);
      map.set(Number(dealerId), Number(wecomDeptId));
    },
    async removeByWecomDeptIds(ids: number[]) {
      adapter.removeCalls.push([...ids]);
      for (const [d, w] of Array.from(map.entries())) {
        if (ids.map(Number).includes(Number(w))) map.delete(d);
      }
    },
  };
  return adapter;
}

describe('部门 id 持久化映射（wecom_org_dept_map）', () => {
  const existingDepts = [
    { id: 1, name: '根', parentid: 0 },
    { id: 10, name: '总部', parentid: 1 },
  ];
  const existingUsers = [
    {
      userid: 'u10',
      name: '张三',
      mobile: '13800138000',
      position: '运营',
      department: [10],
      main_department: 10,
    },
    {
      userid: 'e103',
      name: '赵六',
      mobile: '13500135000',
      position: '美容师',
      department: [102],
      main_department: 102,
    },
    {
      userid: 'owner1',
      name: '王五',
      mobile: '13900139000',
      position: '老板',
      department: [1],
      main_department: 1,
    },
  ];

  it('新建部门成功后立刻落库 dealerId → wecomDeptId 映射', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    const deptMap = makeDeptMapAdapter();
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
      deptMap,
    });
    expect(result.deptStats.created).toBe(2);
    expect(deptMap.map.get(2)).toBe(101);
    expect(deptMap.map.get(3)).toBe(102);
    expect(deptMap.upsertCalls).toEqual([
      [1, 10],
      [2, 101],
      [3, 102],
    ]);
  });

  it('二次同步优先按已存 wecomDeptId 定位（改名用 id 更新不重建）', async () => {
    const data: any = baseData();
    data.dealers[1].name = '经销商新名';
    const model = buildWecomOrgModelFromData(data);
    const client = new FakeWecomClient(
      [
        ...existingDepts,
        { id: 101, name: '经销商', parentid: 10 },
        { id: 102, name: '门店一', parentid: 101 },
      ],
      existingUsers
    );
    const deptMap = makeDeptMapAdapter({ 2: 101, 3: 102 });
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
      deptMap,
    });
    expect(client.createDeptCalls).toEqual([]);
    expect(client.updateDeptCalls).toEqual([
      { id: 101, name: '经销商新名', parentid: 10, order: 2 },
    ]);
    expect(deptMap.map.get(2)).toBe(101);
    expect(deptMap.map.get(3)).toBe(102);
    expect(result.deptStats.created).toBe(0);
    expect(result.deptStats.reused).toBe(3);
    expect(
      result.plan.deptReuse.some(x => x.includes('按映射复用 id=101'))
    ).toBe(true);
    // 子部门父 id 跟随映射，不再新建
    expect(client.depts.find(d => d.id === 102).parentid).toBe(101);
  });

  it('映射缺失时回落 (parentid,name) 匹配并补写映射', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(
      [
        ...existingDepts,
        { id: 201, name: '经销商', parentid: 10 },
        { id: 202, name: '门店一', parentid: 201 },
      ],
      existingUsers
    );
    const deptMap = makeDeptMapAdapter();
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
      deptMap,
    });
    expect(client.createDeptCalls).toEqual([]);
    expect(result.deptStats.reused).toBe(3);
    expect(deptMap.upsertCalls).toEqual([
      [1, 10],
      [2, 201],
      [3, 202],
    ]);
  });

  it('预览（apply=false）不写映射', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    const deptMap = makeDeptMapAdapter();
    await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: false,
      deptMap,
    });
    expect(deptMap.upsertCalls).toEqual([]);
    expect(deptMap.map.size).toBe(0);
  });

  it('cleanup 删除部门后清理对应映射，未删部门映射保留', async () => {
    const data: any = baseData();
    data.dealers.push({
      id: 4,
      name: '旧名/门店',
      level: 1,
      status: 1,
      isStore: 0,
      parentId: 1,
      dealerCode: 'D4',
    });
    const model = buildWecomOrgModelFromData({
      ...data,
      experts: [],
      guides: [],
      admins: [data.admins[0]],
    });
    const client = new FakeWecomClient(
      [
        { id: 1, name: '根', parentid: 0 },
        { id: 10, name: '总部', parentid: 1 },
        { id: 11, name: '旧名/门店', parentid: 1 },
        { id: 13, name: '无关部门', parentid: 1 },
      ],
      []
    );
    const deptMap = makeDeptMapAdapter({ 4: 11, 1: 1 });
    const res = await runOrgCleanup({
      client,
      model,
      rootParentId: 1,
      apply: true,
      yes: true,
      deptMap,
    });
    // 总部(id=10) 与 旧名/门店(id=11) 均为 top-level 候选并删除
    expect(res.stats.deletedDepts).toBe(2);
    expect(deptMap.removeCalls).toEqual([[10, 11]]);
    expect(deptMap.map.has(4)).toBe(false);
    // 未被删除的根部门映射保留
    expect(deptMap.map.get(1)).toBe(1);
  });
});

describe('成员写企微成功后自动回填回调', () => {
  const existingDepts = [
    { id: 1, name: '根', parentid: 0 },
    { id: 10, name: '总部', parentid: 1 },
  ];
  const existingUsers = [
    {
      userid: 'u10',
      name: '张三',
      mobile: '13800138000',
      position: '运营',
      department: [10],
      main_department: 10,
    },
    {
      userid: 'e103',
      name: '赵六',
      mobile: '13500135000',
      position: '美容师',
      department: [102],
      main_department: 102,
    },
    {
      userid: 'owner1',
      name: '王五',
      mobile: '13900139000',
      position: '老板',
      department: [1],
      main_department: 1,
    },
  ];

  it('create/update 成功立即触发回填；失败/跳过/预览不触发', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    const calls: Array<{ userid: string; action: string }> = [];
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
      onMemberSynced: async (m, action) => {
        calls.push({ userid: m.userid, action });
        if (m.userid === 'g201') {
          return {
            conflicts: [
              {
                scope: 'staff_staff',
                target: 'staff_staff#9',
                userid: m.userid,
                current: 'legacy',
                reason: '测试冲突',
              },
            ],
          };
        }
      },
    });
    // u10 部门变化→update；g201 新建→created；e103 无变化不触发；e104 手机号冲突不触发
    expect(calls).toEqual(
      expect.arrayContaining([
        { userid: 'u10', action: 'updated' },
        { userid: 'g201', action: 'created' },
      ])
    );
    expect(calls).toHaveLength(2);
    expect(result.report.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userid: 'g201', existing: 'legacy' }),
      ])
    );

    const applyFalseCalls: string[] = [];
    await runOrgSync({
      client: new FakeWecomClient(existingDepts, existingUsers),
      model,
      rootParentId: 1,
      apply: false,
      onMemberSynced: async m => {
        applyFalseCalls.push(m.userid);
      },
    });
    expect(applyFalseCalls).toEqual([]);
  });

  it('回填回调抛错记入 failures 但不影响成员创建成功', async () => {
    const model = buildWecomOrgModelFromData(baseData());
    const client = new FakeWecomClient(existingDepts, existingUsers);
    const result = await runOrgSync({
      client,
      model,
      rootParentId: 1,
      apply: true,
      onMemberSynced: async () => {
        throw new Error('db down');
      },
    });
    expect(result.memberStats.created).toBe(1);
    expect(result.report.failures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ scope: 'backfill', errcode: 'ERROR' }),
      ])
    );
  });
});

describe('清理扁平数据（runOrgCleanup）', () => {
  const cleanupModel = () => {
    const data = baseData();
    // 带特殊字符的经销商：清理名集合应包含原始名「旧名/门店」
    data.dealers.push({
      id: 4,
      name: '旧名/门店',
      level: 1,
      status: 1,
      isStore: 0,
      parentId: 1,
      dealerCode: 'D4',
    });
    // 单独一个模型，避免 e104 等干扰成员候选集合
    return buildWecomOrgModelFromData({
      ...data,
      experts: [],
      guides: [],
      admins: [data.admins[0]],
    });
  };

  it('清理候选与保护项识别：模型 userid/手机+姓名、top-level 部门名、根/深层/无关部门保护', () => {
    const model = cleanupModel();
    const names = buildCleanupNameSet(model);
    expect(names.has('总部')).toBe(true);
    expect(names.has('旧名/门店')).toBe(true);
    expect(names.has('旧名／门店')).toBe(true);

    const sets = buildModelMemberSets(model);
    expect(memberCleanupReason({ userid: 'u10', name: '随便', mobile: '' }, sets)).toContain(
      '模型生成账号集合'
    );
    expect(
      memberCleanupReason(
        { userid: 'weird_1', name: '张三', mobile: '13800138000' },
        sets
      )
    ).toContain('姓名与模型成员一致');
    expect(
      memberCleanupReason(
        { userid: 'owner', name: '老板', mobile: '18888888888' },
        sets
      )
    ).toBeNull();
    expect(
      memberCleanupReason(
        { userid: 'u10x', name: '李四', mobile: '19999999999' },
        sets
      )
    ).toBeNull();
    expect(
      memberCleanupReason(
        { userid: 'other', name: '李四', mobile: '13800138000' },
        sets
      )
    ).toBeNull(); // 手机号是模型成员的，但姓名不一致，保护

    expect(
      deptCleanupReason({ id: 1, name: '总部', parentid: 0 }, names, 1)
    ).toBeNull(); // 根部门保护
    expect(
      deptCleanupReason({ id: 10, name: '总部', parentid: 1 }, names, 1)
    ).toContain('top-level');
    expect(
      deptCleanupReason({ id: 11, name: '旧名/门店', parentid: 1 }, names, 1)
    ).toContain('top-level');
    expect(
      deptCleanupReason({ id: 12, name: '门店一', parentid: 10 }, names, 1)
    ).toBeNull(); // 非 top-level 保护
    expect(
      deptCleanupReason({ id: 13, name: '无关部门', parentid: 1 }, names, 1)
    ).toBeNull();
  });

  it('从深到浅计算部门深度', () => {
    const depths = computeDeptDepths([
      { id: 1, parentid: 0 },
      { id: 10, parentid: 1 },
      { id: 11, parentid: 10 },
      { id: 12, parentid: 11 },
    ]);
    expect(depths.get(1)).toBe(1);
    expect(depths.get(10)).toBe(2);
    expect(depths.get(11)).toBe(3);
    expect(depths.get(12)).toBe(4);
  });

  it('dry-run 不删任何数据；apply+yes 分批删候选成员、删可删部门、跳过受保护/非空/残留成员部门', async () => {
    const model = cleanupModel();
    // 150 个手机+姓名匹配的错导成员（验证每批 <=100）
    const noiseUsers = Array.from({ length: 150 }, (_, i) => ({
      userid: `x${i + 1}`,
      name: '张三',
      mobile: '13800138000',
      department: [1],
    }));
    const users = [
      ...noiseUsers,
      { userid: 'u10', name: '别名', mobile: '19900000001', department: [1] }, // 模型账号集合
      { userid: 'owner', name: '老板本人', mobile: '18888888888', department: [1, 16] },
      { userid: 'other', name: '同号异名', mobile: '13800138000', department: [1] }, // 姓名不一致保护
    ];
    const depts = [
      { id: 1, name: '根', parentid: 0 },
      { id: 10, name: '总部', parentid: 1 }, // 候选，可删
      { id: 11, name: '旧名/门店', parentid: 1 }, // 候选（原始名），可删
      { id: 12, name: '门店一', parentid: 10 }, // 非 top-level 保护
      { id: 13, name: '无关部门', parentid: 1 }, // 保护
      { id: 14, name: '经销商', parentid: 1 }, // 候选但有子部门 → 跳过
      { id: 15, name: '子部门', parentid: 14 }, // 保护（非 top-level）
      { id: 16, name: '总部', parentid: 1 }, // 候选但残留受保护成员 owner → 跳过
    ];
    // dry-run
    const dryClient = new FakeWecomClient(depts, users);
    const dry = await runOrgCleanup({
      client: dryClient,
      model,
      rootParentId: 1,
      apply: false,
      yes: true,
    });
    expect(dry.dryRun).toBe(true);
    expect(dry.stats.candidateUsers).toBe(151); // 150 noise + u10
    expect(dry.stats.protectedUsers).toBe(2); // owner + other
    expect(dry.stats.candidateDepts).toBe(4); // 10、11、14、16
    expect(dryClient.batchDeleteCalls).toEqual([]);
    expect(dryClient.deleteCalls).toEqual([]);

    // apply + yes
    const client = new FakeWecomClient(depts, users);
    const res = await runOrgCleanup({
      client,
      model,
      rootParentId: 1,
      apply: true,
      yes: true,
    });
    expect(res.dryRun).toBe(false);
    // 成员每批 <= 100：151 候选（150 + u10，多了一个 owner 重复 userid 不计? 见下）
    expect(client.batchDeleteCalls.length).toBeGreaterThanOrEqual(2);
    for (const batch of client.batchDeleteCalls) {
      expect(batch.length).toBeLessThanOrEqual(100);
    }
    const deletedUserIds = client.batchDeleteCalls.flat();
    expect(deletedUserIds).toContain('u10');
    expect(deletedUserIds).toContain('x1');
    expect(deletedUserIds).toContain('x150');
    // 受保护成员不得出现在删除批次
    expect(deletedUserIds).not.toContain('owner');
    expect(deletedUserIds).not.toContain('other');
    expect(res.stats.deletedUsers).toBe(151); // 150 noise + u10（ownersExtra 未删）

    // 部门：11 可删；10 有受保护子部门 12 → 跳过；14 有子部门跳过；16 残留受保护成员跳过
    const deletedDeptIds = client.deleteCalls.sort((a, b) => a - b);
    expect(deletedDeptIds).toEqual([11]);
    expect(res.stats.deletedDepts).toBe(1);
    expect(res.stats.skippedDepts).toBe(3);
    expect(res.report.skips.map(s => s.target)).toEqual(
      expect.arrayContaining([
        '部门 总部(id=10)',
        '部门 经销商(id=14)',
        '部门 总部(id=16)',
      ])
    );
    // 根部门与保护部门均未删除
    expect(client.depts.map(d => d.id).sort((a, b) => a - b)).toEqual([
      1, 10, 12, 13, 14, 15, 16,
    ]);
    expect(res.stats.failed).toBe(0);
  });

  it('删除失败计入 failed 与 report.failures，继续处理其它候选', async () => {
    const model = cleanupModel();
    const client = new FakeWecomClient(
      [
        { id: 1, name: '根', parentid: 0 },
        { id: 10, name: '总部', parentid: 1 },
        { id: 11, name: '旧名/门店', parentid: 1 },
      ],
      []
    );
    const origDelete = client.deleteDepartment.bind(client);
    client.deleteDepartment = async (id: number) => {
      if (id === 10) {
        throw new WecomOrgApiError('delete failed', {
          errcode: 60011,
          errmsg: 'no privilege',
        });
      }
      return origDelete(id);
    };
    const res = await runOrgCleanup({
      client,
      model,
      rootParentId: 1,
      apply: true,
      yes: true,
    });
    expect(res.stats.deletedDepts).toBe(1);
    expect(res.stats.failed).toBe(1);
    expect(res.report.failures[0]).toMatchObject({
      scope: 'cleanup department/delete',
      errcode: 60011,
    });
    expect(client.depts.map(d => d.id)).toEqual([1, 10]);
  });
});

import 'reflect-metadata';
import { WecomOrgSyncService } from '../src/modules/wecomorg/service/orgSync';
import { buildWecomOrgModelFromData } from '../src/modules/wecomorg/service/model';

/**
 * 企微通讯录同步服务单测（内存假仓库 + 假模型服务 + 假企微客户端，不连库不触网）：
 * 配置掩码与校验（secret 留空不改/绝不回传明文）、组织概览、
 * 后台异步同步/清理任务、RUNNING 并发冲突、中断遗留 RUNNING 恢复、记录列表与详情。
 */

function createMemoryRepo(initial: any[] = []) {
  const rows = initial.map(r => ({ ...r }));
  let nextId = Math.max(0, ...rows.map(r => Number(r.id) || 0)) + 1;

  const matches = (row: any, where: any): boolean => {
    if (!where) return true;
    return Object.keys(where).every(k => String(row[k] ?? '') === String(where[k] ?? ''));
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
      if (opts.take) list = list.slice(opts.skip || 0, (opts.skip || 0) + opts.take);
      return list.map(r => ({ ...r }));
    }),
    findOneBy: jest.fn(async (where: any) => {
      const hit = rows.find(r => matches(r, where));
      return hit ? { ...hit } : null;
    }),
    findAndCount: jest.fn(async (opts: any = {}) => {
      let list = rows.filter(r => matches(r, opts.where));
      list = sortRows(list, opts.order);
      const total = list.length;
      if (opts.take !== undefined || opts.skip !== undefined) {
        list = list.slice(opts.skip || 0, (opts.skip || 0) + (opts.take ?? total));
      }
      return [list.map(r => ({ ...r })), total];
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
  ],
  adminRoles: [],
  experts: [],
  guides: [],
  staffs: [],
});

class FakeClient {
  async getToken() {
    return 'FAKE_TOKEN';
  }
  depts: any[] = [];
  users: any[] = [];
  nextId = 100;
  createDeptCalls: any[] = [];
  createUserCalls: any[] = [];
  async listDepartments() {
    return this.depts.map(d => ({ ...d }));
  }
  async listUsers() {
    return this.users.map(u => ({ ...u }));
  }
  async createDepartment(payload: any) {
    this.createDeptCalls.push(payload);
    const id = this.nextId++;
    this.depts.push({ id, ...payload });
    return { errcode: 0, id };
  }
  async deleteDepartment() {
    return { errcode: 0 };
  }
  async createUser(payload: any) {
    this.createUserCalls.push(payload);
    this.users.push(payload);
    return { errcode: 0 };
  }
  async updateUser() {
    return { errcode: 0 };
  }
  async batchDeleteUsers() {
    return { errcode: 0 };
  }
}

function buildService(opts: {
  configs?: any[];
  logs?: any[];
  modelLoader?: () => Promise<any>;
  client?: FakeClient;
  keepCreateClient?: boolean;
} = {}) {
  const svc = new WecomOrgSyncService();
  (svc as any).configEntity = createMemoryRepo(opts.configs ?? []);
  (svc as any).logEntity = createMemoryRepo(opts.logs ?? []);
  const model = buildWecomOrgModelFromData(sampleData());
  (svc as any).modelService = {
    loadModel: opts.modelLoader ?? (async () => model),
  };
  (svc as any).logger = {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  };
  (svc as any).ctx = { admin: { userId: 7, username: 'admin' } };
  const fakeClient = opts.client ?? new FakeClient();
  if (!opts.keepCreateClient) {
    (svc as any).createClient = () => fakeClient;
  }
  return { svc, fakeClient };
}

/** 临时切换环境变量，执行完恢复原值 */
async function withEnv(
  env: Record<string, string | undefined>,
  fn: () => Promise<void>
): Promise<void> {
  const prev: Record<string, string | undefined> = {};
  for (const key of Object.keys(env)) prev[key] = process.env[key];
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    await fn();
  } finally {
    for (const [key, value] of Object.entries(prev)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

const deferred = <T>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: any) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('配置读写与掩码', () => {
  it('默认空配置视图；首次保存必须带 secret，校验 corpId/rootParentId/secret 格式', async () => {
    const { svc } = buildService();
    expect(await svc.getConfigView()).toEqual({
      corpId: '',
      rootParentId: 1,
      secretConfigured: false,
      secretMasked: ''
    });
    await expect(svc.saveConfig({ corpId: 'ww123456' })).rejects.toThrow(
      /首次保存必须填写通讯录同步 Secret/
    );
    await expect(
      svc.saveConfig({ corpId: '', secret: 'abcdefgh12345678' })
    ).rejects.toThrow(/请填写企业 ID/);
    await expect(
      svc.saveConfig({ corpId: 'ww 1', secret: 'abcdefgh12345678' })
    ).rejects.toThrow(/corpid 格式不正确/);
    await expect(
      svc.saveConfig({ corpId: 'ww123456', secret: 'abcdefgh12345678', rootParentId: 0 })
    ).rejects.toThrow(/根部门 ID 必须为正整数/);
    await expect(
      svc.saveConfig({ corpId: 'ww123456', secret: 'short' })
    ).rejects.toThrow(/Secret 格式不正确/);
  });

  it('保存后返回掩码 secret；secret 留空不改原值；绝不返回明文', async () => {
    const { svc } = buildService({
      configs: [{ id: 1, corpId: 'ww_old', secret: 'old_secret_ABCD1234', rootParentId: 1 }],
    });
    let view = await svc.getConfigView();
    expect(view).toEqual({
      corpId: 'ww_old',
      rootParentId: 1,
      secretConfigured: true,
      secretMasked: '****1234'
    });
    expect(JSON.stringify(view)).not.toContain('old_secret');

    // 留空不改 secret
    view = await svc.saveConfig({ corpId: 'ww_new', secret: '', rootParentId: 2 });
    expect(view.corpId).toBe('ww_new');
    expect(view.rootParentId).toBe(2);
    expect(view.secretMasked).toBe('****1234');
    const saved = (svc as any).configEntity._rows[0];
    expect(saved.secret).toBe('old_secret_ABCD1234');

    // 新 secret 覆盖
    view = await svc.saveConfig({ corpId: 'ww_new', secret: 'new_secret_WXYZ9876' });
    expect(view.secretMasked).toBe('****9876');
    expect((svc as any).configEntity._rows[0].secret).toBe('new_secret_WXYZ9876');
    // 只保留单行配置
    expect((svc as any).configEntity._rows).toHaveLength(1);
  });

  it('未配置 corpid/secret 时测试连接/预览/同步均报错且不触达企微', async () => {
    const { svc } = buildService();
    const createClient = jest.fn(() => {
      throw new Error('凭据缺失时不应创建企微客户端');
    });
    const loadModel = jest.fn(async () => {
      throw new Error('凭据缺失时不应加载模型');
    });
    (svc as any).createClient = createClient;
    (svc as any).modelService = { loadModel };

    const missingMsg = /尚未配置企微通讯录同步凭据，请先在「连接配置」中保存 corpid 与通讯录同步 Secret/;
    await expect(svc.testConnection()).rejects.toThrow(missingMsg);
    await expect(svc.preview()).rejects.toThrow(missingMsg);
    await expect(svc.sync()).rejects.toThrow(missingMsg);
    expect(createClient).not.toHaveBeenCalled();
    expect(loadModel).not.toHaveBeenCalled();
    expect((svc as any).logEntity._rows).toHaveLength(0);
  });

  it('测试连接与真实客户端使用配置表内的 corpid/secret', async () => {
    const { svc } = buildService({
      configs: [
        { id: 1, corpId: 'ww_page_corp', secret: 'sync_secret_123456', rootParentId: 9 },
      ],
    });
    const captured: any[] = [];
    (svc as any).createClient = (cfg: any) => {
      captured.push({ ...cfg });
      return new FakeClient();
    };
    const res = await svc.testConnection();
    expect(res.ok).toBe(true);
    expect(captured).toHaveLength(1);
    expect(captured[0]).toEqual({
      corpId: 'ww_page_corp',
      secret: 'sync_secret_123456',
      rootParentId: 9,
    });

    // 真实客户端取 token 时请求参数使用配置表凭据
    const { svc: realSvc } = buildService({
      configs: [
        { id: 1, corpId: 'ww_page_corp', secret: 'sync_secret_123456', rootParentId: 1 },
      ],
      keepCreateClient: true,
    });
    const tokenUrls: URL[] = [];
    const fakeFetch: any = jest.fn(async (url: string) => {
      const parsed = new URL(url);
      tokenUrls.push(parsed);
      if (parsed.pathname === '/cgi-bin/gettoken') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ errcode: 0, access_token: 'PAGE_TOKEN', expires_in: 7200 }),
        };
      }
      if (parsed.pathname === '/cgi-bin/department/list') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ errcode: 0, department: [{ id: 1, name: '总部' }] }),
        };
      }
      throw new Error(`unexpected ${parsed.pathname}`);
    });
    const originalFetch = globalThis.fetch;
    (globalThis as any).fetch = fakeFetch;
    try {
      const realRes = await realSvc.testConnection();
      expect(realRes.ok).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(tokenUrls).toHaveLength(2);
    expect(tokenUrls[0].pathname).toBe('/cgi-bin/gettoken');
    expect(tokenUrls[0].searchParams.get('corpid')).toBe('ww_page_corp');
    expect(tokenUrls[0].searchParams.get('corpsecret')).toBe('sync_secret_123456');
  });
});

describe('组织概览', () => {
  it('返回部门分类、成员数、问题清单分类统计（不调企微）', async () => {
    const { svc } = buildService();
    const data = sampleData();
    data.admins.push({
      id: 11,
      name: '缺号',
      phone: '',
      dealerId: 2,
      status: 1,
      isDeleted: 0,
    });
    const model = buildWecomOrgModelFromData(data);
    (svc as any).modelService = { loadModel: async () => model };
    const ov = await svc.overview();
    expect(ov.departments).toEqual({
      total: 2,
      headquarter: 1,
      dealer: 1,
      store: 0,
    });
    expect(ov.members.total).toBe(1);
    expect(ov.issues.total).toBe(1);
    expect(ov.issues.categories.invalidPhone).toBe(1);
    expect(ov.issues.byType['手机号缺失或格式非法']).toBe(1);
    expect(ov.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });
});

describe('后台异步同步与记录', () => {
  it('sync 立即返回 logId，RUNNING 期间拒绝并发 sync/preview，完成后写 SUCCESS 与摘要', async () => {
    const gate = deferred<any>();
    const { svc, fakeClient } = buildService({
      configs: [{ id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 }],
      modelLoader: () => gate.promise,
    });
    const started = await svc.sync();
    expect(started.status).toBe('RUNNING');
    expect(started.logId).toBeGreaterThan(0);

    // 同一时间仅允许一个任务
    await expect(svc.sync()).rejects.toThrow(/正在运行/);
    await expect(svc.preview()).rejects.toThrow(/正在运行/);
    await expect(svc.cleanup({ confirm: '清理' })).rejects.toThrow(/正在运行/);

    const running = await svc.logDetail(started.logId);
    expect(running.status).toBe('RUNNING');
    expect(running.operatorId).toBe(7);
    expect(running.operatorName).toBe('admin');

    gate.resolve(buildWecomOrgModelFromData(sampleData()));
    await svc.waitForActiveTask();

    const done = await svc.logDetail(started.logId);
    expect(done.status).toBe('SUCCESS');
    expect(done.errorCount).toBe(0);
    expect(done.errors).toEqual([]);
    expect(done.finishedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(done.summary.kind).toBe('sync');
    expect(done.summary.deptStats.created).toBe(2);
    expect(done.summary.memberStats.created).toBe(1);
    expect(done.summary.progress.phase).toBe('done');
    expect(fakeClient.createDeptCalls).toHaveLength(2);
    expect(fakeClient.createUserCalls).toHaveLength(1);
    expect(fakeClient.users[0]).toMatchObject({
      userid: 'u10',
      name: '张三',
      mobile: '13800138000',
      department: [101],
    });

    const list = await svc.logsList({ page: 1, pageSize: 20 });
    expect(list.pagination.total).toBe(1);
    expect(list.list[0].id).toBe(started.logId);
    expect(list.list[0].status).toBe('SUCCESS');
    expect(list.list[0].errors).toBeUndefined();
    expect(list.list[0].errorCount).toBe(0);
  });

  it('中断遗留的 RUNNING 记录在下次启动时标记 FAILED 并释放锁', async () => {
    const { svc } = buildService({
      configs: [{ id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 }],
      logs: [
        {
          id: 50,
          type: 'SYNC',
          status: 'RUNNING',
          operatorId: 1,
          operatorName: 'admin',
          summary: {},
          errors: [],
          startedAt: '2026-12-28 10:00:00',
          finishedAt: null,
        },
      ],
    });
    const started = await svc.sync();
    expect(started.logId).toBe(51);
    await svc.waitForActiveTask();
    const stale = await svc.logDetail(50);
    expect(stale.status).toBe('FAILED');
    expect(stale.errors[0]).toMatchObject({
      scope: 'task',
      errcode: 'INTERRUPTED',
    });
    const fresh = await svc.logDetail(51);
    expect(fresh.status).toBe('SUCCESS');
  });

  it('logs 分页按时间倒序并支持 pageSize；详情支持通过 logs/list 形式取回 errors', async () => {
    const logs = Array.from({ length: 5 }, (_, i) => ({
      id: i + 1,
      type: i % 2 === 0 ? 'SYNC' : 'CLEANUP',
      status: 'SUCCESS',
      operatorId: 7,
      operatorName: 'admin',
      summary: { kind: i % 2 === 0 ? 'sync' : 'cleanup' },
      errors: i === 4 ? [{ scope: 'sync', target: 'x', errcode: 1, errmsg: 'bad' }] : [],
      startedAt: `2026-12-2${i} 10:00:00`,
      finishedAt: `2026-12-2${i} 10:01:00`,
    }));
    const { svc } = buildService({ logs });
    const page1 = await svc.logsList({ page: 1, pageSize: 2 });
    expect(page1.pagination).toEqual({ page: 1, pageSize: 2, total: 5 });
    expect(page1.list.map((x: any) => x.id)).toEqual([5, 4]);
    expect(page1.list[0].errorCount).toBe(1);
    const detail = await svc.logDetail(5);
    expect(detail.errors).toEqual([
      { scope: 'sync', target: 'x', errcode: 1, errmsg: 'bad' },
    ]);
    await expect(svc.logDetail('abc')).rejects.toThrow(/ID 非法/);
    await expect(svc.logDetail(999)).rejects.toThrow(/不存在/);
  });
});

describe('清理任务', () => {
  it('未输入确认文案「清理」时拒绝，且不产生日志', async () => {
    const { svc } = buildService({
      configs: [{ id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 }],
    });
    await expect(svc.cleanup({})).rejects.toThrow(/请输入「清理」/);
    await expect(svc.cleanup({ confirm: '确认' })).rejects.toThrow(
      /请输入「清理」/
    );
    expect((svc as any).logEntity._rows).toHaveLength(0);
  });

  it('confirm=清理 启动后台清理任务并写 CLEANUP 摘要', async () => {
    const { svc } = buildService({
      configs: [{ id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 }],
    });
    const started = await svc.cleanup({ confirm: '清理' });
    expect(started.status).toBe('RUNNING');
    await svc.waitForActiveTask();
    const done = await svc.logDetail(started.logId);
    expect(done.type).toBe('CLEANUP');
    expect(done.status).toBe('SUCCESS');
    expect(done.summary.kind).toBe('cleanup');
    expect(done.summary.stats).toMatchObject({
      deletedUsers: 0,
      deletedDepts: 0,
      candidateUsers: 0,
      candidateDepts: 0,
    });
  });

  it('非生产环境（staging / 本地开发 / 测试）调用 cleanup 同样放行', async () => {
    const cases: Array<{
      name: string;
      env: Record<string, string | undefined>;
    }> = [
      {
        name: 'staging',
        env: { NODE_ENV: 'production', APP_ENV: 'staging' },
      },
      {
        name: '本地开发（NODE_ENV=local，未设 APP_ENV）',
        env: { NODE_ENV: 'local', APP_ENV: undefined },
      },
      {
        name: '测试（NODE_ENV=test，未设 APP_ENV）',
        env: { NODE_ENV: 'test', APP_ENV: undefined },
      },
    ];

    for (const c of cases) {
      await withEnv(c.env, async () => {
        const { svc } = buildService({
          configs: [{ id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 }],
        });
        const started = await svc.cleanup({ confirm: '清理' });
        expect(started.status).toBe('RUNNING');
        await svc.waitForActiveTask();
        const done = await svc.logDetail(started.logId);
        expect(done.type).toBe('CLEANUP');
        expect(done.status).toBe('SUCCESS');
      });
    }
  });

  it('仍保留 confirm 二次确认校验', async () => {
    const { svc } = buildService({
      configs: [{ id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 }],
    });
    await expect(svc.cleanup({})).rejects.toThrow(/请输入「清理」/);
    await expect(svc.cleanup({ confirm: '确认' })).rejects.toThrow(
      /请输入「清理」/
    );
    expect((svc as any).logEntity._rows).toHaveLength(0);
  });

  it('生产环境调用 cleanup 放行', async () => {
    await withEnv({ NODE_ENV: 'production', APP_ENV: 'production' }, async () => {
      const { svc } = buildService({
        configs: [{ id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 }],
      });
      const started = await svc.cleanup({ confirm: '清理' });
      expect(started.status).toBe('RUNNING');
      await svc.waitForActiveTask();
      const done = await svc.logDetail(started.logId);
      expect(done.status).toBe('SUCCESS');
    });
  });
});

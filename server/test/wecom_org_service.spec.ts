import 'reflect-metadata';
import {
  WECOM_ORG_READ_NOT_CONFIGURED_MESSAGE,
  WecomOrgSyncService,
} from '../src/modules/wecomorg/service/orgSync';
import {
  WecomOrgApiError,
  WecomOrgClient,
} from '../src/modules/wecomorg/service/client';
import { buildWecomOrgModelFromData } from '../src/modules/wecomorg/service/model';
import { WecomNotConfiguredError } from '../src/modules/staff/service/wecom_client';

/**
 * 企微通讯录同步服务单测（内存假仓库 + 假模型服务 + 假企微客户端，不连库不触网）：
 * 读写凭据分离（写用页面 corpid + 通讯录同步 Secret，读用集团自建应用凭据，
 * 两个 token 不混用）、配置掩码与校验（明文 secret 绝不回传）、组织概览、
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
  deleteDeptCalls: number[] = [];
  deleteDeptErrorIds: number[] = [];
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
  async deleteDepartment(id: number) {
    this.deleteDeptCalls.push(Number(id));
    if (this.deleteDeptErrorIds.includes(Number(id))) {
      throw new WecomOrgApiError(`删除失败：${id}`, {
        errcode: 60003,
        errmsg: 'no privilege to delete department',
      });
    }
    this.depts = this.depts.filter(d => Number(d.id) !== Number(id));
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

const DEFAULT_SYSTEM_CONFIG = {
  corpId: 'ww_sys_corp',
  secret: 'system_app_secret_123456',
};

function buildService(opts: {
  configs?: any[];
  logs?: any[];
  modelLoader?: () => Promise<any>;
  client?: FakeClient;
  systemConfig?:
    | { corpId: string; secret: string }
    | null
    | (() => Promise<any>);
  keepCreateClient?: boolean;
} = {}) {
  const svc = new WecomOrgSyncService();
  (svc as any).configEntity = createMemoryRepo(opts.configs ?? []);
  (svc as any).logEntity = createMemoryRepo(opts.logs ?? []);
  const sysCfg =
    opts.systemConfig === undefined ? DEFAULT_SYSTEM_CONFIG : opts.systemConfig;
  (svc as any).groupWecomService = {
    getConfig: jest.fn(async () => {
      if (typeof sysCfg === 'function') {
        return await sysCfg();
      }
      if (!sysCfg) {
        throw new WecomNotConfiguredError();
      }
      return { ...sysCfg, agentId: null };
    }),
  };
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
    (svc as any).createDirectoryClient = () => fakeClient;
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
  it('默认空配置视图（写凭据未配置 / 读凭据已配置脱敏）；首次保存必须带 secret，校验 corpId/rootParentId/secret 格式', async () => {
    const { svc } = buildService();
    expect(await svc.getConfigView()).toEqual({
      corpId: '',
      rootParentId: 1,
      secretConfigured: false,
      secretMasked: '',
      systemConfigured: true,
      corpIdMasked: 'ww_s****corp'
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

    // 读凭据（集团自建应用）未配置时视图标记未配置，不抛错
    const { svc: noReadSvc } = buildService({ systemConfig: null });
    expect(await noReadSvc.getConfigView()).toEqual({
      corpId: '',
      rootParentId: 1,
      secretConfigured: false,
      secretMasked: '',
      systemConfigured: false,
      corpIdMasked: ''
    });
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
      secretMasked: '****1234',
      systemConfigured: true,
      corpIdMasked: 'ww_s****corp'
    });
    expect(JSON.stringify(view)).not.toContain('old_secret');
    expect(JSON.stringify(view)).not.toContain('system_app_secret');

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

  it('未配置写凭据（corpid/通讯录同步 Secret）时测试连接/预览/同步/清理均报错且不触达企微', async () => {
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
    await expect(svc.cleanup({ confirm: '清理' })).rejects.toThrow(missingMsg);
    expect(createClient).not.toHaveBeenCalled();
    expect(loadModel).not.toHaveBeenCalled();
    expect((svc as any).logEntity._rows).toHaveLength(0);
  });

  it('未配置或无效集团自建应用读凭据时给出清晰中文错误且不触达企微', async () => {
    const variants: Array<{ name: string; systemConfig: any }> = [
      { name: '未配置（null）', systemConfig: null },
      {
        name: 'GroupWecomService 抛 WecomNotConfiguredError',
        systemConfig: async () => {
          throw new WecomNotConfiguredError();
        },
      },
      { name: '配置为空字符串', systemConfig: { corpId: '', secret: '' } },
    ];

    for (const v of variants) {
      const { svc } = buildService({
        configs: [
          {
            id: 1,
            corpId: 'ww_page_corp',
            secret: 'sync_secret_123456',
            rootParentId: 1,
          },
        ],
        systemConfig: v.systemConfig,
      });
      const createClient = jest.fn(() => {
        throw new Error(`${v.name}: 读凭据缺失时不应创建写客户端`);
      });
      const createReadClient = jest.fn(() => {
        throw new Error(`${v.name}: 读凭据缺失时不应创建读客户端`);
      });
      const createDirectoryClient = jest.fn(() => {
        throw new Error(`${v.name}: 读凭据缺失时不应创建目录客户端`);
      });
      const loadModel = jest.fn(async () => {
        throw new Error(`${v.name}: 读凭据缺失时不应加载模型`);
      });
      (svc as any).createClient = createClient;
      (svc as any).createReadClient = createReadClient;
      (svc as any).createDirectoryClient = createDirectoryClient;
      (svc as any).modelService = { loadModel };

      await expect(svc.testConnection()).rejects.toThrow(
        WECOM_ORG_READ_NOT_CONFIGURED_MESSAGE
      );
      await expect(svc.preview()).rejects.toThrow(
        /未配置集团自建应用读取凭据：请设置 WX_WORK_CORP_ID \/ WX_WORK_SECRET 或在全局配置中填写企业微信凭据/
      );
      await expect(svc.sync()).rejects.toThrow(
        WECOM_ORG_READ_NOT_CONFIGURED_MESSAGE
      );
      await expect(svc.cleanup({ confirm: '清理' })).rejects.toThrow(
        WECOM_ORG_READ_NOT_CONFIGURED_MESSAGE
      );
      expect(createClient).not.toHaveBeenCalled();
      expect(createReadClient).not.toHaveBeenCalled();
      expect(createDirectoryClient).not.toHaveBeenCalled();
      expect(loadModel).not.toHaveBeenCalled();
      expect((svc as any).logEntity._rows).toHaveLength(0);
    }
  });

  it('测试连接分别校验写凭据（gettoken）与读凭据（自建应用读取部门），不混用客户端', async () => {
    const { svc } = buildService({
      configs: [
        { id: 1, corpId: 'ww_page_corp', secret: 'sync_secret_123456', rootParentId: 9 },
      ],
      systemConfig: { corpId: 'ww_system_app', secret: 'system_secret_xyz' },
    });
    const writeCaptured: any[] = [];
    const readCaptured: any[] = [];
    const writeClient: any = new FakeClient();
    writeClient.getToken = jest.fn(async () => 'WRITE_TOKEN');
    writeClient.listDepartments = jest.fn(async () => {
      throw new Error('写客户端不应读取部门');
    });
    const readClient: any = new FakeClient();
    readClient.depts = [{ id: 9, name: '总部' }];
    readClient.getToken = jest.fn(async () => 'READ_TOKEN');
    readClient.listDepartments = jest.fn(async () =>
      readClient.depts.map((d: any) => ({ ...d }))
    );
    readClient.createDepartment = jest.fn(async () => {
      throw new Error('读客户端不应写部门');
    });
    (svc as any).createClient = (cfg: any) => {
      writeCaptured.push({ ...cfg });
      return writeClient;
    };
    (svc as any).createReadClient = (cfg: any) => {
      readCaptured.push({ ...cfg });
      return readClient;
    };

    const res = await svc.testConnection();
    expect(res.ok).toBe(true);
    expect(res.corpId).toBe('ww_page_corp');
    expect(res.rootParentId).toBe(9);
    expect(res.departmentCount).toBe(1);
    expect(res.rootParentFound).toBe(true);
    expect(res.writeOk).toBe(true);
    expect(res.readOk).toBe(true);
    expect(res.errcode).toBeUndefined();
    expect(res.errmsg).toBeUndefined();
    expect(res.message).toContain('连接成功');
    expect(res.writeMessage).toContain('通讯录同步 Secret 校验成功');
    expect(res.readMessage).toContain('自建应用读取成功');

    expect(writeCaptured).toEqual([
      { corpId: 'ww_page_corp', secret: 'sync_secret_123456', rootParentId: 9 },
    ]);
    expect(readCaptured).toEqual([
      { corpId: 'ww_system_app', secret: 'system_secret_xyz' },
    ]);
    expect(writeClient.getToken).toHaveBeenCalledTimes(1);
    expect(readClient.getToken).toHaveBeenCalledTimes(1);
    expect(readClient.listDepartments).toHaveBeenCalledTimes(1);
  });

  it('测试连接分别返回写凭据失败/读凭据失败的 errcode 与 errmsg', async () => {
    // 写凭据失败，读凭据成功
    {
      const { svc } = buildService({
        configs: [
          { id: 1, corpId: 'ww_page_corp', secret: 'sync_secret_123456', rootParentId: 1 },
        ],
        systemConfig: { corpId: 'ww_system_app', secret: 'system_secret_xyz' },
      });
      const writeClient: any = new FakeClient();
      writeClient.getToken = jest.fn(async () => {
        throw new WecomOrgApiError('bad secret', {
          errcode: 40001,
          errmsg: 'invalid credential',
          api: 'gettoken',
        });
      });
      const readClient: any = new FakeClient();
      readClient.depts = [{ id: 1, name: '总部' }];
      (svc as any).createClient = () => writeClient;
      (svc as any).createReadClient = () => readClient;

      const res = await svc.testConnection();
      expect(res.ok).toBe(false);
      expect(res.writeOk).toBe(false);
      expect(res.readOk).toBe(true);
      expect(res.writeErrcode).toBe(40001);
      expect(res.writeErrmsg).toBe('invalid credential');
      expect(res.errcode).toBe(40001);
      expect(res.errmsg).toBe('invalid credential');
      expect(res.writeMessage).toContain('通讯录同步 Secret 校验失败');
      expect(res.readMessage).toContain('自建应用读取成功');
    }

    // 写凭据成功，读凭据（自建应用权限不足）失败
    {
      const { svc } = buildService({
        configs: [
          { id: 1, corpId: 'ww_page_corp', secret: 'sync_secret_123456', rootParentId: 1 },
        ],
        systemConfig: { corpId: 'ww_system_app', secret: 'system_secret_xyz' },
      });
      const writeClient: any = new FakeClient();
      writeClient.getToken = jest.fn(async () => 'WRITE_TOKEN');
      const readClient: any = new FakeClient();
      readClient.getToken = jest.fn(async () => 'READ_TOKEN');
      readClient.listDepartments = jest.fn(async () => {
        throw new WecomOrgApiError('no privilege', {
          errcode: 60011,
          errmsg: 'no privilege to access/modify contact/party/agent',
          api: '/cgi-bin/department/list',
        });
      });
      (svc as any).createClient = () => writeClient;
      (svc as any).createReadClient = () => readClient;

      const res = await svc.testConnection();
      expect(res.ok).toBe(false);
      expect(res.writeOk).toBe(true);
      expect(res.readOk).toBe(false);
      expect(res.readErrcode).toBe(60011);
      expect(res.readErrmsg).toContain('no privilege');
      expect(res.errcode).toBe(60011);
      expect(res.errmsg).toContain('no privilege');
      expect(res.readMessage).toContain('自建应用读取失败');
    }
  });

  it('真实客户端：写 gettoken 用页面 Secret、读 gettoken 用自建应用凭据，两个 token 分别用于对应接口', async () => {
    const { svc } = buildService({
      configs: [
        { id: 1, corpId: 'ww_page_corp', secret: 'sync_secret_123456', rootParentId: 1 },
      ],
      systemConfig: { corpId: 'ww_system_app', secret: 'system_secret_xyz' },
      keepCreateClient: true,
    });
    const calls: { url: URL; options: any }[] = [];
    const fakeFetch: any = jest.fn(async (url: string, options: any = {}) => {
      const parsed = new URL(url);
      calls.push({ url: parsed, options });
      const respond = (body: any) => ({
        ok: true,
        status: 200,
        json: async () => body,
      });
      if (parsed.pathname === '/cgi-bin/gettoken') {
        const secret = parsed.searchParams.get('corpsecret');
        if (secret === 'sync_secret_123456') {
          return respond({ errcode: 0, access_token: 'WRITE_TOKEN', expires_in: 7200 });
        }
        if (secret === 'system_secret_xyz') {
          return respond({ errcode: 0, access_token: 'READ_TOKEN', expires_in: 7200 });
        }
        return respond({ errcode: 40001, errmsg: 'invalid credential' });
      }
      if (parsed.pathname === '/cgi-bin/department/list') {
        if (parsed.searchParams.get('access_token') !== 'READ_TOKEN') {
          return respond({ errcode: 40014, errmsg: 'read api must use read token' });
        }
        return respond({ errcode: 0, department: [{ id: 1, name: '总部' }] });
      }
      throw new Error(`unexpected ${parsed.pathname}`);
    });
    (svc as any).createClient = (cfg: any) =>
      new WecomOrgClient({ ...cfg, sleepMs: 0, fetchImpl: fakeFetch });
    (svc as any).createReadClient = (cfg: any) =>
      new WecomOrgClient({ ...cfg, sleepMs: 0, fetchImpl: fakeFetch });
    const res = await svc.testConnection();
    expect(res.ok).toBe(true);
    expect(res.rootParentFound).toBe(true);
    expect(res.departmentCount).toBe(1);
    const tokenCalls = calls.filter(c => c.url.pathname === '/cgi-bin/gettoken');
    expect(tokenCalls).toHaveLength(2);
    expect(tokenCalls[0].url.searchParams.get('corpid')).toBe('ww_page_corp');
    expect(tokenCalls[0].url.searchParams.get('corpsecret')).toBe('sync_secret_123456');
    expect(tokenCalls[1].url.searchParams.get('corpid')).toBe('ww_system_app');
    expect(tokenCalls[1].url.searchParams.get('corpsecret')).toBe('system_secret_xyz');
    const deptCall = calls.find(c => c.url.pathname === '/cgi-bin/department/list');
    expect(deptCall).toBeTruthy();
    expect(deptCall!.url.searchParams.get('access_token')).toBe('READ_TOKEN');
    // 测试连接不应触达任何写接口
    const writeApis = [
      '/cgi-bin/department/create',
      '/cgi-bin/department/delete',
      '/cgi-bin/user/create',
      '/cgi-bin/user/update',
      '/cgi-bin/user/batchdelete',
    ];
    expect(calls.some(c => writeApis.includes(c.url.pathname))).toBe(false);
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

describe('同步/清理路径读写凭据分离', () => {
  const PAGE_CONFIG = {
    id: 1,
    corpId: 'ww_page_corp',
    secret: 'sync_secret_123456',
    rootParentId: 1,
  };
  const SYSTEM_CONFIG = {
    corpId: 'ww_system_app',
    secret: 'system_secret_xyz',
  };

  type CapturedCall = { url: URL; options: any };

  function buildDualFetch(overrides: {
    [path: string]: (call: CapturedCall) => any;
  } = {}) {
    const calls: CapturedCall[] = [];
    const fakeFetch: any = jest.fn(async (url: string, options: any = {}) => {
      const parsed = new URL(url);
      const call = { url: parsed, options };
      calls.push(call);
      const respond = (body: any) => ({
        ok: true,
        status: 200,
        json: async () => body,
      });
      const path = parsed.pathname;
      if (path === '/cgi-bin/gettoken') {
        const secret = parsed.searchParams.get('corpsecret');
        if (secret === PAGE_CONFIG.secret) {
          return respond({
            errcode: 0,
            access_token: 'WRITE_TOKEN',
            expires_in: 7200,
          });
        }
        if (secret === SYSTEM_CONFIG.secret) {
          return respond({
            errcode: 0,
            access_token: 'READ_TOKEN',
            expires_in: 7200,
          });
        }
        return respond({ errcode: 40001, errmsg: 'invalid credential' });
      }
      const token = parsed.searchParams.get('access_token');
      const isReadApi =
        path === '/cgi-bin/department/list' || path === '/cgi-bin/user/list';
      if (isReadApi && token !== 'READ_TOKEN') {
        return respond({
          errcode: 40014,
          errmsg: `读写凭据混用：读接口 ${path} 未使用自建应用 token`,
        });
      }
      if (!isReadApi && token !== 'WRITE_TOKEN') {
        return respond({
          errcode: 40014,
          errmsg: `读写凭据混用：写接口 ${path} 未使用通讯录同步 Secret token`,
        });
      }
      if (overrides[path]) {
        return respond(overrides[path](call));
      }
      if (path === '/cgi-bin/department/list') {
        return respond({ errcode: 0, department: [] });
      }
      if (path === '/cgi-bin/user/list') {
        return respond({ errcode: 0, userlist: [] });
      }
      if (path === '/cgi-bin/department/create') {
        return respond({ errcode: 0, id: 500 + calls.length });
      }
      return respond({ errcode: 0 });
    });
    return { fakeFetch, calls };
  }

  function attachRealClients(svc: WecomOrgSyncService, fakeFetch: any) {
    (svc as any).createClient = (cfg: any) =>
      new WecomOrgClient({ ...cfg, sleepMs: 0, fetchImpl: fakeFetch });
    (svc as any).createReadClient = (cfg: any) =>
      new WecomOrgClient({ ...cfg, sleepMs: 0, fetchImpl: fakeFetch });
  }

  it('同步任务：department/list 与 user/list 用自建应用 token，department/create 与 user/create 用通讯录同步 token', async () => {
    const { fakeFetch, calls } = buildDualFetch({
      '/cgi-bin/department/list': () => ({
        errcode: 0,
        department: [{ id: 1, name: '总部', parentid: 0 }],
      }),
      '/cgi-bin/user/list': () => ({ errcode: 0, userlist: [] }),
    });
    const { svc } = buildService({
      configs: [PAGE_CONFIG],
      systemConfig: SYSTEM_CONFIG,
      keepCreateClient: true,
    });
    attachRealClients(svc, fakeFetch);

    const started = await svc.sync();
    await svc.waitForActiveTask();
    const done = await svc.logDetail(started.logId);
    expect(done.status).toBe('SUCCESS');
    expect(done.errorCount).toBe(0);

    const readCalls = calls.filter(c =>
      ['/cgi-bin/department/list', '/cgi-bin/user/list'].includes(c.url.pathname)
    );
    expect(readCalls.length).toBeGreaterThanOrEqual(2);
    for (const c of readCalls) {
      expect(c.url.searchParams.get('access_token')).toBe('READ_TOKEN');
    }

    const writeCalls = calls.filter(c =>
      [
        '/cgi-bin/department/create',
        '/cgi-bin/department/delete',
        '/cgi-bin/user/create',
        '/cgi-bin/user/update',
        '/cgi-bin/user/batchdelete',
      ].includes(c.url.pathname)
    );
    expect(writeCalls.length).toBeGreaterThan(0);
    expect(
      writeCalls.some(c => c.url.pathname === '/cgi-bin/department/create')
    ).toBe(true);
    expect(writeCalls.some(c => c.url.pathname === '/cgi-bin/user/create')).toBe(
      true
    );
    for (const c of writeCalls) {
      expect(c.url.searchParams.get('access_token')).toBe('WRITE_TOKEN');
    }

    // 两个 gettoken 分别使用各自凭据
    const tokenCalls = calls.filter(c => c.url.pathname === '/cgi-bin/gettoken');
    const secrets = tokenCalls.map(c => c.url.searchParams.get('corpsecret'));
    expect(secrets).toContain(PAGE_CONFIG.secret);
    expect(secrets).toContain(SYSTEM_CONFIG.secret);
  });

  it('清理任务：清理前后读取用自建应用 token，batchdelete/department/delete 用通讯录同步 token', async () => {
    let userListCount = 0;
    const { fakeFetch, calls } = buildDualFetch({
      '/cgi-bin/department/list': () => ({
        errcode: 0,
        department: [{ id: 200, name: '经销商', parentid: 1 }],
      }),
      '/cgi-bin/user/list': () => {
        userListCount++;
        return userListCount === 1
          ? {
              errcode: 0,
              userlist: [
                {
                  userid: 'u10',
                  name: '张三',
                  mobile: '13800138000',
                  department: [1],
                  main_department: 1,
                },
              ],
            }
          : { errcode: 0, userlist: [] };
      },
    });
    const { svc } = buildService({
      configs: [PAGE_CONFIG],
      systemConfig: SYSTEM_CONFIG,
      keepCreateClient: true,
    });
    attachRealClients(svc, fakeFetch);

    const started = await svc.cleanup({ confirm: '清理' });
    await svc.waitForActiveTask();
    const done = await svc.logDetail(started.logId);
    expect(done.status).toBe('SUCCESS');
    expect(done.errorCount).toBe(0);
    expect(done.summary.stats.deletedUsers).toBe(1);
    expect(done.summary.stats.deletedDepts).toBe(1);

    const readCalls = calls.filter(c =>
      ['/cgi-bin/department/list', '/cgi-bin/user/list'].includes(c.url.pathname)
    );
    expect(readCalls.length).toBeGreaterThanOrEqual(4);
    for (const c of readCalls) {
      expect(c.url.searchParams.get('access_token')).toBe('READ_TOKEN');
    }

    const batchDelete = calls.find(
      c => c.url.pathname === '/cgi-bin/user/batchdelete'
    );
    expect(batchDelete).toBeTruthy();
    expect(batchDelete!.url.searchParams.get('access_token')).toBe('WRITE_TOKEN');
    expect(JSON.parse(batchDelete!.options.body)).toEqual({
      useridlist: ['u10'],
    });

    const deptDelete = calls.find(
      c => c.url.pathname === '/cgi-bin/department/delete'
    );
    expect(deptDelete).toBeTruthy();
    expect(deptDelete!.url.searchParams.get('access_token')).toBe('WRITE_TOKEN');
    expect(deptDelete!.url.searchParams.get('id')).toBe('200');
  });

  it('预览差异：只读走自建应用 token，不触达任何写接口', async () => {
    const { fakeFetch, calls } = buildDualFetch({
      '/cgi-bin/department/list': () => ({
        errcode: 0,
        department: [{ id: 1, name: '总部', parentid: 0 }],
      }),
      '/cgi-bin/user/list': () => ({ errcode: 0, userlist: [] }),
    });
    const { svc } = buildService({
      configs: [PAGE_CONFIG],
      systemConfig: SYSTEM_CONFIG,
      keepCreateClient: true,
    });
    attachRealClients(svc, fakeFetch);

    const res = await svc.preview();
    expect(res.rootParentId).toBe(1);
    const readCalls = calls.filter(c =>
      ['/cgi-bin/department/list', '/cgi-bin/user/list'].includes(c.url.pathname)
    );
    expect(readCalls.length).toBeGreaterThanOrEqual(2);
    for (const c of readCalls) {
      expect(c.url.searchParams.get('access_token')).toBe('READ_TOKEN');
    }
    const writePaths = [
      '/cgi-bin/department/create',
      '/cgi-bin/department/delete',
      '/cgi-bin/user/create',
      '/cgi-bin/user/update',
      '/cgi-bin/user/batchdelete',
    ];
    expect(calls.some(c => writePaths.includes(c.url.pathname))).toBe(false);
  });
});

describe('需求1：企微组织树与部门增删', () => {
  const PAGE_CONFIG = {
    id: 1,
    corpId: 'ww_page_corp',
    secret: 'sync_secret_123456',
    rootParentId: 10,
  };
  const SYSTEM_CONFIG = {
    corpId: 'ww_system_app',
    secret: 'system_secret_xyz',
  };

  function buildOrgService(opts: {
    configs?: any[];
    depts?: any[];
    users?: any[];
    modelLoader?: (options?: any) => Promise<any>;
  } = {}) {
    const built = buildService({
      configs: opts.configs ?? [PAGE_CONFIG],
      systemConfig: SYSTEM_CONFIG,
      modelLoader: opts.modelLoader,
    });
    const { svc } = built;
    const readClient: any = new FakeClient();
    readClient.depts = opts.depts ?? [];
    readClient.users = opts.users ?? [];
    const writeClient: any = new FakeClient();
    writeClient.depts = readClient.depts;
    writeClient.users = readClient.users;
    (svc as any).createReadClient = jest.fn(() => readClient);
    (svc as any).createClient = jest.fn(() => writeClient);
    return { svc, readClient, writeClient };
  }

  it('getWecomTree 用读凭据拉 department/list（含成员数可选）构建树并返回配置根部门/受保护节点/可见范围提示', async () => {
    const { svc, readClient, writeClient } = buildOrgService({
      configs: [PAGE_CONFIG],
      depts: [
        { id: 1, name: '总部', parentid: 0, order: 1 },
        { id: 10, name: '罗丽芬', parentid: 1, order: 2 },
        { id: 20, name: '区域A', parentid: 10, order: 2 },
        { id: 21, name: '区域B', parentid: 10, order: 1 },
        { id: 30, name: '门店甲', parentid: 20, order: 1 },
      ],
      users: [
        { userid: 'u1', department: [30] },
        { userid: 'u2', department: [20, 30] },
      ],
    });
    const res = await svc.getWecomTree();
    expect(res.rootParentId).toBe(10);
    expect(res.rootParentFound).toBe(true);
    expect(res.total).toBe(5);
    expect(res.protectedIds).toEqual([1, 10]);
    expect(res.notice).toContain('仅显示自建应用可见范围内部门');
    expect(res.tree).toHaveLength(1);
    expect(res.tree[0]).toMatchObject({ id: 1, name: '总部', parentid: 0 });
    const root10 = res.tree[0].children[0];
    expect(root10).toMatchObject({ id: 10, name: '罗丽芬' });
    // 兄弟节点按 order 升序：区域B(order=1) 在 区域A(order=2) 前
    expect(root10.children.map((c: any) => c.id)).toEqual([21, 20]);
    const dept30 = root10.children[1].children[0];
    expect(dept30).toMatchObject({ id: 30, name: '门店甲', memberCount: 2 });
    expect((svc as any).createReadClient).toHaveBeenCalledTimes(1);
    expect((svc as any).createClient).not.toHaveBeenCalled();
    expect(readClient.createDeptCalls).toHaveLength(0);
    expect(writeClient.deleteDeptCalls).toHaveLength(0);
  });

  it('createDepartment 参数校验：名称必填/trim/长度<=32/非法字符，parentid 正整数且必须存在，order 非负整数', async () => {
    const { svc, readClient, writeClient } = buildOrgService({
      depts: [
        { id: 1, name: '总部', parentid: 0 },
        { id: 10, name: '罗丽芬', parentid: 1 },
      ],
    });
    await expect(svc.createDepartment({ name: '   ', parentid: 10 })).rejects.toThrow(
      /部门名称不能为空/
    );
    await expect(
      svc.createDepartment({ name: 'a'.repeat(33), parentid: 10 })
    ).rejects.toThrow(/部门名称长度不能超过 32 个字符/);
    await expect(
      svc.createDepartment({ name: '研发/测试', parentid: 10 })
    ).rejects.toThrow(/部门名称不能包含以下特殊字符/);
    await expect(
      svc.createDepartment({ name: '研发，测试', parentid: 10 })
    ).rejects.toThrow(/部门名称不能包含以下特殊字符/);
    await expect(
      svc.createDepartment({ name: '研发', parentid: 0 })
    ).rejects.toThrow(/上级部门 ID 必须为正整数/);
    await expect(
      svc.createDepartment({ name: '研发', parentid: 'abc' })
    ).rejects.toThrow(/上级部门 ID 必须为正整数/);
    await expect(
      svc.createDepartment({ name: '研发', parentid: 10, order: -1 })
    ).rejects.toThrow(/排序号必须为非负整数/);
    await expect(
      svc.createDepartment({ name: '研发', parentid: 10, order: 1.5 })
    ).rejects.toThrow(/排序号必须为非负整数/);
    await expect(
      svc.createDepartment({ name: '研发', parentid: 999 })
    ).rejects.toThrow(/上级部门不存在（ID=999）/);
    expect(writeClient.createDeptCalls).toHaveLength(0);
    expect(readClient.listDepartments).toBeTruthy();

    // 校验通过：trim 后写入，使用写凭据调 department/create 并返回新部门 id
    const res = await svc.createDepartment({
      name: '  新品部  ',
      parentid: 10,
      order: 2,
    });
    expect(res).toEqual({ id: 100, name: '新品部', parentid: 10, order: 2 });
    expect(writeClient.createDeptCalls).toEqual([
      { name: '新品部', parentid: 10, order: 2 },
    ]);
    expect((svc as any).createReadClient).toHaveBeenCalled();
    expect((svc as any).createClient).toHaveBeenCalled();
  });

  it('createDepartment 企微写接口失败时返回清晰中文错误', async () => {
    const { svc, writeClient } = buildOrgService({
      depts: [{ id: 10, name: '罗丽芬', parentid: 1 }],
    });
    writeClient.createDepartment = jest.fn(async () => {
      throw new WecomOrgApiError('fail', {
        errcode: 60011,
        errmsg: 'no privilege',
      });
    });
    await expect(
      svc.createDepartment({ name: '研发', parentid: 10 })
    ).rejects.toThrow(/创建企微部门失败：errcode=60011 no privilege/);
  });

  it('batchDeleteDepartments 逐条预检保护（根/配置根/有子部门/有成员/不存在）并只对可删节点调写凭据 delete', async () => {
    const { svc, readClient, writeClient } = buildOrgService({
      configs: [PAGE_CONFIG],
      depts: [
        { id: 1, name: '总部', parentid: 0 },
        { id: 10, name: '罗丽芬', parentid: 1 },
        { id: 20, name: '区域A', parentid: 10 },
        { id: 30, name: '可删子部门', parentid: 20 },
        { id: 40, name: '有成员部门', parentid: 10 },
        { id: 50, name: '可删部门', parentid: 10 },
        { id: 60, name: '删除失败部门', parentid: 10 },
      ],
      users: [{ userid: 'u1', name: '张三', department: [40, 50] }],
    });
    // 50 虽然有成员 u1？改为 u1 仅在 40，测试可删；见下方修正
    readClient.users = [{ userid: 'u1', name: '张三', department: [40] }];
    writeClient.deleteDeptErrorIds = [60];

    const res = await svc.batchDeleteDepartments({
      ids: [1, 10, 20, 40, 50, 60, 30, 999],
    });
    const byId = new Map(res.results.map((r: any) => [r.id, r]));
    expect(byId.get(1)).toMatchObject({ ok: false, errcode: 'PROTECTED' });
    expect(byId.get(1).errmsg).toContain('根部门（ID=1）禁止删除');
    expect(byId.get(10)).toMatchObject({ ok: false, errcode: 'PROTECTED' });
    expect(byId.get(10).errmsg).toContain('当前配置的根部门（ID=10）禁止删除');
    expect(byId.get(20)).toMatchObject({ ok: false, errcode: 'HAS_CHILDREN' });
    expect(byId.get(20).errmsg).toContain('存在 1 个子部门');
    expect(byId.get(40)).toMatchObject({ ok: false, errcode: 'HAS_MEMBERS' });
    expect(byId.get(40).errmsg).toContain('仍有 1 个成员');
    expect(byId.get(999)).toMatchObject({ ok: false, errcode: 'NOT_FOUND' });
    expect(byId.get(50)).toMatchObject({ ok: true, name: '可删部门' });
    expect(byId.get(30)).toMatchObject({ ok: true });
    expect(byId.get(60)).toMatchObject({
      ok: false,
      errcode: 60003,
      errmsg: 'no privilege to delete department',
    });
    // 受保护/预检失败节点不调企微删除接口
    expect(writeClient.deleteDeptCalls.sort((a, b) => a - b)).toEqual([30, 50, 60]);
    expect(readClient.deleteDeptCalls).toHaveLength(0);
    expect(res.summary).toEqual({
      total: 8,
      deleted: 2,
      failed: 6,
      protected: 5,
      skipped: 5,
    });

    await expect(svc.batchDeleteDepartments({ ids: [] })).rejects.toThrow(
      /请选择要删除的部门/
    );
    await expect(svc.batchDeleteDepartments({})).rejects.toThrow(
      /请选择要删除的部门/
    );
    await expect(svc.batchDeleteDepartments({ ids: ['x'] })).rejects.toThrow(
      /部门 ID 非法/
    );
    await expect(
      svc.batchDeleteDepartments({ ids: [0] })
    ).rejects.toThrow(/部门 ID 非法/);
  });

  it('非生产环境（staging / 本地开发 / 测试）新建与批量删除部门同样放行，不再按环境拦截', async () => {
    const cases: Array<{
      name: string;
      env: Record<string, string | undefined>;
    }> = [
      { name: 'staging', env: { NODE_ENV: 'production', APP_ENV: 'staging' } },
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
        const { svc, writeClient } = buildOrgService({
          depts: [
            { id: 1, name: '总部', parentid: 0 },
            { id: 10, name: '罗丽芬', parentid: 1 },
            { id: 20, name: '可删部门', parentid: 10 },
          ],
        });
        const created = await svc.createDepartment({
          name: '新品部',
          parentid: 10,
        });
        expect(created.id).toBe(100);
        const del = await svc.batchDeleteDepartments({ ids: [20] });
        expect(del.summary.deleted).toBe(1);
        expect(del.results[0]).toMatchObject({ id: 20, ok: true });
        expect(writeClient.createDeptCalls).toHaveLength(1);
        expect(writeClient.deleteDeptCalls).toEqual([20]);
      });
    }
  });
});

describe('需求2：预览/同步按品牌筛选与挂载节点参数', () => {
  const PAGE_CONFIG = {
    id: 1,
    corpId: 'ww_page_corp',
    secret: 'sync_secret_123456',
    rootParentId: 1,
  };
  const SYSTEM_CONFIG = {
    corpId: 'ww_system_app',
    secret: 'system_secret_xyz',
  };

  const brandData = () => ({
    dealers: [
      { id: 1, name: '总部', level: 0, status: 1, isStore: 0, parentId: null, dealerCode: 'HQ', brandIds: [7, 8] },
      { id: 2, name: '品牌7经销商', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D2', brandIds: '7' },
      { id: 3, name: '品牌8经销商', level: 1, status: 1, isStore: 0, parentId: 1, dealerCode: 'D3', brandIds: [8] },
      { id: 4, name: '品牌7门店', level: 2, status: 1, isStore: 1, parentId: 2, dealerCode: 'S4', brandIds: [7] },
    ],
    admins: [
      { id: 10, name: '张三', phone: '13800138000', dealerId: 4, status: 1, isDeleted: 0 },
      { id: 11, name: '李四', phone: '13900139000', dealerId: 3, status: 1, isDeleted: 0 },
    ],
    adminRoles: [],
    experts: [],
    guides: [],
    staffs: [],
  });

  function buildParamService(opts: { depts?: any[] } = {}) {
    const { svc, fakeClient } = buildService({
      configs: [PAGE_CONFIG],
      systemConfig: SYSTEM_CONFIG,
    });
    fakeClient.depts = opts.depts ?? [
      { id: 1, name: '总部', parentid: 0 },
      { id: 10, name: '罗丽芬', parentid: 1 },
      { id: 20, name: '华东区', parentid: 10 },
    ];
    const loadModel = jest.fn(async (options: any = {}) =>
      buildWecomOrgModelFromData(brandData() as any, options)
    );
    (svc as any).modelService = { loadModel };
    return { svc, fakeClient, loadModel };
  }

  it('preview 传入 brandId 与 mountParentId：模型按品牌过滤、挂载节点替换根部门、结果体现参数', async () => {
    const { svc, fakeClient, loadModel } = buildParamService();
    const res = await svc.preview({ brandId: 7, mountParentId: 10 });
    expect(loadModel).toHaveBeenCalledWith({ brandId: 7 });
    expect(res.brandId).toBe(7);
    expect(res.mountParentId).toBe(10);
    expect(res.rootParentId).toBe(1);
    // 仅品牌 7 的部门（总部 + 品牌7经销商 + 品牌7门店）挂到 mountParentId=10 下
    expect(res.model.departments.total).toBe(3);
    expect(res.model.members).toBe(1);
    expect(res.deptStats.wouldCreate).toBe(3);
    expect(res.plan.deptCreate[0]).toContain('parentid=10');
    expect(fakeClient.createDeptCalls).toHaveLength(0);

    // 不传参数：全部品牌，挂载到配置 rootParentId
    const all = await svc.preview();
    expect(loadModel).toHaveBeenLastCalledWith({ brandId: null });
    expect(all.brandId).toBeNull();
    expect(all.mountParentId).toBe(1);
    expect(all.rootParentId).toBe(1);
    expect(all.model.departments.total).toBe(4);
    expect(all.model.members).toBe(2);
    expect(all.plan.deptCreate[0]).toContain('parentid=1');
  });

  it('preview 参数校验：非正整数 brandId/mountParentId 报错；mountParentId 不存在报错；品牌无命中给出清晰中文提示', async () => {
    const { svc } = buildParamService();
    await expect(svc.preview({ brandId: 0 })).rejects.toThrow(
      /品牌 ID 必须为正整数/
    );
    await expect(svc.preview({ brandId: 'abc' })).rejects.toThrow(
      /品牌 ID 必须为正整数/
    );
    await expect(svc.preview({ brandId: 1.5 })).rejects.toThrow(
      /品牌 ID 必须为正整数/
    );
    await expect(svc.preview({ mountParentId: -1 })).rejects.toThrow(
      /挂载企微节点 ID 必须为正整数/
    );
    await expect(svc.preview({ mountParentId: 'x' })).rejects.toThrow(
      /挂载企微节点 ID 必须为正整数/
    );
    await expect(svc.preview({ mountParentId: 99 })).rejects.toThrow(
      /挂载企微节点 ID=99 不存在或无读取权限/
    );
    await expect(svc.preview({ brandId: 999 })).rejects.toThrow(
      /所选品牌（ID=999）下未找到匹配的经销商\/门店部门/
    );
  });

  it('sync 传入 brandId 与 mountParentId：部门创建挂到所选节点，日志/结果记录 brandId、mountParentId 与改名明细', async () => {
    const { svc, fakeClient, loadModel } = buildParamService();
    const started = await svc.sync({ brandId: 7, mountParentId: 10 });
    expect(started.status).toBe('RUNNING');
    expect(started.brandId).toBe(7);
    expect(started.mountParentId).toBe(10);
    await svc.waitForActiveTask();
    const done = await svc.logDetail(started.logId);
    expect(done.status).toBe('SUCCESS');
    expect(done.summary.brandId).toBe(7);
    expect(done.summary.mountParentId).toBe(10);
    expect(done.summary.rootParentId).toBe(1);
    expect(done.summary.model.departments.total).toBe(3);
    expect(Array.isArray(done.summary.deptRenames)).toBe(true);
    expect(loadModel).toHaveBeenCalledWith({ brandId: 7 });
    // 总部节点挂在 mountParentId=10 下（不再挂配置根部门 1）
    expect(fakeClient.createDeptCalls[0]).toMatchObject({
      name: '总部',
      parentid: 10,
    });
    expect(fakeClient.createUserCalls.map(u => u.userid)).toEqual(['u10']);

    // 默认无参同步仍挂配置根部门
    fakeClient.depts = [
      { id: 1, name: '总部', parentid: 0 },
      { id: 10, name: '罗丽芬', parentid: 1 },
    ];
    fakeClient.createDeptCalls = [];
    const started2 = await svc.sync();
    await svc.waitForActiveTask();
    const done2 = await svc.logDetail(started2.logId);
    expect(done2.summary.brandId).toBeNull();
    expect(done2.summary.mountParentId).toBe(1);
    expect(fakeClient.createDeptCalls[0]).toMatchObject({
      name: '总部',
      parentid: 1,
    });
  });

  it('sync 参数非法/挂载节点不存在时立即报错且不产生日志', async () => {
    const { svc } = buildParamService();
    await expect(svc.sync({ brandId: -2 })).rejects.toThrow(
      /品牌 ID 必须为正整数/
    );
    await expect(svc.sync({ mountParentId: 99 })).rejects.toThrow(
      /挂载企微节点 ID=99 不存在或无读取权限/
    );
    expect((svc as any).logEntity._rows).toHaveLength(0);
  });

  it('cleanup 行为保持不变：仍按配置 rootParentId 清理，不受品牌/挂载参数影响', async () => {
    const { svc, fakeClient } = buildParamService({
      depts: [
        { id: 1, name: '总部', parentid: 0 },
        { id: 50, name: '总部', parentid: 1 },
      ],
    });
    const started = await svc.cleanup({ confirm: '清理' });
    await svc.waitForActiveTask();
    const done = await svc.logDetail(started.logId);
    expect(done.status).toBe('SUCCESS');
    // 仅 parentid 等于配置 rootParentId 的 top-level 同名部门进入候选并删除
    expect(fakeClient.deleteDeptCalls).toContain(50);
    expect(fakeClient.deleteDeptCalls).not.toContain(1);
  });
});

describe('wecomorg 非生产环境不再拦截写操作', () => {
  it('staging 环境下 sync 同样放行并正常完成（不再拦截）', async () => {
    const cases: Array<{
      name: string;
      env: Record<string, string | undefined>;
    }> = [
      { name: 'staging', env: { NODE_ENV: 'production', APP_ENV: 'staging' } },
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
        const { svc, fakeClient } = buildService({
          configs: [
            { id: 1, corpId: 'ww_test', secret: 'sync_secret_123456', rootParentId: 1 },
          ],
        });
        const started = await svc.sync();
        expect(started.status).toBe('RUNNING');
        await svc.waitForActiveTask();
        const done = await svc.logDetail(started.logId);
        expect(done.status).toBe('SUCCESS');
        expect(done.errorCount).toBe(0);
        expect(fakeClient.createDeptCalls.length).toBeGreaterThan(0);
        expect(fakeClient.createUserCalls.length).toBeGreaterThan(0);
      });
    }
  });
});

import 'reflect-metadata';
import {
  EXAMPLE_PERSON_MAP_RESPONSE,
  PersonMapQuerySchema,
  PersonMapResponseSchema,
  QUERY_ENDPOINTS,
  QUERY_SCOPES,
} from '../src/modules/mall/open_mall_contract';
import { OPEN_SCOPES, OPEN_SCOPE_OPTIONS } from '../src/modules/mall/open_error';
import {
  buildPersonMapEntries,
  MallOpenPersonMapService,
} from '../src/modules/mall/service/open/person_map';
import { OpenMallQueryController } from '../src/modules/mall/controller/open/query';

/**
 * 人员主档映射增量查询（GET /open/mall/query/person_map，item 232）单测：
 * 契约注册/示例守护、聚合口径（对齐 buildPersonExport）、增量 since/cursor
 * 幂等分页、审计落行、controller scope 鉴权。
 */

const CRED = (
  scopes: string[] = ['query:person_map']
): any => ({
  appId: 'mall_admin_test',
  brandIds: ['*'],
  scopes,
  credentialId: 7,
});

const SNAPSHOT = () => ({
  persons: [
    {
      id: 1,
      name: ' 张三 ',
      phone: '138-0013-8000',
      status: 1,
      mergedIntoId: null,
      updateTime: '2026-12-30 10:00:00',
    },
    {
      id: 2,
      name: '李四',
      phone: '13900139000',
      status: 2,
      mergedIntoId: 1,
      updateTime: '2026-12-31 09:00:00',
    },
    {
      id: 3,
      name: '王五',
      phone: '',
      status: 0,
      mergedIntoId: null,
      updateTime: '2026-12-29 08:00:00',
    },
  ],
  identities: [
    {
      id: 11,
      personId: 1,
      identityType: 'wecom_userid',
      identityValue: 'zz-identity',
      updateTime: '2026-12-30 10:00:00',
    },
    {
      id: 12,
      personId: 1,
      identityType: 'wecom_userid',
      identityValue: 'aa-identity',
      updateTime: '2026-12-30 10:00:00',
    },
    {
      id: 13,
      personId: 2,
      identityType: 'wecom_userid',
      identityValue: 'u22',
      updateTime: '2026-12-31 09:00:00',
    },
  ],
  staffs: [
    {
      id: 2,
      personId: 1,
      qywxUserId: 'u10',
      updateTime: '2026-12-31 09:00:00',
    },
    {
      id: 1,
      personId: 1,
      qywxUserId: 'u10-old',
      updateTime: '2026-12-30 10:00:00',
    },
  ],
  baseUsers: [
    { id: 10, personId: 1, qywxUserId: 'base-u10', updateTime: '2026-12-30 10:00:00' },
    { id: 20, personId: 2, qywxUserId: '', updateTime: '2026-12-31 09:00:00' },
  ],
  experts: [
    { id: 30, personId: 1, updateTime: '2026-12-30 10:00:00' },
    { id: 31, personId: 2, updateTime: '2026-12-31 09:00:00' },
  ],
  guides: [{ id: 40, personId: 1, updateTime: '2026-12-30 10:00:00' }],
});

function buildService(snapshot: any = SNAPSHOT()) {
  const svc: any = new MallOpenPersonMapService();
  const audit: any[] = [];
  svc.personEntity = { find: jest.fn(async () => snapshot.persons) };
  svc.identityEntity = { find: jest.fn(async () => snapshot.identities) };
  svc.staffEntity = { find: jest.fn(async () => snapshot.staffs) };
  svc.adminEntity = { find: jest.fn(async () => snapshot.baseUsers) };
  svc.expertEntity = { find: jest.fn(async () => snapshot.experts) };
  svc.guideEntity = { find: jest.fn(async () => snapshot.guides) };
  svc.openMallQueryLogEntity = {
    insert: jest.fn(async (row: any) => {
      audit.push(row);
    }),
  };
  svc.logger = {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  };
  return { svc, audit };
}

describe('person_map 契约与 scope 注册', () => {
  it('端点/作用域登记，OPEN_SCOPES 自动派生并带中文标签', () => {
    expect(QUERY_ENDPOINTS.person_map).toBe('/open/mall/query/person_map');
    expect(QUERY_SCOPES.person_map).toBe('query:person_map');
    expect([...OPEN_SCOPES]).toContain('query:person_map');
    const opt = OPEN_SCOPE_OPTIONS.find(o => o.value === 'query:person_map');
    expect(opt).toMatchObject({
      label: '只读查询·人员主档映射',
      group: 'query',
      groupLabel: '只读查询',
    });
  });

  it('示例响应恒过 PersonMapResponseSchema', () => {
    expect(
      PersonMapResponseSchema.safeParse(EXAMPLE_PERSON_MAP_RESPONSE).success
    ).toBe(true);
  });

  it('入参 schema：limit 默认 200、字符串强转、上限 500；since/cursor 可选', () => {
    expect(PersonMapQuerySchema.parse({})).toEqual({ limit: 200 });
    expect(
      PersonMapQuerySchema.parse({ since: '2026-12-31 09:00:00', limit: '50' })
    ).toEqual({ since: '2026-12-31 09:00:00', limit: 50 });
    expect(() => PersonMapQuerySchema.parse({ limit: 501 })).toThrow();
    expect(() => PersonMapQuerySchema.parse({ limit: 0 })).toThrow();
  });
});

describe('person_map 聚合口径（对齐 buildPersonExport）', () => {
  it('来源 id 升序、wecomUserid 优先级 staff > base > identity、updatedAt 取最大', () => {
    const items = buildPersonMapEntries(SNAPSHOT());
    // p1 有效更新时间为员工行 2 的 12-31 09:00，排在 p2 前（同时间按 id）
    expect(items.map(i => i.personId)).toEqual([3, 1, 2]);
    const p1 = items.find(i => i.personId === 1) as any;
    expect(p1).toMatchObject({
      personName: '张三',
      phone: '13800138000',
      wecomUserid: 'u10-old', // staffIds 升序首个非空（id=1）
      expertIds: [30],
      guideIds: [40],
      staffIds: [1, 2],
      baseUserIds: [10],
      status: 1,
      mergedIntoId: null,
      updatedAt: '2026-12-31 09:00:00',
    });
    // 已知的全部 wecom 值去重升序
    expect(p1.wecomUserids).toEqual([
      'aa-identity',
      'base-u10',
      'u10',
      'u10-old',
      'zz-identity',
    ]);

    const p2 = items.find(i => i.personId === 2) as any;
    expect(p2).toMatchObject({
      wecomUserid: 'u22', // 无 staff 非空、base 空 → 回落 identity
      expertIds: [31],
      status: 2,
      mergedIntoId: 1,
      updatedAt: '2026-12-31 09:00:00',
    });

    const p3 = items.find(i => i.personId === 3) as any;
    expect(p3.wecomUserid).toBeNull();
    expect('wecomUserids' in p3).toBe(false);
    expect(p3.phone).toBeNull();
    expect(p3.expertIds).toEqual([]);
  });

  it('每个条目均通过契约 schema', () => {
    for (const item of buildPersonMapEntries(SNAPSHOT())) {
      const res = PersonMapResponseSchema.safeParse({
        version: 1,
        items: [item],
        nextCursor: null,
        hasMore: false,
        serverTime: '2026-12-31T02:00:00.000Z',
      });
      expect(res.success).toBe(true);
    }
  });
});

describe('person_map 增量查询、分页与审计', () => {
  it('无 since 全量；since 含边界；ISO 时间归一支持', async () => {
    const { svc } = buildService();
    const all = await svc.personMap(CRED(), {});
    expect(all.version).toBe(1);
    expect(all.items.map((i: any) => i.personId)).toEqual([3, 1, 2]);
    expect(all.hasMore).toBe(false);
    expect(all.nextCursor).toBeTruthy();
    expect(typeof all.serverTime).toBe('string');

    const since = await svc.personMap(CRED(), {
      since: '2026-12-31 09:00:00',
    });
    expect(since.items.map((i: any) => i.personId)).toEqual([1, 2]);

    const iso = await svc.personMap(CRED(), {
      since: '2026-12-31T09:00:00',
    });
    expect(iso.items.map((i: any) => i.personId)).toEqual([1, 2]);
  });

  it('cursor 分页平手-break（同 updatedAt 按 personId）可重复拉取', async () => {
    const { svc } = buildService();
    const page1 = await svc.personMap(CRED(), { limit: '1' });
    expect(page1.items.map((i: any) => i.personId)).toEqual([3]);
    expect(page1.hasMore).toBe(true);

    const page2 = await svc.personMap(CRED(), {
      limit: 1,
      cursor: page1.nextCursor,
    });
    expect(page2.items.map((i: any) => i.personId)).toEqual([1]);
    expect(page2.hasMore).toBe(true);

    const page3 = await svc.personMap(CRED(), {
      limit: 1,
      cursor: page2.nextCursor,
    });
    expect(page3.items.map((i: any) => i.personId)).toEqual([2]);
    expect(page3.hasMore).toBe(false);

    // 同一 cursor 重复拉取结果幂等
    const again = await svc.personMap(CRED(), {
      limit: 1,
      cursor: page1.nextCursor,
    });
    expect(again.items).toEqual(page2.items);
  });

  it('非法 since / cursor → 422 INVALID_PARAM', async () => {
    const { svc } = buildService();
    await expect(svc.personMap(CRED(), { since: 'not-a-date' })).rejects.toMatchObject({
      status: 422,
      code: 'INVALID_PARAM',
    });
    await expect(svc.personMap(CRED(), { cursor: 'bad-cursor' })).rejects.toMatchObject({
      status: 422,
      code: 'INVALID_PARAM',
    });
  });

  it('每次调用落 open_mall_query_log 审计（queryType=person_map）', async () => {
    const { svc, audit } = buildService();
    await svc.personMap(CRED(), { since: '2026-12-31 00:00:00', limit: 1 });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      credentialId: 7,
      appId: 'mall_admin_test',
      adminUserId: null,
      staffUserId: null,
      queryType: 'person_map',
      rowCount: 1,
      result: 'OK',
    });
    expect(audit[0].query).toEqual({ since: '2026-12-31 00:00:00', limit: 1 });
    expect(audit[0].costMs).toBeGreaterThanOrEqual(0);
  });
});

describe('person_map controller scope 鉴权', () => {
  it('凭据缺少 query:person_map → 403 SCOPE_DENIED，不调用 service', async () => {
    const ctrl: any = new OpenMallQueryController();
    const svc = { personMap: jest.fn() };
    ctrl.mallOpenPersonMapService = svc;
    ctrl.logger = { error: () => undefined };
    const ctx: any = { credential: CRED(['dict:read']), query: {} };
    ctrl.baseCtx = ctx;
    await ctrl.personMap();
    expect(ctx.status).toBe(403);
    expect(ctx.body).toEqual({
      error: { code: 'SCOPE_DENIED', message: '凭据无此接口权限' },
    });
    expect(svc.personMap).not.toHaveBeenCalled();

    // 有 scope 时调用 service 并返回结果
    const okCtrl: any = new OpenMallQueryController();
    okCtrl.mallOpenPersonMapService = {
      personMap: jest.fn(async () => ({ version: 1, items: [] })),
    };
    okCtrl.logger = { error: () => undefined };
    const okCtx: any = { credential: CRED(), query: { limit: '10' } };
    okCtrl.baseCtx = okCtx;
    const res = await okCtrl.personMap();
    expect(res).toEqual({ version: 1, items: [] });
  });
});

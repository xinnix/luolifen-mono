import 'reflect-metadata';
import {
  FREQ_RETRY_BASE_MS,
  WecomOrgApiError,
  WecomOrgClient,
  errorDetail,
} from '../src/modules/wecomorg/service/client';

/**
 * 企微通讯录客户端单测（注入假 fetch / sleep，不触网）：
 * token 缓存、40014/42001 刷新重试一次、45009/45033 退避重试、其他错误抛出。
 */

type RouteHandler = (url: URL, options: any) => any;

function createFakeFetch(handler: RouteHandler) {
  const calls: { url: URL; options: any }[] = [];
  const fetchImpl: any = jest.fn(async (url: string, options: any = {}) => {
    const parsed = new URL(url);
    calls.push({ url: parsed, options });
    const body = await handler(parsed, options);
    const status = body?.__httpStatus ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    };
  });
  return { fetchImpl, calls };
}

function buildClient(fetchImpl: any, sleeps: number[] = []) {
  return new WecomOrgClient({
    corpId: 'ww_test',
    secret: 'sync_secret_123456',
    baseUrl: 'https://qyapi.example.com/',
    sleepMs: 0,
    fetchImpl,
    sleepImpl: async (ms: number) => {
      sleeps.push(ms);
    },
    warn: () => undefined,
  });
}

describe('WecomOrgClient.getToken 与缓存', () => {
  it('获取 token 并缓存，后续 API 复用 token；请求路径与参数正确', async () => {
    let tokenCalls = 0;
    const { fetchImpl, calls } = createFakeFetch((url, options) => {
      if (url.pathname === '/cgi-bin/gettoken') {
        tokenCalls++;
        expect(url.searchParams.get('corpid')).toBe('ww_test');
        expect(url.searchParams.get('corpsecret')).toBe('sync_secret_123456');
        return { errcode: 0, access_token: 'TOKEN_1', expires_in: 7200 };
      }
      if (url.pathname === '/cgi-bin/department/list') {
        expect(url.searchParams.get('access_token')).toBe('TOKEN_1');
        return { errcode: 0, department: [{ id: 1, name: '总部' }] };
      }
      if (url.pathname === '/cgi-bin/user/list') {
        expect(url.searchParams.get('department_id')).toBe('1');
        expect(url.searchParams.get('fetch_child')).toBe('1');
        return { errcode: 0, userlist: [{ userid: 'u1' }] };
      }
      if (url.pathname === '/cgi-bin/department/create') {
        expect(options.method).toBe('POST');
        expect(JSON.parse(options.body)).toEqual({
          name: '门店',
          parentid: 1,
          order: 2,
        });
        return { errcode: 0, id: 88 };
      }
      if (url.pathname === '/cgi-bin/department/delete') {
        expect(url.searchParams.get('id')).toBe('88');
        return { errcode: 0 };
      }
      if (url.pathname === '/cgi-bin/user/batchdelete') {
        expect(JSON.parse(options.body)).toEqual({ useridlist: ['u1', 'u2'] });
        return { errcode: 0 };
      }
      throw new Error(`unexpected ${url.pathname}`);
    });
    const client = buildClient(fetchImpl);
    const depts = await client.listDepartments();
    expect(depts).toHaveLength(1);
    const users = await client.listUsers();
    expect(users).toHaveLength(1);
    expect(await client.createDepartment({ name: '门店', parentid: 1, order: 2 })).toEqual(
      { errcode: 0, id: 88 }
    );
    await client.deleteDepartment(88);
    await client.batchDeleteUsers(['u1', 'u2']);
    expect(tokenCalls).toBe(1);
    expect(calls.length).toBe(6);
  });

  it('gettoken 返回错误时抛出 WecomOrgApiError', async () => {
    const { fetchImpl } = createFakeFetch(() => ({
      errcode: 40013,
      errmsg: 'invalid corpid',
    }));
    const client = buildClient(fetchImpl);
    await expect(client.getToken()).rejects.toMatchObject({
      name: 'WecomOrgApiError',
      errcode: 40013,
      errmsg: 'invalid corpid',
    });
  });
});

describe('WecomOrgClient.api 重试与退避', () => {
  it('42001 token 过期：清缓存刷新 token 后重试一次成功', async () => {
    let tokenSeq = 0;
    let listSeq = 0;
    const { fetchImpl, calls } = createFakeFetch(url => {
      if (url.pathname === '/cgi-bin/gettoken') {
        tokenSeq++;
        return {
          errcode: 0,
          access_token: `TOKEN_${tokenSeq}`,
          expires_in: 7200,
        };
      }
      if (url.pathname === '/cgi-bin/department/list') {
        listSeq++;
        if (listSeq === 1) {
          expect(url.searchParams.get('access_token')).toBe('TOKEN_1');
          return { errcode: 42001, errmsg: 'access_token expired' };
        }
        expect(url.searchParams.get('access_token')).toBe('TOKEN_2');
        return { errcode: 0, department: [{ id: 1, name: '总部' }] };
      }
      throw new Error('unexpected');
    });
    const client = buildClient(fetchImpl);
    const depts = await client.listDepartments();
    expect(depts).toHaveLength(1);
    expect(tokenSeq).toBe(2);
    expect(listSeq).toBe(2);
    expect(calls.length).toBe(4);
  });

  it('40014 连续两次：只重试一次，仍失败则抛出', async () => {
    let tokenSeq = 0;
    const { fetchImpl } = createFakeFetch(url => {
      if (url.pathname === '/cgi-bin/gettoken') {
        tokenSeq++;
        return { errcode: 0, access_token: `T${tokenSeq}`, expires_in: 7200 };
      }
      return { errcode: 40014, errmsg: 'invalid access_token' };
    });
    const client = buildClient(fetchImpl);
    await expect(client.listUsers()).rejects.toMatchObject({
      errcode: 40014,
      errmsg: 'invalid access_token',
    });
    expect(tokenSeq).toBe(2); // 初始 + 刷新一次
  });

  it('45009 频率限制：指数退避重试后成功', async () => {
    let attempts = 0;
    const sleeps: number[] = [];
    const { fetchImpl } = createFakeFetch(url => {
      if (url.pathname === '/cgi-bin/gettoken') {
        return { errcode: 0, access_token: 'T', expires_in: 7200 };
      }
      attempts++;
      if (attempts <= 2) return { errcode: 45009, errmsg: 'api freq out of limit' };
      return { errcode: 0, userlist: [{ userid: 'u1' }] };
    });
    const client = buildClient(fetchImpl, sleeps);
    const users = await client.listUsers();
    expect(users).toHaveLength(1);
    expect(attempts).toBe(3);
    expect(sleeps).toEqual([
      FREQ_RETRY_BASE_MS,
      FREQ_RETRY_BASE_MS * 2,
    ]);
  });

  it('45033 并发限制：重试耗尽（共 4 次）后抛出', async () => {
    let attempts = 0;
    const sleeps: number[] = [];
    const { fetchImpl } = createFakeFetch(url => {
      if (url.pathname === '/cgi-bin/gettoken') {
        return { errcode: 0, access_token: 'T', expires_in: 7200 };
      }
      attempts++;
      return { errcode: 45033, errmsg: 'concurrent limit' };
    });
    const client = buildClient(fetchImpl, sleeps);
    await expect(client.listUsers()).rejects.toMatchObject({
      errcode: 45033,
      errmsg: 'concurrent limit',
    });
    expect(attempts).toBe(4);
    expect(sleeps).toEqual([
      FREQ_RETRY_BASE_MS,
      FREQ_RETRY_BASE_MS * 2,
      FREQ_RETRY_BASE_MS * 4,
    ]);
  });

  it('其他业务 errcode 直接抛出；网络异常/非 JSON 归一化 errorDetail', async () => {
    const { fetchImpl } = createFakeFetch(url => {
      if (url.pathname === '/cgi-bin/gettoken') {
        return { errcode: 0, access_token: 'T', expires_in: 7200 };
      }
      return { errcode: 40003, errmsg: 'invalid userid' };
    });
    const client = buildClient(fetchImpl);
    await expect(client.createUser({ userid: 'u1' })).rejects.toBeInstanceOf(
      WecomOrgApiError
    );
    try {
      await client.createUser({ userid: 'u1' });
      throw new Error('should throw');
    } catch (e) {
      expect(errorDetail(e)).toEqual({ errcode: 40003, errmsg: 'invalid userid' });
    }

    const netClient = buildClient(jest.fn(async () => {
      throw new Error('ECONNRESET');
    }));
    try {
      await netClient.getToken();
      throw new Error('should throw');
    } catch (e: any) {
      expect(e.errcode).toBe('NETWORK');
      expect(errorDetail(e)).toEqual({ errcode: 'NETWORK', errmsg: 'ECONNRESET' });
    }
  });
});

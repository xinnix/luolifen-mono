/**
 * 企微通讯录同步 API 客户端
 *
 * 与一次性脚本 server/scripts/push-wecom-org.mjs 的 WecomClient 行为一致：
 * - GET  /cgi-bin/gettoken               获取 access_token（缓存）
 * - GET  /cgi-bin/department/list        读取现有部门树
 * - GET  /cgi-bin/user/list              读取现有全量成员
 * - POST /cgi-bin/department/create      创建部门
 * - POST /cgi-bin/department/update      更新部门（改名/移动，按 id 定位）
 * - GET  /cgi-bin/department/delete      删除部门（逐个删）
 * - POST /cgi-bin/user/create            创建成员
 * - POST /cgi-bin/user/update            更新成员
 * - POST /cgi-bin/user/batchdelete       批量删除成员（每批 <= 100）
 *
 * 重试规则：errcode 40014/42001 刷新 token 后重试一次；
 * 45009/45033 指数退避重试（最多 FREQ_RETRY_MAX_ATTEMPTS 次）；
 * 其余 errcode 直接抛出 WecomOrgApiError。
 *
 * 读写凭据分离（企微文档 96079）：
 * - 读（department/list、user/list）：使用「集团自建应用」凭据（可见范围内只读）；
 * - 写（department/create|update|delete、user/create|update|batchdelete）：
 *   使用管理端页面配置的「通讯录同步」Secret。
 * 两类凭据由两个独立的 WecomOrgClient 实例持有，token 分别缓存、绝不混用；
 * 组合代理见文件末尾 WecomOrgReadWriteClient。
 */

export const WECOM_ORG_DEFAULT_BASE_URL = 'https://qyapi.weixin.qq.com';
export const BATCH_DELETE_SIZE = 100;
export const FREQ_RETRY_BASE_MS = 500;
export const FREQ_RETRY_MAX_ATTEMPTS = 4;
export const TOKEN_CACHE_MARGIN_SEC = 300;

const trimStr = (v: any): string =>
  v === null || v === undefined ? '' : String(v).trim();

export function defaultSleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** 企微 API 错误（errcode 非 0 或网络/HTTP 错误） */
export class WecomOrgApiError extends Error {
  errcode: number | string | null;
  errmsg: string;
  api: string;
  httpStatus: number | null;

  constructor(
    message: string,
    opts: {
      errcode?: number | string | null;
      errmsg?: string;
      api?: string;
      httpStatus?: number | null;
    } = {}
  ) {
    super(message);
    this.name = 'WecomOrgApiError';
    this.errcode = opts.errcode ?? null;
    this.errmsg = opts.errmsg || '';
    this.api = opts.api || '';
    this.httpStatus = opts.httpStatus ?? null;
  }
}

/** 错误归一化（写入 errors 明细） */
export function errorDetail(err: any): {
  errcode: number | string;
  errmsg: string;
} {
  if (err instanceof WecomOrgApiError) {
    return {
      errcode:
        err.errcode === null || err.errcode === undefined
          ? 'ERROR'
          : err.errcode,
      errmsg: err.errmsg || err.message,
    };
  }
  return {
    errcode: 'ERROR',
    errmsg: err && err.message ? err.message : String(err),
  };
}

export interface WecomOrgClientOptions {
  corpId: string;
  secret: string;
  baseUrl?: string;
  sleepMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  warn?: (message: string) => void;
}

export interface WecomDepartment {
  id: number;
  name: string;
  parentid: number;
  [key: string]: any;
}

export interface WecomUser {
  userid: string;
  name?: string;
  mobile?: string;
  department?: number[];
  main_department?: number;
  position?: string;
  [key: string]: any;
}

export class WecomOrgClient {
  baseUrl: string;
  corpId: string;
  secret: string;
  sleepMs: number;
  fetchImpl: typeof fetch;
  sleepImpl: (ms: number) => Promise<void>;
  warn: (message: string) => void;
  token: string | null = null;
  tokenExpiresAt = 0;
  lastRequestAt = 0;
  requestCount = 0;

  constructor(opts: WecomOrgClientOptions) {
    this.baseUrl = (opts.baseUrl || WECOM_ORG_DEFAULT_BASE_URL).replace(
      /\/+$/,
      ''
    );
    this.corpId = opts.corpId;
    this.secret = opts.secret;
    this.sleepMs = opts.sleepMs ?? 200;
    this.fetchImpl =
      opts.fetchImpl ||
      ((...args: any[]) => (globalThis.fetch as any)(...args));
    this.sleepImpl = opts.sleepImpl || defaultSleep;
    this.warn = opts.warn || (() => undefined);
  }

  /** 请求节流（保证相邻请求间隔至少 sleepMs） */
  async throttle(): Promise<void> {
    if (this.sleepMs <= 0) return;
    const waitUntil = this.lastRequestAt + this.sleepMs;
    const wait = waitUntil - Date.now();
    if (wait > 0) await this.sleepImpl(wait);
    this.lastRequestAt = Date.now();
  }

  async fetchJson(url: string, options: any = {}): Promise<any> {
    await this.throttle();
    this.requestCount++;
    let res: any;
    try {
      res = await this.fetchImpl(url, options);
    } catch (e: any) {
      throw new WecomOrgApiError(`网络请求失败：${e.message}`, {
        errcode: 'NETWORK',
        errmsg: e.message,
      });
    }
    let json: any;
    try {
      json = await res.json();
    } catch {
      throw new WecomOrgApiError(`响应非 JSON（HTTP ${res.status}）`, {
        errcode: `HTTP_${res.status}`,
        errmsg: `HTTP ${res.status}`,
      });
    }
    if (!res.ok && json && json.errcode === undefined) {
      throw new WecomOrgApiError(`HTTP ${res.status}`, {
        errcode: `HTTP_${res.status}`,
        errmsg: `HTTP ${res.status}`,
        httpStatus: res.status,
      });
    }
    return json;
  }

  async getToken(forceRefresh = false): Promise<string> {
    if (!forceRefresh && this.token && Date.now() < this.tokenExpiresAt) {
      return this.token;
    }
    const url = new URL(`${this.baseUrl}/cgi-bin/gettoken`);
    url.searchParams.set('corpid', this.corpId);
    url.searchParams.set('corpsecret', this.secret);
    const json = await this.fetchJson(url.toString());
    if (Number(json.errcode) !== 0) {
      throw new WecomOrgApiError(
        `获取 access_token 失败：errcode=${json.errcode} errmsg=${json.errmsg}`,
        {
          errcode: json.errcode,
          errmsg: json.errmsg || '',
          api: 'gettoken',
        }
      );
    }
    this.token = json.access_token;
    const expiresIn = Number(json.expires_in) || 7200;
    const cacheSec = Math.max(60, expiresIn - TOKEN_CACHE_MARGIN_SEC);
    this.tokenExpiresAt = Date.now() + cacheSec * 1000;
    return this.token as string;
  }

  /**
   * 调用需要 access_token 的业务 API。
   * errcode 40014/42001：刷新 token 后重试一次；
   * 45009/45033：指数退避重试（最多 FREQ_RETRY_MAX_ATTEMPTS 次）；
   * 其余 errcode 抛出 WecomOrgApiError。
   */
  async api(
    method: string,
    apiPath: string,
    { query = {}, body }: { query?: Record<string, any>; body?: any } = {}
  ): Promise<any> {
    let tokenRetries = 0;
    let freqRetries = 0;
    for (;;) {
      const token = await this.getToken();
      const url = new URL(`${this.baseUrl}${apiPath}`);
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
      url.searchParams.set('access_token', token);
      const options: any = { method };
      if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
      }
      const json = await this.fetchJson(url.toString(), options);
      const errcode = Number(json.errcode);
      if (errcode === 0) return json;

      if (errcode === 40014 || errcode === 42001) {
        // token 失效/过期：清缓存刷新后重试一次
        this.token = null;
        this.tokenExpiresAt = 0;
        if (tokenRetries < 1) {
          tokenRetries++;
          this.warn(
            `[刷新 token 重试] ${apiPath} errcode=${errcode} errmsg=${json.errmsg}`
          );
          continue;
        }
        throw new WecomOrgApiError(
          `企微 API 失败（token 重试后仍失败）：${apiPath} errcode=${errcode} errmsg=${json.errmsg}`,
          { errcode, errmsg: json.errmsg || '', api: apiPath }
        );
      }

      if (errcode === 45009 || errcode === 45033) {
        // 频率限制/并发限制：退避重试
        if (freqRetries < FREQ_RETRY_MAX_ATTEMPTS - 1) {
          const backoff = FREQ_RETRY_BASE_MS * 2 ** freqRetries;
          freqRetries++;
          this.warn(
            `[限流退避] ${apiPath} errcode=${errcode} errmsg=${json.errmsg}，${backoff}ms 后第 ${freqRetries} 次重试`
          );
          await this.sleepImpl(backoff);
          continue;
        }
        throw new WecomOrgApiError(
          `企微 API 限流重试耗尽：${apiPath} errcode=${errcode} errmsg=${json.errmsg}`,
          { errcode, errmsg: json.errmsg || '', api: apiPath }
        );
      }

      throw new WecomOrgApiError(
        `企微 API 失败：${apiPath} errcode=${errcode} errmsg=${json.errmsg}`,
        { errcode, errmsg: json.errmsg || '', api: apiPath }
      );
    }
  }

  async listDepartments(): Promise<WecomDepartment[]> {
    const json = await this.api('GET', '/cgi-bin/department/list');
    return Array.isArray(json.department) ? json.department : [];
  }

  async listUsers(): Promise<WecomUser[]> {
    // 从企业根部门(1)递归拉取全量成员；mock 与真实企微均支持
    const json = await this.api('GET', '/cgi-bin/user/list', {
      query: { department_id: 1, fetch_child: 1 },
    });
    return Array.isArray(json.userlist) ? json.userlist : [];
  }

  async createDepartment({
    name,
    parentid,
    order,
  }: {
    name: string;
    parentid: number;
    order?: number;
  }): Promise<any> {
    return this.api('POST', '/cgi-bin/department/create', {
      body: { name, parentid, order },
    });
  }

  async updateDepartment({
    id,
    name,
    parentid,
    order,
  }: {
    id: number;
    name?: string;
    parentid?: number;
    order?: number;
  }): Promise<any> {
    return this.api('POST', '/cgi-bin/department/update', {
      body: { id, name, parentid, order },
    });
  }

  async deleteDepartment(id: number): Promise<any> {
    return this.api('GET', '/cgi-bin/department/delete', { query: { id } });
  }

  async createUser(payload: any): Promise<any> {
    return this.api('POST', '/cgi-bin/user/create', { body: payload });
  }

  async updateUser(payload: any): Promise<any> {
    return this.api('POST', '/cgi-bin/user/update', { body: payload });
  }

  async batchDeleteUsers(useridlist: string[]): Promise<any> {
    return this.api('POST', '/cgi-bin/user/batchdelete', {
      body: { useridlist },
    });
  }
}

/**
 * 通讯录读写客户端代理（读写分离）：
 * - 读（listDepartments / listUsers）委托给自建应用只读客户端；
 * - 写（建/改/删部门与成员）委托给通讯录同步 Secret 客户端。
 * 两个底层客户端各自持有不同凭据与独立 token 缓存，写请求绝不会带自建应用凭据。
 */
export class WecomOrgReadWriteClient {
  constructor(
    private readonly readClient: WecomOrgClient,
    private readonly writeClient: WecomOrgClient
  ) {}

  async listDepartments(): Promise<WecomDepartment[]> {
    return this.readClient.listDepartments();
  }

  async listUsers(): Promise<WecomUser[]> {
    return this.readClient.listUsers();
  }

  async createDepartment(payload: {
    name: string;
    parentid: number;
    order?: number;
  }): Promise<any> {
    return this.writeClient.createDepartment(payload);
  }

  async updateDepartment(payload: {
    id: number;
    name?: string;
    parentid?: number;
    order?: number;
  }): Promise<any> {
    return this.writeClient.updateDepartment(payload);
  }

  async deleteDepartment(id: number): Promise<any> {
    return this.writeClient.deleteDepartment(id);
  }

  async createUser(payload: any): Promise<any> {
    return this.writeClient.createUser(payload);
  }

  async updateUser(payload: any): Promise<any> {
    return this.writeClient.updateUser(payload);
  }

  async batchDeleteUsers(useridlist: string[]): Promise<any> {
    return this.writeClient.batchDeleteUsers(useridlist);
  }
}
